import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Stethoscope, Loader2, CheckCircle2, User } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'

const schema = z.object({
  fullName:  z.string().min(2, 'Full name required'),
  phone:     z.string().min(10, 'Enter 10-digit phone number'),
  email:     z.string().email('Enter valid email'),
  password:  z.string().min(8, 'Minimum 8 characters'),
})
type FormData = z.infer<typeof schema>

export function PatientRegisterPage() {
  const { signUpAsPatient } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const clinicSlug = searchParams.get('clinic') ?? ''
  const [registered, setRegistered] = useState(false)
  const [serverError, setServerError] = useState('')

  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<FormData>({
    resolver: zodResolver(schema),
  })

  async function onSubmit(data: FormData) {
    setServerError('')
    const { error } = await signUpAsPatient(data.email, data.password, data.fullName, data.phone, clinicSlug)
    if (error) { setServerError(error.message); return }
    setRegistered(true)
  }

  if (!clinicSlug) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-teal-50 to-white p-4">
        <Card className="max-w-sm w-full text-center p-8">
          <p className="text-red-600 font-medium">Invalid registration link.</p>
          <p className="text-sm text-slate-500 mt-2">Please use the link provided by your clinic.</p>
        </Card>
      </div>
    )
  }

  if (registered) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-teal-50 to-white p-4">
        <Card className="max-w-sm w-full text-center p-8">
          <CheckCircle2 className="h-14 w-14 text-teal-500 mx-auto mb-4" />
          <h2 className="text-xl font-bold text-slate-900 mb-2">Check your inbox</h2>
          <p className="text-slate-500 text-sm mb-6">
            We've sent a verification link to your email. Click it then sign in to access your patient portal.
          </p>
          <Button onClick={() => navigate('/patient/login')} className="w-full">Go to Sign In</Button>
        </Card>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-teal-50 to-white p-4">
      <div className="w-full max-w-md">
        <div className="flex items-center justify-center gap-2 mb-8">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-600 text-white">
            <Stethoscope className="h-5 w-5" />
          </div>
          <span className="text-2xl font-bold text-slate-900">Patient Portal</span>
        </div>

        <Card className="shadow-lg border-0">
          <CardHeader>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-100 mb-2">
              <User className="h-5 w-5 text-teal-700" />
            </div>
            <CardTitle>Create Patient Account</CardTitle>
            <CardDescription>Book appointments and view your bills online</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div className="space-y-1.5">
                <Label>Full Name</Label>
                <Input placeholder="Your full name" {...register('fullName')} />
                {errors.fullName && <p className="text-xs text-red-500">{errors.fullName.message}</p>}
              </div>
              <div className="space-y-1.5">
                <Label>Phone Number</Label>
                <Input placeholder="10-digit mobile number" {...register('phone')} />
                {errors.phone && <p className="text-xs text-red-500">{errors.phone.message}</p>}
              </div>
              <div className="space-y-1.5">
                <Label>Email</Label>
                <Input type="email" placeholder="your@email.com" {...register('email')} />
                {errors.email && <p className="text-xs text-red-500">{errors.email.message}</p>}
              </div>
              <div className="space-y-1.5">
                <Label>Password</Label>
                <Input type="password" placeholder="Min. 8 characters" {...register('password')} />
                {errors.password && <p className="text-xs text-red-500">{errors.password.message}</p>}
              </div>

              {serverError && (
                <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-600">
                  {serverError}
                </div>
              )}

              <Button type="submit" className="w-full" disabled={isSubmitting}>
                {isSubmitting ? <><Loader2 className="h-4 w-4 animate-spin" /> Creating account…</> : 'Create Account'}
              </Button>
            </form>
            <p className="mt-4 text-center text-sm text-slate-500">
              Already have an account?{' '}
              <Link to="/patient/login" className="text-teal-600 underline">Sign in</Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
