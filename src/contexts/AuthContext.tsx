import React, { createContext, useContext, useEffect, useState } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import type { Database } from '@/types/database'

type Profile = Database['public']['Tables']['profiles']['Row']
type Clinic  = Database['public']['Tables']['clinics']['Row']

// Subset of patient row needed in context
interface PatientRecord {
  id:         string
  full_name:  string
  phone:      string
  clinic_id:  string
  patient_number: string
}

type StaffRole = 'super_admin' | 'clinic_owner' | 'dentist' | 'receptionist' | 'staff'

interface AuthContextValue {
  session:          Session | null
  user:             User | null
  profile:          Profile | null
  clinic:           Clinic | null
  patientRecord:    PatientRecord | null   // non-null only when role === 'patient'
  loading:          boolean
  needsOnboarding:  boolean
  isPatient:        boolean               // convenience flag
  isStaff:          boolean               // clinic_owner | dentist | receptionist | staff
  signIn:           (email: string, password: string) => Promise<{ error: Error | null }>
  signUp:           (email: string, password: string, fullName: string) => Promise<{ error: Error | null }>
  signUpAsPatient:  (email: string, password: string, fullName: string, phone: string, clinicSlug: string) => Promise<{ error: Error | null }>
  signOut:          () => Promise<void>
  refreshProfile:   () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

const STAFF_ROLES: StaffRole[] = ['super_admin', 'clinic_owner', 'dentist', 'receptionist', 'staff']

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session,         setSession]         = useState<Session | null>(null)
  const [user,            setUser]            = useState<User | null>(null)
  const [profile,         setProfile]         = useState<Profile | null>(null)
  const [clinic,          setClinic]          = useState<Clinic | null>(null)
  const [patientRecord,   setPatientRecord]   = useState<PatientRecord | null>(null)
  const [loading,         setLoading]         = useState(true)
  const [needsOnboarding, setNeedsOnboarding] = useState(false)

  async function loadProfile(userId: string) {
    const { data: profileData } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle()

    setProfile(profileData)

    if (!profileData) return

    // ── Patient portal flow ─────────────────────────────────────────────────
    if ((profileData as { role?: string })?.role === 'patient') {
      // Find the patient record linked to this user
      const { data: pr } = await supabase
        .from('patients')
        .select('id, full_name, phone, clinic_id, patient_number')
        .eq('user_id', userId)
        .maybeSingle()

      setPatientRecord(pr as PatientRecord | null)
      setClinic(null)
      setNeedsOnboarding(false)
      return
    }

    // ── Clinic staff flow ───────────────────────────────────────────────────
    setPatientRecord(null)

    const { data: memberData } = await supabase
      .from('clinic_members')
      .select('clinic_id')
      .eq('user_id', userId)
      .eq('is_active', true)
      .limit(1)
      .maybeSingle()

    const clinicId = (memberData as { clinic_id: string } | null)?.clinic_id
    if (clinicId) {
      const { data: clinicData } = await supabase
        .from('clinics')
        .select('*')
        .eq('id', clinicId)
        .maybeSingle()
      setClinic(clinicData)
      setNeedsOnboarding(false)
    } else {
      setClinic(null)
      setNeedsOnboarding(true)
    }
  }

  async function refreshProfile() {
    const { data: { session: liveSession } } = await supabase.auth.getSession()
    if (liveSession?.user) await loadProfile(liveSession.user.id)
  }

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session)
      setUser(session?.user ?? null)
      if (session?.user) {
        loadProfile(session.user.id).finally(() => setLoading(false))
      } else {
        setLoading(false)
      }
    })

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (_event, session) => {
        setSession(session)
        setUser(session?.user ?? null)
        if (session?.user) {
          await loadProfile(session.user.id)
        } else {
          setProfile(null); setClinic(null)
          setPatientRecord(null); setNeedsOnboarding(false)
        }
        setLoading(false)
      }
    )

    return () => subscription.unsubscribe()
  }, [])

  async function signIn(email: string, password: string) {
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    return { error }
  }

  async function signUp(email: string, password: string, fullName: string) {
    const { error } = await supabase.auth.signUp({
      email, password,
      options: { data: { full_name: fullName } },
    })
    return { error }
  }

  /**
   * Patient self-registration:
   * 1. Creates Supabase auth user with role='patient' in metadata
   * 2. The handle_new_user trigger will create the profiles row
   * 3. We then link the patients record to this user_id
   */
  async function signUpAsPatient(
    email: string, password: string, fullName: string,
    phone: string, clinicSlug: string
  ) {
    // Find the clinic by slug
    const { data: clinicData } = await supabase
      .from('clinics')
      .select('id, name')
      .eq('slug', clinicSlug)
      .eq('is_active', true)
      .maybeSingle()

    if (!clinicData) {
      return { error: new Error('Clinic not found. Please check the registration link.') }
    }

    const { data: authData, error } = await supabase.auth.signUp({
      email, password,
      options: { data: { full_name: fullName, role: 'patient' } },
    })
    if (error) return { error }
    if (!authData.user) return { error: new Error('Registration failed') }

    // Update the auto-created profile to have role='patient'
    await (supabase.from('profiles') as any).update({ role: 'patient', phone })
      .eq('id', authData.user.id)

    // Check if a patient record already exists for this phone/clinic
    const { data: existing } = await supabase
      .from('patients')
      .select('id')
      .eq('clinic_id', (clinicData as { id: string }).id)
      .eq('phone', phone)
      .maybeSingle()

    if (existing) {
      // Link existing patient record to this user
      await (supabase.from('patients') as any)
        .update({ user_id: authData.user.id })
        .eq('id', (existing as { id: string }).id)
    } else {
      // Create a new patient record
      const { count } = await supabase.from('patients')
        .select('*', { count: 'exact', head: true })
        .eq('clinic_id', (clinicData as { id: string }).id)
      const patient_number = `P-${String((count ?? 0) + 1).padStart(4, '0')}`

      await (supabase.from('patients') as any).insert({
        clinic_id:      (clinicData as { id: string }).id,
        user_id:        authData.user.id,
        patient_number,
        full_name:      fullName,
        phone,
        is_active:      true,
      })
    }

    return { error: null }
  }

  async function signOut() {
    await supabase.auth.signOut()
    setProfile(null); setClinic(null)
    setPatientRecord(null); setNeedsOnboarding(false)
  }

  const isPatient = profile?.role === 'patient'
  const isStaff   = STAFF_ROLES.includes(profile?.role as StaffRole)

  return (
    <AuthContext.Provider value={{
      session, user, profile, clinic, patientRecord,
      loading, needsOnboarding, isPatient, isStaff,
      signIn, signUp, signUpAsPatient, signOut, refreshProfile,
    }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
