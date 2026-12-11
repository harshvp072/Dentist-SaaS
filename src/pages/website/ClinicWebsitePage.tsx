import { useState, useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Globe, CheckCircle2, Loader2, Share2, Copy, ExternalLink, Stethoscope, MapPin, Clock } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
// Separator used in future sections

const schema = z.object({
  tagline:               z.string().optional(),
  about_text:            z.string().optional(),
  doctor_qualifications: z.string().optional(),
  doctor_bio:            z.string().optional(),
  google_maps_embed:     z.string().optional(),
  seo_title:             z.string().optional(),
  seo_description:       z.string().optional(),
  is_published:          z.boolean(),
})
type FormData = z.infer<typeof schema>

export function ClinicWebsitePage() {
  const { clinic } = useAuth()
  const [saving, setSaving]       = useState(false)
  const [saved,  setSaved]        = useState(false)
  const [error,  setError]        = useState('')
  const [copied, setCopied]       = useState(false)
  const [settingsId, setSettingsId] = useState<string | null>(null)

  const publicUrl = `${import.meta.env.VITE_APP_URL ?? 'https://dentflow.in'}/clinic/${clinic?.slug ?? 'your-clinic'}`

  const { register, handleSubmit, reset, watch, setValue, formState: { isDirty } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { is_published: false },
  })

  const isPublished = watch('is_published')

  useEffect(() => {
    if (!clinic?.id) return
    supabase.from('clinic_website_settings').select('*').eq('clinic_id', clinic.id).maybeSingle()
      .then(({ data }) => {
        const ws = data as {
          id: string; tagline: string | null; about_text: string | null
          doctor_qualifications: string | null; doctor_bio: string | null
          google_maps_embed: string | null; seo_title: string | null
          seo_description: string | null; is_published: boolean
        } | null
        if (ws) {
          setSettingsId(ws.id)
          reset({
            tagline:               ws.tagline ?? '',
            about_text:            ws.about_text ?? '',
            doctor_qualifications: ws.doctor_qualifications ?? '',
            doctor_bio:            ws.doctor_bio ?? '',
            google_maps_embed:     ws.google_maps_embed ?? '',
            seo_title:             ws.seo_title ?? '',
            seo_description:       ws.seo_description ?? '',
            is_published:          ws.is_published ?? false,
          })
        }
      })
  }, [clinic?.id, reset])

  async function onSubmit(data: FormData) {
    if (!clinic?.id) return
    setSaving(true); setError(''); setSaved(false)
    try {
      if (settingsId) {
        const { error: err } = await (supabase.from('clinic_website_settings') as any)
          .update({ ...data }).eq('id', settingsId)
        if (err) throw err
      } else {
        const { data: created, error: err } = await (supabase.from('clinic_website_settings') as any)
          .insert({ clinic_id: clinic.id, ...data }).select('id').single()
        if (err) throw err
        setSettingsId(created.id)
      }
      setSaved(true)
      setTimeout(() => setSaved(false), 3000)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  function copyUrl() {
    navigator.clipboard.writeText(publicUrl)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6 animate-fade-in">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Clinic Website</h1>
          <p className="text-sm text-slate-500 mt-0.5">Your free public clinic page</p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant={isPublished ? 'success' : 'secondary'}>
            {isPublished ? '● Live' : '○ Draft'}
          </Badge>
          <Button size="sm" variant="outline" onClick={() => window.open(publicUrl, '_blank')}>
            <ExternalLink className="h-4 w-4" /> Preview
          </Button>
        </div>
      </div>

      {/* Public URL */}
      <Card className="bg-teal-50 border-teal-200">
        <CardContent className="p-4">
          <p className="text-xs font-semibold text-teal-700 mb-1">Your Public Clinic URL</p>
          <div className="flex items-center gap-2">
            <code className="flex-1 text-sm text-teal-900 bg-white rounded-lg px-3 py-2 border border-teal-200 truncate">
              {publicUrl}
            </code>
            <Button size="sm" variant="outline" className="border-teal-300" onClick={copyUrl}>
              {copied ? <CheckCircle2 className="h-4 w-4 text-green-600" /> : <Copy className="h-4 w-4" />}
            </Button>
            <Button size="sm" className="bg-green-600 hover:bg-green-700"
              onClick={() => window.open(`https://wa.me/?text=Visit my dental clinic: ${encodeURIComponent(publicUrl)}`, '_blank')}>
              <Share2 className="h-4 w-4" /> Share
            </Button>
          </div>
        </CardContent>
      </Card>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">

        {/* Publish toggle */}
        <Card>
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="font-medium text-slate-800">Page Visibility</p>
              <p className="text-xs text-slate-400 mt-0.5">
                {isPublished ? 'Your clinic page is live and visible to patients.' : 'Your page is hidden. Publish to make it public.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setValue('is_published', !isPublished, { shouldDirty: true })}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                isPublished ? 'bg-teal-600' : 'bg-slate-300'
              }`}
            >
              <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                isPublished ? 'translate-x-6' : 'translate-x-1'
              }`} />
            </button>
          </CardContent>
        </Card>

        {/* Clinic info section */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm flex items-center gap-2">
              <Globe className="h-4 w-4 text-teal-600" /> Clinic Branding
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label>Tagline</Label>
              <Input placeholder="e.g. Your smile is our priority" {...register('tagline')} />
            </div>
            <div className="space-y-1.5">
              <Label>About Your Clinic</Label>
              <textarea {...register('about_text')} rows={4}
                placeholder="Tell patients about your clinic, services, and what makes you unique…"
                className="flex w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none" />
            </div>
          </CardContent>
        </Card>

        {/* Doctor section */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm flex items-center gap-2">
              <Stethoscope className="h-4 w-4 text-teal-600" /> Doctor Profile
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label>Qualifications</Label>
              <Input placeholder="BDS, MDS – Orthodontics, 10+ years experience" {...register('doctor_qualifications')} />
            </div>
            <div className="space-y-1.5">
              <Label>Doctor Bio</Label>
              <textarea {...register('doctor_bio')} rows={3}
                placeholder="Brief introduction about the doctor…"
                className="flex w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none" />
            </div>
          </CardContent>
        </Card>

        {/* Location */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm flex items-center gap-2">
              <MapPin className="h-4 w-4 text-teal-600" /> Location
            </CardTitle>
            <CardDescription>Clinic address is pulled from your Clinic Profile settings</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
              <p className="font-medium">{clinic?.name}</p>
              <p className="text-slate-500">{[clinic?.address, clinic?.city, clinic?.state, clinic?.pincode].filter(Boolean).join(', ')}</p>
            </div>
            <div className="space-y-1.5">
              <Label>Google Maps Embed URL</Label>
              <Input placeholder="https://www.google.com/maps/embed?pb=…" {...register('google_maps_embed')} />
              <p className="text-xs text-slate-400">Google Maps → Share → Embed a map → copy the src attribute value</p>
            </div>
          </CardContent>
        </Card>

        {/* SEO */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">SEO Settings</CardTitle>
            <CardDescription>Help patients find you on Google</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label>Page Title</Label>
              <Input placeholder={`${clinic?.name ?? 'Dental Clinic'} – Faridabad`} {...register('seo_title')} />
            </div>
            <div className="space-y-1.5">
              <Label>Meta Description</Label>
              <textarea {...register('seo_description')} rows={2}
                placeholder="Best dental clinic in Faridabad offering RCT, implants, braces and more…"
                className="flex w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none" />
            </div>
          </CardContent>
        </Card>

        {error && <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-600">{error}</div>}

        <div className="flex justify-end gap-3">
          {saved && <span className="flex items-center gap-1 text-sm text-teal-600"><CheckCircle2 className="h-4 w-4" /> Saved</span>}
          <Button type="submit" disabled={saving || !isDirty}>
            {saving ? <><Loader2 className="h-4 w-4 animate-spin" /> Saving…</> : 'Save Changes'}
          </Button>
        </div>
      </form>

      {/* Coming soon features */}
      <Card className="bg-slate-50 border-dashed">
        <CardHeader><CardTitle className="text-sm text-slate-600">Coming in Phase 4</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-2 gap-2">
          {['Services list editor', 'Photo gallery upload', 'Patient testimonials', 'Online appointment booking form'].map(f => (
            <div key={f} className="flex items-center gap-2 text-xs text-slate-500">
              <Clock className="h-3 w-3" />{f}
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  )
}
