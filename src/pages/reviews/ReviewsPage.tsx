import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Star, Share2, Copy, CheckCircle2, MessageSquare } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { formatDate } from '@/lib/utils'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'

type ClinicReview = {
  id: string
  patient_name: string
  rating: number
  review_text: string | null
  is_published: boolean
  created_at: string
}

function StarRating({ rating, size = 'sm' }: { rating: number; size?: 'sm' | 'lg' }) {
  return (
    <div className="flex gap-0.5">
      {Array.from({ length: 5 }, (_, i) => (
        <Star
          key={i}
          className={`${size === 'lg' ? 'h-5 w-5' : 'h-3.5 w-3.5'} ${
            i < rating ? 'fill-yellow-400 text-yellow-400' : 'text-slate-200'
          }`}
        />
      ))}
    </div>
  )
}

export function ReviewsPage() {
  const { clinic } = useAuth()
  const qc = useQueryClient()
  const [copied, setCopied] = useState(false)

  // Reviews link patients share
  const reviewLink = `${import.meta.env.VITE_APP_URL ?? 'http://localhost:5173'}/patient/register?clinic=${clinic?.slug ?? ''}`

  // We use clinic_website_settings.testimonials JSON array as review storage
  // until a dedicated reviews table is added
  const { data: settings, isLoading } = useQuery({
    queryKey: ['clinic-reviews', clinic?.id],
    enabled: !!clinic?.id,
    queryFn: async () => {
      const { data } = await (supabase.from('clinic_website_settings') as any)
        .select('id, testimonials, is_published')
        .eq('clinic_id', clinic!.id)
        .maybeSingle()
      return data as { id: string; testimonials: ClinicReview[] | null; is_published: boolean } | null
    },
  })

  const reviews: ClinicReview[] = (settings?.testimonials ?? []) as ClinicReview[]
  const published = reviews.filter(r => r.is_published)
  const pending   = reviews.filter(r => !r.is_published)

  const avgRating = published.length > 0
    ? (published.reduce((s, r) => s + r.rating, 0) / published.length).toFixed(1)
    : '—'

  async function togglePublish(reviewId: string, currentState: boolean) {
    if (!settings?.id) return
    const updated = reviews.map(r =>
      r.id === reviewId ? { ...r, is_published: !currentState } : r
    )
    await (supabase.from('clinic_website_settings') as any)
      .update({ testimonials: updated })
      .eq('id', settings.id)
    qc.invalidateQueries({ queryKey: ['clinic-reviews'] })
  }

  function copyLink() {
    navigator.clipboard.writeText(reviewLink)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Reviews</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Collect and manage patient testimonials for your clinic page
        </p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-5 text-center">
            <div className="flex justify-center mb-1">
              <StarRating rating={Math.round(Number(avgRating))} size="lg" />
            </div>
            <p className="text-2xl font-bold text-slate-900">{avgRating}</p>
            <p className="text-xs text-slate-400 mt-0.5">Average rating</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5 text-center">
            <p className="text-2xl font-bold text-teal-600">{published.length}</p>
            <p className="text-xs text-slate-400 mt-0.5">Published</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5 text-center">
            <p className="text-2xl font-bold text-orange-500">{pending.length}</p>
            <p className="text-xs text-slate-400 mt-0.5">Awaiting approval</p>
          </CardContent>
        </Card>
      </div>

      {/* How to collect reviews */}
      <Card className="bg-teal-50 border-teal-200">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <Share2 className="h-4 w-4 text-teal-600" /> Collect Reviews from Patients
          </CardTitle>
          <CardDescription>
            Share your patient portal link. After visiting, ask patients to submit a review.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-2">
            <code className="flex-1 text-xs text-teal-900 bg-white rounded-lg px-3 py-2 border border-teal-200 truncate">
              {reviewLink}
            </code>
            <Button size="sm" variant="outline" className="border-teal-300 shrink-0" onClick={copyLink}>
              {copied ? <CheckCircle2 className="h-4 w-4 text-green-600" /> : <Copy className="h-4 w-4" />}
              {copied ? 'Copied!' : 'Copy'}
            </Button>
            <Button size="sm" className="bg-green-600 hover:bg-green-700 shrink-0"
              onClick={() => window.open(`https://wa.me/?text=Please share your feedback about your visit: ${encodeURIComponent(reviewLink)}`, '_blank')}>
              <Share2 className="h-4 w-4" /> WhatsApp
            </Button>
          </div>
          <p className="text-xs text-teal-700 mt-2">
            Published reviews automatically appear on your public clinic page.
          </p>
        </CardContent>
      </Card>

      {/* Pending approval */}
      {pending.length > 0 && (
        <div>
          <h2 className="text-sm font-semibold text-slate-500 uppercase tracking-wider mb-3">
            Awaiting Approval ({pending.length})
          </h2>
          <div className="space-y-2">
            {pending.map(r => (
              <Card key={r.id} className="border-orange-200">
                <CardContent className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <p className="font-medium text-slate-900">{r.patient_name}</p>
                        <StarRating rating={r.rating} />
                        <span className="text-xs text-slate-400">{formatDate(r.created_at)}</span>
                      </div>
                      {r.review_text && <p className="text-sm text-slate-600">{r.review_text}</p>}
                    </div>
                    <div className="flex gap-2 shrink-0">
                      <Button size="sm" onClick={() => togglePublish(r.id, false)}>
                        <CheckCircle2 className="h-4 w-4" /> Publish
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* Published reviews */}
      <div>
        <h2 className="text-sm font-semibold text-slate-500 uppercase tracking-wider mb-3">
          Published Reviews ({published.length})
        </h2>
        {isLoading ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-20 w-full rounded-xl" />)}
          </div>
        ) : published.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center py-12 text-slate-400">
              <MessageSquare className="h-12 w-12 mb-3 opacity-30" />
              <p className="font-medium">No published reviews yet</p>
              <p className="text-sm mt-1">Share the link above and approve patient reviews to show them here</p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {published.map(r => (
              <Card key={r.id}>
                <CardContent className="p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-2">
                        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-teal-100 font-semibold text-teal-700 text-sm shrink-0">
                          {r.patient_name.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <p className="font-medium text-slate-900 text-sm">{r.patient_name}</p>
                          <div className="flex items-center gap-1.5">
                            <StarRating rating={r.rating} />
                            <span className="text-xs text-slate-400">{formatDate(r.created_at)}</span>
                          </div>
                        </div>
                      </div>
                      {r.review_text && (
                        <p className="text-sm text-slate-600 mt-1 pl-11">"{r.review_text}"</p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Badge variant="success" className="text-[10px]">Published</Badge>
                      <Button size="sm" variant="ghost" className="text-xs text-slate-400"
                        onClick={() => togglePublish(r.id, true)}>
                        Unpublish
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
