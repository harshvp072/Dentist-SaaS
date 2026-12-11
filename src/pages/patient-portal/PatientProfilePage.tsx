import { Phone, Hash } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { getInitials } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { useNavigate } from 'react-router-dom'

export function PatientProfilePortalPage() {
  const { profile, patientRecord, signOut } = useAuth()
  const navigate = useNavigate()

  async function handleSignOut() {
    await signOut()
    navigate('/patient/login')
  }

  return (
    <div className="max-w-lg mx-auto space-y-5 animate-fade-in">
      <h1 className="text-2xl font-bold text-slate-900">My Profile</h1>

      <Card>
        <CardContent className="p-6">
          <div className="flex items-center gap-4">
            <Avatar className="h-16 w-16 text-xl">
              <AvatarFallback>{getInitials(profile?.full_name ?? 'P')}</AvatarFallback>
            </Avatar>
            <div>
              <p className="text-xl font-bold text-slate-900">{profile?.full_name}</p>
              <p className="text-sm text-slate-400 mt-0.5">Patient</p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-sm">Patient Details</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {[
            { label: 'Patient ID',   value: patientRecord?.patient_number, icon: Hash },
            { label: 'Phone',        value: profile?.phone,                icon: Phone },
          ].filter(r => r.value).map(row => (
            <div key={row.label} className="flex items-center gap-3 text-sm">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 shrink-0">
                <row.icon className="h-4 w-4 text-slate-500" />
              </div>
              <div>
                <p className="text-xs text-slate-400">{row.label}</p>
                <p className="font-medium text-slate-800">{row.value}</p>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <div className="pt-2">
        <Button variant="outline" className="w-full border-red-200 text-red-600 hover:bg-red-50" onClick={handleSignOut}>
          Sign Out
        </Button>
      </div>

      <p className="text-xs text-center text-slate-400">
        To update your personal details, contact the clinic directly.
      </p>
    </div>
  )
}
