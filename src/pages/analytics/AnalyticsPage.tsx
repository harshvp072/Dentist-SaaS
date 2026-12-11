import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from 'recharts'
import {
  TrendingUp, Users, IndianRupee, CalendarDays,
  AlertCircle, CheckCircle2, XCircle,
} from 'lucide-react'
import {
  format, subMonths, startOfMonth, endOfMonth,
  eachMonthOfInterval, parseISO, subDays,
} from 'date-fns'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { formatINR } from '@/lib/utils'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'

const TEAL  = '#0d9488'
const BLUE  = '#3b82f6'
const GREEN = '#22c55e'
const RED   = '#ef4444'
const ORANGE= '#f97316'
const PIE_COLORS = [TEAL, BLUE, GREEN, ORANGE, RED, '#8b5cf6', '#ec4899']

type Range = '30d' | '90d' | '12m'

function StatCard({ label, value, icon: Icon, color, sub }: {
  label: string; value: string | number
  icon: React.ComponentType<{ className?: string }>; color: string; sub?: string
}) {
  return (
    <Card>
      <CardContent className="p-5">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs text-slate-500 mb-1">{label}</p>
            <p className="text-2xl font-bold text-slate-900">{value}</p>
            {sub && <p className="text-xs text-slate-400 mt-0.5">{sub}</p>}
          </div>
          <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${color}`}>
            <Icon className="h-5 w-5" />
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

export function AnalyticsPage() {
  const { clinic } = useAuth()
  const [range, setRange] = useState<Range>('30d')

  // Date range boundaries
  const now     = new Date()
  const rangeStart = range === '30d' ? subDays(now, 30)
    : range === '90d' ? subDays(now, 90)
    : subMonths(now, 12)

  // ── Revenue by month ────────────────────────────────────────────────────────
  const { data: revenueData, isLoading: revLoading } = useQuery({
    queryKey: ['analytics-revenue', clinic?.id, range],
    enabled: !!clinic?.id,
    queryFn: async () => {
      const { data } = await supabase.from('payments')
        .select('amount, payment_date').eq('clinic_id', clinic!.id)
        .gte('payment_date', format(rangeStart, 'yyyy-MM-dd'))
      const rows = (data ?? []) as Array<{ amount: number; payment_date: string }>

      if (range === '12m') {
        const months = eachMonthOfInterval({ start: subMonths(now, 11), end: now })
        return months.map(m => {
          const label = format(m, 'MMM yy')
          const start = format(startOfMonth(m), 'yyyy-MM-dd')
          const end   = format(endOfMonth(m),   'yyyy-MM-dd')
          const total = rows.filter(r => r.payment_date >= start && r.payment_date <= end)
            .reduce((s, r) => s + r.amount, 0)
          return { label, revenue: total }
        })
      }
      // 30d / 90d — group by week
      const weeks: Record<string, number> = {}
      rows.forEach(r => {
        const wk = format(parseISO(r.payment_date), "'W'ww MMM")
        weeks[wk] = (weeks[wk] ?? 0) + r.amount
      })
      return Object.entries(weeks).map(([label, revenue]) => ({ label, revenue }))
    },
  })

  // ── Appointment stats ───────────────────────────────────────────────────────
  const { data: apptStats, isLoading: apptLoading } = useQuery({
    queryKey: ['analytics-appts', clinic?.id, range],
    enabled: !!clinic?.id,
    queryFn: async () => {
      const { data } = await supabase.from('appointments')
        .select('status, appointment_date').eq('clinic_id', clinic!.id)
        .gte('appointment_date', format(rangeStart, 'yyyy-MM-dd'))
      const rows = (data ?? []) as Array<{ status: string; appointment_date: string }>
      const total      = rows.length
      const completed  = rows.filter(r => r.status === 'completed').length
      const cancelled  = rows.filter(r => r.status === 'cancelled').length
      const noShow     = rows.filter(r => r.status === 'no_show').length
      const completion = total > 0 ? Math.round(completed / total * 100) : 0
      const noShowRate = total > 0 ? Math.round(noShow / total * 100) : 0

      // Daily appointments for chart
      const byDay: Record<string, number> = {}
      rows.forEach(r => {
        const d = format(parseISO(r.appointment_date), 'dd MMM')
        byDay[d] = (byDay[d] ?? 0) + 1
      })
      const chartData = Object.entries(byDay).slice(-14).map(([label, count]) => ({ label, count }))

      return { total, completed, cancelled, noShow, completion, noShowRate, chartData }
    },
  })

  // ── Patient growth ──────────────────────────────────────────────────────────
  const { data: patientData } = useQuery({
    queryKey: ['analytics-patients', clinic?.id, range],
    enabled: !!clinic?.id,
    queryFn: async () => {
      const { data } = await supabase.from('patients')
        .select('created_at').eq('clinic_id', clinic!.id)
        .gte('created_at', rangeStart.toISOString())
      const rows = (data ?? []) as Array<{ created_at: string }>

      const months = eachMonthOfInterval({ start: subMonths(now, 5), end: now })
      return months.map(m => {
        const label = format(m, 'MMM')
        const start = startOfMonth(m).toISOString()
        const end   = endOfMonth(m).toISOString()
        const count = rows.filter(r => r.created_at >= start && r.created_at <= end).length
        return { label, patients: count }
      })
    },
  })

  // ── Treatment breakdown ─────────────────────────────────────────────────────
  const { data: treatmentBreakdown } = useQuery({
    queryKey: ['analytics-treatments', clinic?.id],
    enabled: !!clinic?.id,
    queryFn: async () => {
      const { data } = await supabase.from('treatments')
        .select('treatment_name, actual_cost').eq('clinic_id', clinic!.id)
        .eq('status', 'completed')
      const rows = (data ?? []) as Array<{ treatment_name: string; actual_cost: number | null }>
      const byType: Record<string, number> = {}
      rows.forEach(r => { byType[r.treatment_name] = (byType[r.treatment_name] ?? 0) + 1 })
      return Object.entries(byType)
        .sort((a, b) => b[1] - a[1]).slice(0, 7)
        .map(([name, value]) => ({ name, value }))
    },
  })

  // ── KPIs ────────────────────────────────────────────────────────────────────
  const { data: kpis } = useQuery({
    queryKey: ['analytics-kpis', clinic?.id, range],
    enabled: !!clinic?.id,
    queryFn: async () => {
      const start = format(rangeStart, 'yyyy-MM-dd')
      const [{ data: payments }, { count: newPatients }, { data: outstanding }] = await Promise.all([
        supabase.from('payments').select('amount').eq('clinic_id', clinic!.id).gte('payment_date', start),
        supabase.from('patients').select('*', { count: 'exact', head: true }).eq('clinic_id', clinic!.id).gte('created_at', rangeStart.toISOString()),
        supabase.from('invoices').select('balance_amount').eq('clinic_id', clinic!.id).in('status', ['sent','partial','overdue']),
      ])
      const revenue = (payments ?? []).reduce((s: number, r: any) => s + r.amount, 0)
      const due     = (outstanding ?? []).reduce((s: number, r: any) => s + r.balance_amount, 0)
      return { revenue, newPatients: newPatients ?? 0, due }
    },
  })

  const ranges: { value: Range; label: string }[] = [
    { value: '30d', label: 'Last 30 days' },
    { value: '90d', label: 'Last 90 days' },
    { value: '12m', label: 'Last 12 months' },
  ]

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Analytics</h1>
          <p className="text-sm text-slate-500 mt-0.5">Clinic performance overview</p>
        </div>
        <div className="flex gap-1 p-0.5 rounded-lg border bg-white">
          {ranges.map(r => (
            <button key={r.value} onClick={() => setRange(r.value)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                range === r.value ? 'bg-teal-600 text-white' : 'text-slate-500 hover:text-slate-800'
              }`}>
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <StatCard label="Revenue" value={formatINR(kpis?.revenue ?? 0)}
          icon={IndianRupee} color="bg-teal-50 text-teal-600" sub="in selected period" />
        <StatCard label="New Patients" value={kpis?.newPatients ?? 0}
          icon={Users} color="bg-blue-50 text-blue-600" sub="registered" />
        <StatCard label="Appointments" value={apptStats?.total ?? 0}
          icon={CalendarDays} color="bg-purple-50 text-purple-600"
          sub={`${apptStats?.completion ?? 0}% completion`} />
        <StatCard label="Outstanding" value={formatINR(kpis?.due ?? 0)}
          icon={AlertCircle} color="bg-orange-50 text-orange-600" sub="unpaid invoices" />
      </div>

      {/* Revenue chart */}
      <Card>
        <CardHeader><CardTitle>Revenue Trend</CardTitle></CardHeader>
        <CardContent className="h-56">
          {revLoading ? <Skeleton className="h-full w-full" /> : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={revenueData ?? []}>
                <defs>
                  <linearGradient id="rev" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor={TEAL} stopOpacity={0.15} />
                    <stop offset="95%" stopColor={TEAL} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={v => `₹${(v/1000).toFixed(0)}k`} />
                <Tooltip formatter={(v: number) => [formatINR(v), 'Revenue']} />
                <Area type="monotone" dataKey="revenue" stroke={TEAL} fill="url(#rev)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      {/* Row: Appointments + Patients */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Daily Appointments</CardTitle></CardHeader>
          <CardContent className="h-48">
            {apptLoading ? <Skeleton className="h-full w-full" /> : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={apptStats?.chartData ?? []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="label" tick={{ fontSize: 10 }} interval="preserveStartEnd" />
                  <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="count" fill={BLUE} radius={[3,3,0,0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Patient Growth</CardTitle></CardHeader>
          <CardContent className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={patientData ?? []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="patients" fill={GREEN} radius={[3,3,0,0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Row: Appointment status + Treatment breakdown */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Appointment Status</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {[
              { label: 'Completed',  value: apptStats?.completed ?? 0, icon: CheckCircle2, color: 'text-green-600', bg: 'bg-green-50' },
              { label: 'Cancelled',  value: apptStats?.cancelled ?? 0, icon: XCircle,      color: 'text-red-500',   bg: 'bg-red-50' },
              { label: 'No-Shows',   value: apptStats?.noShow ?? 0,    icon: AlertCircle,  color: 'text-orange-500', bg: 'bg-orange-50' },
            ].map(item => (
              <div key={item.label} className="flex items-center justify-between p-3 rounded-lg bg-slate-50">
                <div className="flex items-center gap-2">
                  <div className={`flex h-8 w-8 items-center justify-center rounded-full ${item.bg}`}>
                    <item.icon className={`h-4 w-4 ${item.color}`} />
                  </div>
                  <span className="text-sm font-medium text-slate-700">{item.label}</span>
                </div>
                <span className={`text-lg font-bold ${item.color}`}>{item.value}</span>
              </div>
            ))}
            <div className="pt-2 grid grid-cols-2 gap-3 text-center">
              <div className="rounded-lg bg-teal-50 p-3">
                <p className="text-xs text-slate-500">Completion Rate</p>
                <p className="text-xl font-bold text-teal-700">{apptStats?.completion ?? 0}%</p>
              </div>
              <div className="rounded-lg bg-orange-50 p-3">
                <p className="text-xs text-slate-500">No-Show Rate</p>
                <p className="text-xl font-bold text-orange-600">{apptStats?.noShowRate ?? 0}%</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Top Treatments</CardTitle></CardHeader>
          <CardContent>
            {!treatmentBreakdown || treatmentBreakdown.length === 0 ? (
              <div className="flex flex-col items-center py-8 text-slate-400">
                <TrendingUp className="h-10 w-10 mb-2 opacity-30" />
                <p className="text-sm">No completed treatments yet</p>
              </div>
            ) : (
              <div className="h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={treatmentBreakdown} cx="50%" cy="50%"
                      innerRadius={40} outerRadius={80}
                      dataKey="value" nameKey="name" paddingAngle={2}>
                      {treatmentBreakdown.map((_, i) => (
                        <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(v: number, name: string) => [v, name]} />
                    <Legend iconSize={8} iconType="circle" wrapperStyle={{ fontSize: 11 }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
