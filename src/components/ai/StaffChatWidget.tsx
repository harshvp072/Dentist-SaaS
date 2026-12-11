/**
 * StaffChatWidget — floating AI assistant on every staff dashboard page.
 * Fetches the clinic's AI settings using the authenticated session,
 * then renders ClinicChatWidget if the AI is enabled.
 */
import { useState, useEffect } from 'react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { ClinicChatWidget } from './ClinicChatWidget'

export function StaffChatWidget() {
  const { clinic } = useAuth()
  const [enabled, setEnabled] = useState(false)
  const [assistantName, setAssistantName] = useState('DentFlow Assistant')
  const [welcomeMessage, setWelcomeMessage] = useState<string | null>(null)
  const [emergencyPhone, setEmergencyPhone] = useState<string | null>(null)
  const [slug, setSlug] = useState<string | null>(null)

  useEffect(() => {
    if (!clinic?.id) return

    // Fetch AI settings for this clinic (authenticated read)
    supabase
      .from('clinic_ai_settings')
      .select('enabled, assistant_name, welcome_message, emergency_phone')
      .eq('clinic_id', clinic.id)
      .maybeSingle()
      .then(({ data }) => {
        if (!data) return
        const d = data as {
          enabled: boolean
          assistant_name: string
          welcome_message: string | null
          emergency_phone: string | null
        }
        setEnabled(d.enabled)
        setAssistantName(d.assistant_name ?? 'DentFlow Assistant')
        setWelcomeMessage(d.welcome_message)
        setEmergencyPhone(d.emergency_phone ?? clinic.phone ?? null)
      })

    setSlug(clinic.slug)
  }, [clinic?.id, clinic?.slug, clinic?.phone])

  if (!enabled || !slug) return null

  return (
    <ClinicChatWidget
      clinicSlug={slug}
      assistantName={assistantName}
      welcomeMessage={welcomeMessage}
      emergencyPhone={emergencyPhone}
    />
  )
}
