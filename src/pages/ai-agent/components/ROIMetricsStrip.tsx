import { useQuery } from '@tanstack/react-query'
import { MessageSquare, CalendarCheck, AlertTriangle, Gauge } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { Card, CardContent } from '@/components/ui/card'

interface QuotaInfo {
  messages_used_this_month: number
  monthly_message_limit: number
}

export function ROIMetricsStrip({ clinicId }: { clinicId: string }) {
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString()

  const { data: stats, isLoading } = useQuery({
    queryKey: ['ai-roi', clinicId],
    enabled: !!clinicId,
    queryFn: async () => {
      const [conversations, bookings, escalations, settings] = await Promise.all([
        supabase.from('ai_conversations')
          .select('*', { count: 'exact', head: true })
          .eq('clinic_id', clinicId)
          .gte('created_at', monthStart),
        supabase.from('ai_messages')
          .select('*', { count: 'exact', head: true })
          .eq('clinic_id', clinicId)
          .eq('role', 'tool')
          .eq('tool_name', 'book_appointment')
          .gte('created_at', monthStart),
        supabase.from('ai_conversations')
          .select('*', { count: 'exact', head: true })
          .eq('clinic_id', clinicId)
          .eq('status', 'escalated')
          .gte('created_at', monthStart),
        supabase.from('clinic_ai_settings')
          .select('messages_used_this_month, monthly_message_limit')
          .eq('clinic_id', clinicId)
          .maybeSingle(),
      ])

      const quota = (settings.data ?? null) as QuotaInfo | null
      const used = quota?.messages_used_this_month ?? 0
      const limit = quota?.monthly_message_limit ?? 500

      return {
        conversations: conversations.count ?? 0,
        bookings: bookings.count ?? 0,
        escalations: escalations.count ?? 0,
        quotaUsed: used,
        quotaLimit: limit,
        quotaPct: Math.min(100, limit > 0 ? (used / limit) * 100 : 100),
      }
    },
  })

  const cards = [
    {
      label: 'AI Conversations',
      value: stats ? String(stats.conversations) : '—',
      icon: MessageSquare,
    },
    {
      label: 'Appointments Booked by AI',
      value: stats ? String(stats.bookings) : '—',
      icon: CalendarCheck,
    },
    {
      label: 'Escalations',
      value: stats ? String(stats.escalations) : '—',
      icon: AlertTriangle,
    },
  ]

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      {isLoading
        ? Array.from({ length: 4 }).map((_, i) => (
            <Card key={i}>
              <CardContent className="p-4">
                <div className="h-4 w-2/3 rounded bg-slate-100 animate-pulse" />
                <div className="h-7 w-1/3 rounded bg-slate-100 animate-pulse mt-2" />
              </CardContent>
            </Card>
          ))
        : cards.map(({ label, value, icon: Icon }) => (
            <Card key={label}>
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs text-slate-400">{label}</p>
                  <Icon className="h-4 w-4 text-teal-600" />
                </div>
                <p className="text-2xl font-bold text-slate-800 mt-1">{value}</p>
              </CardContent>
            </Card>
          ))}
      {!isLoading && stats && (
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs text-slate-400">AI Message Quota</p>
              <Gauge className="h-4 w-4 text-teal-600" />
            </div>
            <p className="text-2xl font-bold text-slate-800 mt-1">
              {Math.round(stats.quotaPct)}%
            </p>
            <div className="mt-2 h-2 rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-teal-600 transition-all"
                style={{ width: `${stats.quotaPct}%` }}
              />
            </div>
            <p className="text-[11px] text-slate-400 mt-1">
              {stats.quotaUsed} / {stats.quotaLimit} messages
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
