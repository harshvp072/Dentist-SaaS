import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { UserCog, Plus, Phone, Shield, Loader2, X } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { getInitials } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
// Badge used via className string pattern
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Skeleton } from '@/components/ui/skeleton'

const inviteSchema = z.object({
  email:    z.string().email('Enter a valid email'),
  fullName: z.string().min(2, 'Name required'),
  role:     z.enum(['dentist', 'receptionist', 'staff']),
})
type InviteForm = z.infer<typeof inviteSchema>

const ROLE_CONFIG: Record<string, { label: string; variant: any; color: string }> = {
  clinic_owner: { label: 'Owner',       variant: 'default',   color: 'bg-teal-100 text-teal-700' },
  dentist:      { label: 'Dentist',     variant: 'info',      color: 'bg-blue-100 text-blue-700' },
  receptionist: { label: 'Receptionist', variant: 'secondary', color: 'bg-purple-100 text-purple-700' },
  staff:        { label: 'Staff',       variant: 'secondary', color: 'bg-slate-100 text-slate-700' },
}

export function StaffPage() {
  const { clinic, user } = useAuth()
  const qc = useQueryClient()
  const [showInvite, setShowInvite] = useState(false)
  const [saving, setSaving]  = useState(false)
  const [inviteMsg, setInviteMsg] = useState('')
  const [inviteErr, setInviteErr] = useState('')

  const { data: members, isLoading } = useQuery({
    queryKey: ['staff', clinic?.id],
    enabled: !!clinic?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('clinic_members')
        .select('*, profiles(id, full_name, phone, avatar_url, role)')
        .eq('clinic_id', clinic!.id)
        .eq('is_active', true)
        .order('created_at')
      if (error) throw error
      return (data ?? []) as Array<{
        id: string; role: string; user_id: string
        profiles: { id: string; full_name: string | null; phone: string | null; avatar_url: string | null } | null
      }>
    },
  })

  const { register, handleSubmit, reset, formState: { errors } } = useForm<InviteForm>({
    resolver: zodResolver(inviteSchema),
    defaultValues: { role: 'receptionist' },
  })

  async function onInvite(data: InviteForm) {
    if (!clinic?.id) return
    setSaving(true); setInviteErr(''); setInviteMsg('')
    try {
      // Create the user via Supabase Auth signUp (they'll get a confirmation email)
      const { data: authData, error: authErr } = await supabase.auth.signUp({
        email: data.email,
        password: Math.random().toString(36).slice(-12) + 'Aa1!', // temp password
        options: { data: { full_name: data.fullName } },
      })
      if (authErr) throw authErr
      if (!authData.user) throw new Error('User creation failed')

      // Add to clinic_members
      const { error: memberErr } = await (supabase.from('clinic_members') as any).insert({
        clinic_id: clinic.id,
        user_id:   authData.user.id,
        role:      data.role,
        is_active: true,
      })
      if (memberErr) throw memberErr

      setInviteMsg(`Invitation sent to ${data.email}. They will receive a password reset email.`)
      reset()
      qc.invalidateQueries({ queryKey: ['staff'] })
    } catch (e: unknown) {
      setInviteErr(e instanceof Error ? e.message : 'Failed to invite')
    } finally {
      setSaving(false)
    }
  }

  async function deactivateMember(memberId: string, memberUserId: string) {
    if (memberUserId === user?.id) return // can't remove yourself
    if (!confirm('Remove this staff member?')) return
    await (supabase.from('clinic_members') as any).update({ is_active: false }).eq('id', memberId)
    qc.invalidateQueries({ queryKey: ['staff'] })
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Doctors & Staff</h1>
          <p className="text-sm text-slate-500 mt-0.5">Manage your clinic team</p>
        </div>
        <Button onClick={() => setShowInvite(v => !v)}>
          <Plus className="h-4 w-4" /> Add Staff
        </Button>
      </div>

      {/* Invite form */}
      {showInvite && (
        <Card className="border-teal-200">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm">Invite Team Member</CardTitle>
              <button onClick={() => { setShowInvite(false); reset(); setInviteErr(''); setInviteMsg('') }}
                className="text-slate-400 hover:text-slate-600"><X className="h-4 w-4" /></button>
            </div>
            <CardDescription>They will receive an email to set their password</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onInvite)} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Full Name <span className="text-red-500">*</span></Label>
                  <Input placeholder="Dr. Priya Sharma" {...register('fullName')} />
                  {errors.fullName && <p className="text-xs text-red-500">{errors.fullName.message}</p>}
                </div>
                <div className="space-y-1.5">
                  <Label>Email <span className="text-red-500">*</span></Label>
                  <Input type="email" placeholder="staff@clinic.com" {...register('email')} />
                  {errors.email && <p className="text-xs text-red-500">{errors.email.message}</p>}
                </div>
                <div className="col-span-2 space-y-1.5">
                  <Label>Role</Label>
                  <select {...register('role')}
                    className="flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    <option value="dentist">Dentist</option>
                    <option value="receptionist">Receptionist</option>
                    <option value="staff">Staff</option>
                  </select>
                </div>
              </div>
              {inviteErr && <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded p-2">{inviteErr}</p>}
              {inviteMsg && <p className="text-xs text-green-700 bg-green-50 border border-green-200 rounded p-2">{inviteMsg}</p>}
              <div className="flex justify-end gap-3">
                <Button type="button" variant="outline" onClick={() => setShowInvite(false)}>Cancel</Button>
                <Button type="submit" disabled={saving}>
                  {saving ? <><Loader2 className="h-4 w-4 animate-spin" /> Inviting…</> : 'Send Invitation'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Staff list */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm flex items-center gap-2">
            <UserCog className="h-4 w-4 text-teal-600" /> Team Members ({members?.length ?? 0})
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-6 space-y-3">
              {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-16 w-full" />)}
            </div>
          ) : !members || members.length === 0 ? (
            <div className="flex flex-col items-center py-12 text-slate-400">
              <UserCog className="h-10 w-10 mb-2 opacity-30" />
              <p className="text-sm">No staff added yet</p>
            </div>
          ) : (
            <div className="divide-y">
              {members.map(m => {
                const rc = ROLE_CONFIG[m.role] ?? ROLE_CONFIG.staff
                const isYou = m.user_id === user?.id
                return (
                  <div key={m.id} className="flex items-center gap-4 px-5 py-4">
                    <Avatar className="h-10 w-10 shrink-0">
                      <AvatarFallback>{getInitials(m.profiles?.full_name ?? 'U')}</AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="font-medium text-slate-900">{m.profiles?.full_name ?? 'Unknown'}</p>
                        {isYou && <span className="text-xs text-teal-600">(you)</span>}
                      </div>
                      <div className="flex items-center gap-3 mt-0.5">
                        {m.profiles?.phone && (
                          <span className="flex items-center gap-1 text-xs text-slate-400">
                            <Phone className="h-3 w-3" />{m.profiles.phone}
                          </span>
                        )}
                      </div>
                    </div>
                    <span className={`text-xs font-medium px-2.5 py-1 rounded-full ${rc.color}`}>
                      {rc.label}
                    </span>
                    {!isYou && m.role !== 'clinic_owner' && (
                      <button
                        onClick={() => deactivateMember(m.id, m.user_id)}
                        className="text-xs text-red-400 hover:text-red-600 transition-colors"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="bg-slate-50 border-dashed">
        <CardContent className="p-4 flex items-start gap-3">
          <Shield className="h-4 w-4 text-teal-600 mt-0.5 shrink-0" />
          <div className="text-xs text-slate-500">
            <p className="font-medium text-slate-700">Role permissions</p>
            <p className="mt-0.5">Dentists can manage patients, appointments and treatments. Receptionists can book appointments and create invoices. Staff have read-only access.</p>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
