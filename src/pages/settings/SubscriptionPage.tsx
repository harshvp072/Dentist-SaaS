import React from 'react'
import { CheckCircle2, Zap, Building2, Briefcase } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { formatINR } from '@/lib/utils'

const plans = [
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

export function SubscriptionPage() {
  const [billing, setBilling] = React.useState<'monthly' | 'yearly'>('monthly')

  return (
    <div className="max-w-5xl mx-auto space-y-8 animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Subscription Plans</h1>
        <p className="text-sm text-slate-500 mt-1">
          Choose the right plan for your practice. Upgrade or downgrade at any time.
        </p>
      </div>

      {/* Billing toggle */}
      <div className="flex justify-center">
        <div className="flex items-center gap-1 rounded-full border p-1">
          {(['monthly', 'yearly'] as const).map((b) => (
            <button
              key={b}
              onClick={() => setBilling(b)}
              className={`px-5 py-1.5 rounded-full text-sm font-medium transition-colors capitalize ${
                billing === b ? 'bg-teal-600 text-white' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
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
        {plans.map((plan) => {
          const price = billing === 'monthly' ? plan.monthlyPrice : Math.round(plan.yearlyPrice / 12)
          const Icon = plan.icon
          return (
            <Card
              key={plan.id}
              className={`relative ${plan.highlight ? 'border-teal-500 ring-1 ring-teal-500 shadow-lg' : ''}`}
            >
              {plan.highlight && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                  <Badge className="bg-teal-600 text-white px-3">Most Popular</Badge>
                </div>
              )}
              <CardHeader className="pb-4">
                <div className={`flex h-10 w-10 items-center justify-center rounded-xl mb-3 ${plan.highlight ? 'bg-teal-600 text-white' : 'bg-slate-100 text-slate-600'}`}>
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
                  {plan.features.map((f) => (
                    <li key={f} className="flex items-center gap-2 text-sm text-slate-600">
                      <CheckCircle2 className="h-4 w-4 text-teal-500 shrink-0" />
                      {f}
                    </li>
                  ))}
                </ul>
                <Button
                  className="w-full"
                  variant={plan.highlight ? 'default' : 'outline'}
                  onClick={() => alert('Razorpay integration ready — connect your Razorpay key to enable payments')}
                >
                  Get Started
                </Button>
              </CardContent>
            </Card>
          )
        })}
      </div>

      <p className="text-center text-xs text-slate-400">
        14-day free trial on all plans · No credit card required · Cancel anytime
      </p>
    </div>
  )
}
