import React, { createContext, useContext, useEffect, useState } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import type { Database } from '@/types/database'

type Profile = Database['public']['Tables']['profiles']['Row']
type Clinic = Database['public']['Tables']['clinics']['Row']

interface AuthContextValue {
  session: Session | null
  user: User | null
  profile: Profile | null
  clinic: Clinic | null
  loading: boolean
  needsOnboarding: boolean
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>
  signUp: (email: string, password: string, fullName: string) => Promise<{ error: Error | null }>
  signOut: () => Promise<void>
  refreshProfile: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [user, setUser] = useState<User | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [clinic, setClinic] = useState<Clinic | null>(null)
  const [loading, setLoading] = useState(true)
  const [needsOnboarding, setNeedsOnboarding] = useState(false)

  async function loadProfile(userId: string) {
    const { data: profileData } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle()   // won't error on 0 rows

    setProfile(profileData)

    if (profileData) {
      // Load the clinic this user owns or belongs to
      // Use maybeSingle() — single() throws PGRST116 when no rows exist yet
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
  }

  // refreshProfile — always uses the live session, not potentially-stale `user` state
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
          setProfile(null)
          setClinic(null)
          setNeedsOnboarding(false)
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
      email,
      password,
      options: { data: { full_name: fullName } },
    })
    return { error }
  }

  async function signOut() {
    await supabase.auth.signOut()
    setProfile(null)
    setClinic(null)
    setNeedsOnboarding(false)
  }

  return (
    <AuthContext.Provider
      value={{ session, user, profile, clinic, loading, needsOnboarding, signIn, signUp, signOut, refreshProfile }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
