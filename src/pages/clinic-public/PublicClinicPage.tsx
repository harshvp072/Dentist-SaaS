import { useState, useEffect } from 'react'
import { useParams } from 'react-router-dom'
import { MapPin, Phone, Clock, Stethoscope, User } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { ClinicChatWidget } from '@/components/ai'
import type { PublicClinicAISettings } from '@/types/database'

interface ClinicPublicData {
  id: string
  name: string
  city: string | null
  address: string | null
  phone: string | null
  working_hours: unknown
  clinic_website_settings: Array<{
    tagline: string | null
    about_text: string | null
    doctor_bio: string | null
    doctor_qualifications: string | null
    google_maps_embed: string | null
    seo_title: string | null
    seo_description: string | null
    is_published: boolean
  }>
}

export function PublicClinicPage() {
  const { slug } = useParams<{ slug: string }>()
  const [clinic, setClinic] = useState<ClinicPublicData | null>(null)
  const [aiSettings, setAiSettings] = useState<PublicClinicAISettings | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!slug) return

    // Fetch clinic by slug directly
    ;(supabase as any)
      .from('clinics')
      .select('id, name, city, address, phone, working_hours')
      .eq('slug', slug)
      .eq('is_active', true)
      .maybeSingle()
      .then(async ({ data: clinicData, error: _clinicErr }: { data: Omit<ClinicPublicData, 'clinic_website_settings'> | null; error: unknown }) => {
        if (!clinicData) { setLoading(false); return }

        // Fetch website settings separately
        const { data: wsData, error: _wsErr } = await (supabase as any)
          .from('clinic_website_settings')
          .select('tagline, about_text, doctor_bio, doctor_qualifications, google_maps_embed, seo_title, seo_description, is_published')
          .eq('clinic_id', clinicData.id)
          .maybeSingle()


        setClinic({ ...clinicData, clinic_website_settings: wsData ? [wsData] : [] })

        // Fetch AI settings
        const { data: ai } = await (supabase as any)
          .from('public_clinic_ai_settings')
          .select('clinic_id, enabled, assistant_name, welcome_message, emergency_phone')
          .eq('clinic_id', clinicData.id)
          .maybeSingle()

        setAiSettings(ai)
        setLoading(false)
      })
  }, [slug])

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="space-y-3 w-64 animate-pulse">
          <div className="h-4 rounded bg-slate-200 w-full" />
          <div className="h-4 rounded bg-slate-200 w-3/4" />
          <div className="h-4 rounded bg-slate-200 w-1/2" />
        </div>
      </div>
    )
  }

  const ws = clinic?.clinic_website_settings?.[0]

  if (!clinic || !ws?.is_published) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="text-center space-y-3">
          <Stethoscope className="mx-auto h-12 w-12 text-slate-300" />
          <h1 className="text-xl font-semibold text-slate-700">Clinic not found</h1>
          <p className="text-sm text-slate-500">This clinic page is not available.</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="bg-teal-700 text-white py-10 px-4">
        <div className="max-w-2xl mx-auto space-y-1">
          <h1 className="text-3xl font-bold">{clinic.name}</h1>
          {ws.tagline && <p className="text-teal-100 text-lg">{ws.tagline}</p>}
          <div className="flex flex-wrap gap-4 pt-3 text-sm text-teal-100">
            {clinic.address && (
              <span className="flex items-center gap-1">
                <MapPin className="h-4 w-4" />
                {[clinic.address, clinic.city].filter(Boolean).join(', ')}
              </span>
            )}
            {clinic.phone && (
              <a href={`tel:${clinic.phone}`} className="flex items-center gap-1 hover:text-white">
                <Phone className="h-4 w-4" />
                {clinic.phone}
              </a>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 py-8 space-y-8">
        {/* About */}
        {ws.about_text && (
          <section className="bg-white rounded-xl border border-slate-200 p-6 space-y-2">
            <h2 className="text-lg font-semibold text-slate-800">About Us</h2>
            <p className="text-slate-600 text-sm leading-relaxed whitespace-pre-wrap">{ws.about_text}</p>
          </section>
        )}

        {/* Doctor */}
        {(ws.doctor_bio || ws.doctor_qualifications) && (
          <section className="bg-white rounded-xl border border-slate-200 p-6 space-y-2">
            <h2 className="text-lg font-semibold text-slate-800 flex items-center gap-2">
              <User className="h-5 w-5 text-teal-600" /> Our Doctor
            </h2>
            {ws.doctor_qualifications && (
              <p className="text-xs font-medium text-teal-700 bg-teal-50 inline-block px-2 py-0.5 rounded-full">
                {ws.doctor_qualifications}
              </p>
            )}
            {ws.doctor_bio && (
              <p className="text-slate-600 text-sm leading-relaxed whitespace-pre-wrap">{ws.doctor_bio}</p>
            )}
          </section>
        )}

        {/* Working hours */}
        {clinic.working_hours != null && (
          <section className="bg-white rounded-xl border border-slate-200 p-6 space-y-2">
            <h2 className="text-lg font-semibold text-slate-800 flex items-center gap-2">
              <Clock className="h-5 w-5 text-teal-600" /> Working Hours
            </h2>
            <pre className="text-slate-600 text-sm font-sans whitespace-pre-wrap">
              {typeof clinic.working_hours === 'string'
                ? clinic.working_hours
                : JSON.stringify(clinic.working_hours, null, 2)}
            </pre>
          </section>
        )}

        {/* Map */}
        {ws.google_maps_embed && (
          <section className="bg-white rounded-xl border border-slate-200 p-6 space-y-2">
            <h2 className="text-lg font-semibold text-slate-800 flex items-center gap-2">
              <MapPin className="h-5 w-5 text-teal-600" /> Location
            </h2>
            <div className="rounded-lg overflow-hidden border border-slate-100">
              <iframe
                src={ws.google_maps_embed}
                width="100%"
                height="300"
                style={{ border: 0 }}
                allowFullScreen
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                title="Clinic location map"
              />
            </div>
          </section>
        )}
      </main>

      <footer className="text-center py-6 text-xs text-slate-400">
        Powered by DentFlow &copy; {new Date().getFullYear()}
      </footer>

      {/* AI Chat Widget */}
      {ws.is_published && aiSettings?.enabled && slug && (
        <ClinicChatWidget
          clinicSlug={slug}
          assistantName={aiSettings.assistant_name}
          welcomeMessage={aiSettings.welcome_message}
          emergencyPhone={aiSettings.emergency_phone}
        />
      )}
    </div>
  )
}
