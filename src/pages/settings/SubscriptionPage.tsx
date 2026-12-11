import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, Zap, Building2, Briefcase, Calendar, CreditCard, AlertCircle, Loader2 } from 'lucide-react'
import { format, differenceInDays, parseISO } from 'date-fns'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { formatINR } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'

const PLANS = [
  {
    id: 'starter',
    name: 'Starter',
    icon: Zap,
    monthlyPrice: 999,
    yearlyPrice: 9990,
    description: 'Perfect for solo dentists',
    features: [
      '1 dentist account',
      'Patient management',
      'Appointment calendar',
      'Basic billing',
      'Public clinic page',
      'Email support',
    ],
    highlight: false,
  },
  {
    id: 'professional',
    name: 'Professional',
    icon: Briefcase,
    monthlyPrice: 1499,
    yearlyPrice: 14990,
    description: 'For growing clinics',
    features: [
      'Up to 3 staff accounts',
      'Advanced analytics',
      'Treatment management',
      'Digital prescriptions',
      'WhatsApp reminders',
      'Inventory management',
      'Automated follow-ups',
      'Priority support',
    ],
    highlight: true,
  },
  {
    id: 'premium',
    name: 'Premium',
    icon: Building2,
    monthlyPrice: 2499,
    yearlyPrice: 24990,
    description: 'Multi-doctor practices',
    features: [
      'Unlimited staff',
      'Multiple doctors',
      'Multi-branch support',
      'Advanced automation',
      'Custom branding',
      'Full reports & exports',
      'Dedicated support',
      'API access',
    ],
    highlight: false,
  },
]

const STATUS_CONFIG: Record<string, { label: string; variant: any }> = {
  trial:    { label: 'Free Trial',   variant: 'info' },
  active:   { label: 'Active',       variant: 'success' },
  past_due: { label: 'Past Due',     variant: 'warning' },
  cancelled:{ label: 'Cancelled',    variant: 'secondary' },
  expired:  { label: 'Expired',      variant: 'destructive' },
}

export function SubscriptionPage() {
  const { clinic } = useAuth()
  const qc = useQueryClient()
  const [billing, setBilling] = useState<'monthly' | 'yearly'>('monthly')
  const [upgrading, setUpgrading] = useState<string | null>(null)
  const [verifying, setVerifying] = useState(false)
  const [activationError, setActivationError] = useState('')

  // Load current subscription
  const { data: subscription } = useQuery({
    queryKey: ['subscription', clinic?.id],
    enabled: !!clinic?.id,
    queryFn: async () => {
      const { data } = await supabase
        .from('subscriptions')
        .select('*, subscription_plans(name, slug)')
        .eq('clinic_id', clinic!.id)
        .maybeSingle()
      return data as {
        id: string; status: string; trial_ends_at: string | null
        current_period_end: string | null
        subscription_plans: { name: string; slug: string } | null
      } | null
    },
  })

  const trialDaysLeft = subscription?.trial_ends_at
    ? differenceInDays(parseISO(subscription.trial_ends_at), new Date())
    : null

  async function handleUpgrade(planId: string) {
    setUpgrading(planId)
    const razorpayKeyId = import.meta.env.VITE_RAZORPAY_KEY_ID
    if (!razorpayKeyId || razorpayKeyId === 'rzp_test_xxxxxxxxxxxxxx') {
      // Razorpay not configured — show setup instructions
      setUpgrading(null)
      alert(
        'Razorpay is not configured yet.\n\n' +
        'To enable payments:\n' +
        '1. Add your Razorpay Key ID to .env as VITE_RAZORPAY_KEY_ID\n' +
        '2. Add your Razorpay Secret to Supabase Edge Function secrets\n' +
        '3. Deploy the razorpay-webhook Edge Function\n\n' +
        'Go to Settings → Integrations for setup instructions.'
      )
      return
    }

    // Razorpay is configured — open checkout
    const plan = PLANS.find(p => p.id === planId)
    if (!plan) return

    const amount = (billing === 'monthly' ? plan.monthlyPrice : plan.yearlyPrice) * 100 // paise

    // Resolve plan_id from Supabase
    const { data: planRow } = await supabase
      .from('subscription_plans')
      .select('id')
      .eq('slug', planId)
      .maybeSingle()

    const dbPlanId = (planRow as { id: string } | null)?.id

    // Load Razorpay script dynamically
    const script = document.createElement('script')
    script.src = 'https://checkout.razorpay.com/v1/checkout.js'
    script.async = true
    document.body.appendChild(script)
    script.onload = () => {
      const options = {
        key:         razorpayKeyId,
        amount,
        currency:    'INR',
        name:        'DentFlow',
        description: `${plan.name} Plan — ${billing}`,
        prefill: { name: '', email: '', contact: '' },
        theme: { color: '#0d9488' },
        handler: async (response: { razorpay_payment_id: string }) => {
          // Payment captured on Razorpay side — now verify server-side
          setVerifying(true)
          setActivationError('')
          try {
            const { data: { session } } = await supabase.auth.getSession()
            const res = await fetch(
              `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/razorpay-verify`,
              {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${session?.access_token}`,
                  apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
                },
                body: JSON.stringify({
                  payment_id: response.razorpay_payment_id,
                  plan_id:    dbPlanId,
                  clinic_id:  clinic!.id,
                  billing,
                }),
              }
            )
            const result = await res.json() as { success?: boolean; plan_slug?: string; period_end?: string; error?: string }
            if (!res.ok || !result.success) {
              setActivationError(
                result.error === 'payment_not_captured'
                  ? 'Payment was not captured by Razorpay. Please contact support with your payment ID.'
                  : `Activation failed (${result.error ?? 'unknown error'}). Contact support with payment ID: ${response.razorpay_payment_id}`
              )
            } else {
              // Refresh subscription status
              qc.invalidateQueries({ queryKey: ['subscription', clinic!.id] })
              qc.invalidateQueries({ queryKey: ['ai-access', clinic!.id] })
            }
          } catch (err) {
            setActivationError('Network error during verification. Contact support with your payment ID: ' + response.razorpay_payment_id)
          } finally {
            setVerifying(false)
            setUpgrading(null)
          }
        },
        modal: {
          ondismiss: () => setUpgrading(null),
        },
      }
      const rzp = new (window as any).Razorpay(options)
      rzp.on('payment.failed', () => setUpgrading(null))
      rzp.open()
    }
  }

  return (
    <div className="max-w-5xl mx-auto space-y-8 animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Subscription Plans</h1>
        <p className="text-sm text-slate-500 mt-1">
          Choose the right plan for your practice.
        </p>
      </div>

      {/* Verifying payment overlay */}
      {verifying && (
        <Card className="border-teal-200 bg-teal-50">
          <CardContent className="p-5 flex items-center gap-3">
            <Loader2 className="h-5 w-5 text-teal-600 animate-spin shrink-0" />
            <div>
              <p className="font-semibold text-teal-900">Verifying your payment…</p>
              <p className="text-sm text-teal-700">Please wait while we confirm and activate your subscription.</p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Activation error */}
      {activationError && (
        <Card className="border-red-200 bg-red-50">
          <CardContent className="p-5 flex items-start gap-3">
            <AlertCircle className="h-5 w-5 text-red-500 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-red-900">Subscription activation failed</p>
              <p className="text-sm text-red-700 mt-0.5">{activationError}</p>
              <button
                onClick={() => setActivationError('')}
                className="text-xs text-red-500 underline mt-2">
                Dismiss
              </button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Current plan banner */}
      {subscription && (
        <Card className={`${
          subscription.status === 'trial' ? 'border-blue-200 bg-blue-50' :
          subscription.status === 'active' ? 'border-green-200 bg-green-50' :
          'border-orange-200 bg-orange-50'
        }`}>
          <CardContent className="p-5 flex items-center justify-between flex-wrap gap-4">
            <div className="flex items-center gap-3">
              <CreditCard className={`h-5 w-5 ${
                subscription.status === 'trial' ? 'text-blue-600' :
                subscription.status === 'active' ? 'text-green-600' : 'text-orange-600'
              }`} />
              <div>
                <div className="flex items-center gap-2">
                  <p className="font-semibold text-slate-900">
                    {subscription.subscription_plans?.name ?? 'Starter'} Plan
                  </p>
                  <Badge variant={STATUS_CONFIG[subscription.status]?.variant ?? 'secondary'}>
                    {STATUS_CONFIG[subscription.status]?.label ?? subscription.status}
                  </Badge>
                </div>
                {subscription.status === 'trial' && trialDaysLeft !== null && (
                  <p className={`text-sm mt-0.5 ${trialDaysLeft <= 3 ? 'text-red-600 font-medium' : 'text-blue-700'}`}>
                    {trialDaysLeft > 0
                      ? `${trialDaysLeft} days left in your free trial`
                      : 'Trial expired — upgrade to continue'}
                  </p>
                )}
                {subscription.status === 'active' && subscription.current_period_end && (
                  <p className="text-sm text-green-700 mt-0.5 flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5" />
                    Renews {format(parseISO(subscription.current_period_end), 'd MMM yyyy')}
                  </p>
                )}
              </div>
            </div>
            {subscription.status === 'trial' && trialDaysLeft !== null && trialDaysLeft <= 7 && (
              <div className="flex items-center gap-1 text-xs text-orange-700 bg-orange-100 px-3 py-1.5 rounded-full">
                <AlertCircle className="h-3.5 w-3.5" /> Upgrade now to avoid interruption
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Billing toggle */}
      <div className="flex justify-center">
        <div className="flex items-center gap-1 rounded-full border p-1">
          {(['monthly', 'yearly'] as const).map(b => (
            <button key={b} onClick={() => setBilling(b)}
              className={`px-5 py-1.5 rounded-full text-sm font-medium transition-colors capitalize ${
                billing === b ? 'bg-teal-600 text-white' : 'text-slate-500 hover:text-slate-800'
              }`}>
              {b}
              {b === 'yearly' && (
                <span className="ml-2 text-xs bg-green-100 text-green-700 px-1.5 py-0.5 rounded-full">
                  Save 17%
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Plan cards */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        {PLANS.map(plan => {
          const price     = billing === 'monthly' ? plan.monthlyPrice : Math.round(plan.yearlyPrice / 12)
          const isCurrent = subscription?.subscription_plans?.slug === plan.id
          const Icon      = plan.icon
          return (
            <Card key={plan.id}
              className={`relative ${plan.highlight ? 'border-teal-500 ring-1 ring-teal-500 shadow-lg' : ''} ${isCurrent ? 'ring-2 ring-green-400' : ''}`}>
              {plan.highlight && !isCurrent && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                  <Badge className="bg-teal-600 text-white px-3">Most Popular</Badge>
                </div>
              )}
              {isCurrent && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                  <Badge className="bg-green-600 text-white px-3">Current Plan</Badge>
                </div>
              )}
              <CardHeader className="pb-4">
                <div className={`flex h-10 w-10 items-center justify-center rounded-xl mb-3 ${
                  plan.highlight ? 'bg-teal-600 text-white' : 'bg-slate-100 text-slate-600'
                }`}>
                  <Icon className="h-5 w-5" />
                </div>
                <CardTitle>{plan.name}</CardTitle>
                <CardDescription>{plan.description}</CardDescription>
                <div className="mt-3">
                  <span className="text-3xl font-bold text-slate-900">{formatINR(price)}</span>
                  <span className="text-slate-400 text-sm">/month</span>
                  {billing === 'yearly' && (
                    <p className="text-xs text-slate-400 mt-0.5">Billed {formatINR(plan.yearlyPrice)}/year</p>
                  )}
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <ul className="space-y-2">
                  {plan.features.map(f => (
                    <li key={f} className="flex items-center gap-2 text-sm text-slate-600">
                      <CheckCircle2 className="h-4 w-4 text-teal-500 shrink-0" />
                      {f}
                    </li>
                  ))}
                </ul>
                <Button className="w-full"
                  variant={isCurrent ? 'outline' : plan.highlight ? 'default' : 'outline'}
                  disabled={isCurrent || !!upgrading || verifying}
                  onClick={() => handleUpgrade(plan.id)}>
                  {isCurrent ? 'Current Plan'
                    : verifying ? 'Verifying…'
                    : upgrading === plan.id ? 'Opening checkout…'
                    : 'Get Started'}
                </Button>
              </CardContent>
            </Card>
          )
        })}
      </div>

      <div className="text-center space-y-1">
        <p className="text-xs text-slate-400">
          14-day free trial on all plans · No credit card required · Cancel anytime
        </p>
        <p className="text-xs text-slate-400">
          Payments powered by Razorpay · All prices in INR · GST applicable
        </p>
      </div>
    </div>
  )
}
