import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Stethoscope, Loader2, CheckCircle2 } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'

const registerSchema = z.object({
  fullName:   z.string().min(2, 'Full name is required'),
  email:      z.string().email('Enter a valid email'),
  phone:      z.string().min(10, 'Enter a valid phone number'),
  password:   z.string().min(8, 'Password must be at least 8 characters'),
  clinicName: z.string().min(2, 'Clinic name is required'),
  city:       z.string().min(2, 'City is required'),
  state:      z.string().min(2, 'State is required'),
  pincode:    z.string().length(6, 'Enter a valid 6-digit PIN code'),
})

type RegisterForm = z.infer<typeof registerSchema>

function friendlyError(msg: string): string {
  const m = msg.toLowerCase()
  if (m.includes('already registered') || m.includes('already been registered') || m.includes('422') || m.includes('unique'))
    return 'This email is already registered. Please sign in instead.'
  if (m.includes('rate limit') || m.includes('429'))
    return 'Too many sign-up attempts. Please wait a few minutes and try again.'
  if (m.includes('invalid email'))
    return 'Please enter a valid email address.'
  if (m.includes('password'))
    return 'Password must be at least 8 characters.'
  return msg
}

export function RegisterPage() {
  const { signUp } = useAuth()
  const navigate = useNavigate()
  const [serverError, setServerError] = useState('')
  const [step, setStep] = useState<1 | 2>(1)
  const [registered, setRegistered] = useState(false)

  const { register, handleSubmit, trigger, formState: { errors, isSubmitting } } = useForm<RegisterForm>({
    resolver: zodResolver(registerSchema),
  })

  async function handleStep1Next() {
    const valid = await trigger(['fullName', 'email', 'phone', 'password'])
    if (valid) { setServerError(''); setStep(2) }
  }

  async function onSubmit(data: RegisterForm) {
    setServerError('')
    const { error } = await signUp(data.email, data.password, data.fullName)

    if (error) {
      // Go back to step 1 so the user can change their email if it's a duplicate
      const friendly = friendlyError(error.message)
      setServerError(friendly)
      if (friendly.includes('already registered')) setStep(1)
      return
    }

    // Store onboarding data for use after email verification
    localStorage.setItem('dentflow_onboarding', JSON.stringify({
      clinicName: data.clinicName,
      city:       data.city,
      state:      data.state,
      pincode:    data.pincode,
      phone:      data.phone,
    }))
    setRegistered(true)
  }

  if (registered) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-teal-50 via-white to-slate-50 p-4">
        <Card className="max-w-md w-full shadow-lg border-0 text-center p-8">
          <CheckCircle2 className="h-14 w-14 text-teal-500 mx-auto mb-4" />
          <h2 className="text-xl font-bold text-slate-900 mb-2">Check your inbox</h2>
          <p className="text-slate-500 text-sm mb-6">
            We've sent a verification link to your email. Click it to activate your DentFlow account
            and complete clinic setup.
          </p>
          <Button variant="outline" onClick={() => navigate('/login')}>Back to Login</Button>
        </Card>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-teal-50 via-white to-slate-50 p-4">
      <div className="w-full max-w-lg">
        <div className="flex items-center justify-center gap-2 mb-8">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-600 text-white">
            <Stethoscope className="h-5 w-5" />
          </div>
          <span className="text-2xl font-bold text-slate-900">DentFlow</span>
        </div>

        {/* Step indicator */}
        <div className="flex items-center gap-2 mb-6 justify-center">
          {[1, 2].map((s) => (
            <React.Fragment key={s}>
              <div className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold ${
                step >= s ? 'bg-teal-600 text-white' : 'bg-slate-200 text-slate-500'
              }`}>{s}</div>
              {s < 2 && <div className={`h-0.5 w-12 ${step > s ? 'bg-teal-600' : 'bg-slate-200'}`} />}
            </React.Fragment>
          ))}
        </div>

        <Card className="shadow-lg border-0">
          <CardHeader className="pb-4">
            <CardTitle className="text-xl">
              {step === 1 ? 'Create your account' : 'Set up your clinic'}
            </CardTitle>
            <CardDescription>
              {step === 1
                ? 'Start your 14-day free trial — no credit card required'
                : 'Tell us about your dental clinic'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">

              {/* Step 1 — Account details */}
              {step === 1 && (
                <>
                  {serverError && (
                    <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2.5 text-sm text-red-600">
                      {serverError}
                      {serverError.includes('already registered') && (
                        <span className="ml-1">
                          <Link to="/login" className="font-semibold underline hover:text-red-700">Sign in →</Link>
                        </span>
                      )}
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-4">
                    <div className="col-span-2 space-y-1.5">
                      <Label>Full Name</Label>
                      <Input placeholder="Dr. Priya Sharma" {...register('fullName')} />
                      {errors.fullName && <p className="text-xs text-red-500">{errors.fullName.message}</p>}
                    </div>
                    <div className="space-y-1.5">
                      <Label>Email</Label>
                      <Input type="email" placeholder="doctor@clinic.com" {...register('email')} />
                      {errors.email && <p className="text-xs text-red-500">{errors.email.message}</p>}
                    </div>
                    <div className="space-y-1.5">
                      <Label>Phone</Label>
                      <Input type="tel" placeholder="+91 98765 43210" {...register('phone')} />
                      {errors.phone && <p className="text-xs text-red-500">{errors.phone.message}</p>}
                    </div>
                    <div className="col-span-2 space-y-1.5">
                      <Label>Password</Label>
                      <Input type="password" placeholder="Min. 8 characters" {...register('password')} />
                      {errors.password && <p className="text-xs text-red-500">{errors.password.message}</p>}
                    </div>
                  </div>
                  <Button type="button" className="w-full" onClick={handleStep1Next}>
                    Continue
                  </Button>
                </>
              )}

              {/* Step 2 — Clinic details */}
              {step === 2 && (
                <>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="col-span-2 space-y-1.5">
                      <Label>Clinic Name</Label>
                      <Input placeholder="Sharma Dental Care" {...register('clinicName')} />
                      {errors.clinicName && <p className="text-xs text-red-500">{errors.clinicName.message}</p>}
                    </div>
                    <div className="space-y-1.5">
                      <Label>City</Label>
                      <Input placeholder="Faridabad" {...register('city')} />
                      {errors.city && <p className="text-xs text-red-500">{errors.city.message}</p>}
                    </div>
                    <div className="space-y-1.5">
                      <Label>State</Label>
                      <Input placeholder="Haryana" {...register('state')} />
                      {errors.state && <p className="text-xs text-red-500">{errors.state.message}</p>}
                    </div>
                    <div className="space-y-1.5">
                      <Label>PIN Code</Label>
                      <Input placeholder="121001" {...register('pincode')} />
                      {errors.pincode && <p className="text-xs text-red-500">{errors.pincode.message}</p>}
                    </div>
                  </div>

                  {serverError && (
                    <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-600">
                      {serverError}
                    </div>
                  )}

                  <div className="flex gap-3">
                    <Button type="button" variant="outline" className="flex-1" onClick={() => { setStep(1); setServerError('') }}>
                      Back
                    </Button>
                    <Button type="submit" className="flex-1" disabled={isSubmitting}>
                      {isSubmitting
                        ? <><Loader2 className="h-4 w-4 animate-spin" /> Creating…</>
                        : 'Create Clinic'}
                    </Button>
                  </div>
                </>
              )}
            </form>

            <p className="mt-5 text-center text-sm text-slate-500">
              Already have an account?{' '}
              <Link to="/login" className="text-teal-600 font-medium hover:underline">Sign in</Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
