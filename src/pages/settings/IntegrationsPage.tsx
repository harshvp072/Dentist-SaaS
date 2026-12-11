import { useState } from 'react'
import { MessageSquare, CreditCard, MapPin, Mail, CheckCircle2, ExternalLink, ChevronRight } from 'lucide-react'
// useAuth removed — no clinic-specific logic needed here
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'

interface Integration {
  id:       string
  name:     string
  desc:     string
  icon:     React.ComponentType<{ className?: string }>
  iconBg:   string
  iconColor:string
  status:   'connected' | 'not_connected' | 'coming_soon'
  docsUrl?: string
}

const INTEGRATIONS: Integration[] = [
  {
    id: 'whatsapp', name: 'WhatsApp Business',
    desc: 'Send appointment reminders, follow-ups, and patient communications via WhatsApp Business Cloud API.',
    icon: MessageSquare, iconBg: 'bg-green-100', iconColor: 'text-green-600',
    status: 'not_connected', docsUrl: 'https://developers.facebook.com/docs/whatsapp',
  },
  {
    id: 'razorpay', name: 'Razorpay',
    desc: 'Accept online payments and manage subscriptions. Required for subscription billing.',
    icon: CreditCard, iconBg: 'bg-blue-100', iconColor: 'text-blue-600',
    status: 'not_connected', docsUrl: 'https://razorpay.com/docs/',
  },
  {
    id: 'googlemaps', name: 'Google Maps',
    desc: 'Embed your clinic location on your public clinic page. Patients can get directions.',
    icon: MapPin, iconBg: 'bg-red-100', iconColor: 'text-red-600',
    status: 'not_connected', docsUrl: 'https://developers.google.com/maps/documentation/embed',
  },
  {
    id: 'email', name: 'Email Notifications',
    desc: 'Send automated email reminders and notifications. Powered by Supabase Edge Functions.',
    icon: Mail, iconBg: 'bg-purple-100', iconColor: 'text-purple-600',
    status: 'coming_soon',
  },
]

export function IntegrationsPage() {
// clinic used for future feature flags
  const [expanded, setExpanded] = useState<string | null>(null)
  const [waToken,  setWaToken]  = useState('')
  const [waPhone,  setWaPhone]  = useState('')
  const [rzpKey,   setRzpKey]   = useState(import.meta.env.VITE_RAZORPAY_KEY_ID ?? '')
  const [mapsKey,  setMapsKey]  = useState('')
  const [saved,    setSaved]    = useState<string | null>(null)

  function handleSave(id: string) {
    // In production: save to Supabase clinic settings or Edge Function secrets
    setSaved(id)
    setTimeout(() => setSaved(null), 3000)
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6 animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Integrations</h1>
        <p className="text-sm text-slate-500 mt-0.5">Connect third-party services to extend DentFlow</p>
      </div>

      <div className="space-y-3">
        {INTEGRATIONS.map(ig => {
          const Icon  = ig.icon
          const isExp = expanded === ig.id

          return (
            <Card key={ig.id} className={isExp ? 'ring-1 ring-teal-300' : ''}>
              <CardContent className="p-0">
                <button
                  className="w-full flex items-center gap-4 p-5 text-left hover:bg-slate-50 transition-colors rounded-xl"
                  onClick={() => setExpanded(isExp ? null : ig.id)}
                  disabled={ig.status === 'coming_soon'}
                >
                  <div className={`flex h-11 w-11 items-center justify-center rounded-xl shrink-0 ${ig.iconBg}`}>
                    <Icon className={`h-5 w-5 ${ig.iconColor}`} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="font-semibold text-slate-900">{ig.name}</p>
                      {ig.status === 'connected' && (
                        <Badge variant="success" className="text-[10px]"><CheckCircle2 className="h-2.5 w-2.5 mr-0.5" />Connected</Badge>
                      )}
                      {ig.status === 'coming_soon' && (
                        <Badge variant="secondary" className="text-[10px]">Coming Soon</Badge>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">{ig.desc}</p>
                  </div>
                  {ig.status !== 'coming_soon' && (
                    <ChevronRight className={`h-4 w-4 text-slate-400 transition-transform shrink-0 ${isExp ? 'rotate-90' : ''}`} />
                  )}
                </button>

                {/* Expanded config */}
                {isExp && ig.id === 'whatsapp' && (
                  <div className="px-5 pb-5 space-y-4 border-t pt-4">
                    <p className="text-xs text-slate-500">{ig.desc}</p>
                    <div className="space-y-3">
                      <div className="space-y-1.5">
                        <Label>WhatsApp Access Token</Label>
                        <Input type="password" placeholder="EAAxxxxx…" value={waToken}
                          onChange={e => setWaToken(e.target.value)} />
                        <p className="text-xs text-slate-400">From Meta Business Manager → WhatsApp → API Setup</p>
                      </div>
                      <div className="space-y-1.5">
                        <Label>Phone Number ID</Label>
                        <Input placeholder="1234567890" value={waPhone}
                          onChange={e => setWaPhone(e.target.value)} />
                      </div>
                    </div>
                    <div className="rounded-lg bg-yellow-50 border border-yellow-200 p-3 text-xs text-yellow-800">
                      ⚠️ Access tokens must be stored securely in Supabase Edge Function secrets — never in browser storage. This form is for configuration reference only.
                    </div>
                    <div className="flex gap-3">
                      {ig.docsUrl && (
                        <Button size="sm" variant="outline" onClick={() => window.open(ig.docsUrl, '_blank')}>
                          <ExternalLink className="h-3.5 w-3.5" /> View Docs
                        </Button>
                      )}
                      <Button size="sm" onClick={() => handleSave(ig.id)}>
                        {saved === ig.id ? <><CheckCircle2 className="h-4 w-4" /> Saved</> : 'Save Configuration'}
                      </Button>
                    </div>
                  </div>
                )}

                {isExp && ig.id === 'razorpay' && (
                  <div className="px-5 pb-5 space-y-4 border-t pt-4">
                    <p className="text-xs text-slate-500">{ig.desc}</p>
                    <div className="space-y-3">
                      <div className="space-y-1.5">
                        <Label>Razorpay Key ID (Public)</Label>
                        <Input placeholder="rzp_live_xxxx" value={rzpKey}
                          onChange={e => setRzpKey(e.target.value)} />
                        <p className="text-xs text-slate-400">Your public key from Razorpay Dashboard → Settings → API Keys</p>
                      </div>
                      <div className="rounded-lg bg-yellow-50 border border-yellow-200 p-3 text-xs text-yellow-800">
                        ⚠️ Your Razorpay Secret Key must ONLY be stored in Supabase Edge Function secrets (RAZORPAY_SECRET). Never put it in frontend code or environment variables.
                      </div>
                    </div>
                    <div className="flex gap-3">
                      {ig.docsUrl && (
                        <Button size="sm" variant="outline" onClick={() => window.open(ig.docsUrl, '_blank')}>
                          <ExternalLink className="h-3.5 w-3.5" /> View Docs
                        </Button>
                      )}
                      <Button size="sm" onClick={() => handleSave(ig.id)}>
                        {saved === ig.id ? <><CheckCircle2 className="h-4 w-4" /> Saved</> : 'Save Configuration'}
                      </Button>
                    </div>
                  </div>
                )}

                {isExp && ig.id === 'googlemaps' && (
                  <div className="px-5 pb-5 space-y-4 border-t pt-4">
                    <p className="text-xs text-slate-500">{ig.desc}</p>
                    <div className="space-y-1.5">
                      <Label>Google Maps Embed URL</Label>
                      <Input placeholder="https://www.google.com/maps/embed?pb=…" value={mapsKey}
                        onChange={e => setMapsKey(e.target.value)} />
                      <p className="text-xs text-slate-400">
                        Go to Google Maps → search your clinic → Share → Embed a map → copy the src URL
                      </p>
                    </div>
                    <div className="flex gap-3">
                      {ig.docsUrl && (
                        <Button size="sm" variant="outline" onClick={() => window.open(ig.docsUrl, '_blank')}>
                          <ExternalLink className="h-3.5 w-3.5" /> How to get embed URL
                        </Button>
                      )}
                      <Button size="sm" onClick={() => handleSave(ig.id)}>
                        {saved === ig.id ? <><CheckCircle2 className="h-4 w-4" /> Saved</> : 'Save'}
                      </Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          )
        })}
      </div>

      <Card className="bg-slate-50 border-dashed">
        <CardContent className="p-5 text-center">
          <p className="text-sm font-medium text-slate-700">Need a custom integration?</p>
          <p className="text-xs text-slate-400 mt-1">
            DentFlow supports custom integrations via Supabase Edge Functions and webhooks.
            Contact support for enterprise integration requirements.
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
