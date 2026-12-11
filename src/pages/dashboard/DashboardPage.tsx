import React from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Users, CalendarDays, TrendingUp, IndianRupee, Clock, AlertCircle,
  CheckCircle2, XCircle, Plus, UserPlus, FileText, Receipt,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { formatINR, formatDate } from '@/lib/utils'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  BarChart, Bar,
} from 'recharts'
import { startOfMonth, startOfDay, format, subDays } from 'date-fns'

interface StatCardProps {
  label: string
  value: string | number
  icon: React.ComponentType<{ className?: string }>
  iconColor?: string
  iconBg?: string
  loading?: boolean
  trend?: string
}

function StatCard({ label, value, icon: Icon, iconColor = 'text-teal-600', iconBg = 'bg-teal-50', loading, trend }: StatCardProps) {
  return (
    <Card>
      <CardContent className="p-5">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-sm text-slate-500 mb-1">{label}</p>
            {loading ? (
              <Skeleton className="h-7 w-20 mt-1" />
            ) : (
              <p className="text-2xl font-bold text-slate-900">{value}</p>
            )}
            {trend && <p className="text-xs text-teal-600 mt-1">{trend}</p>}
          </div>
          <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${iconBg}`}>
            <Icon className={`h-5 w-5 ${iconColor}`} />
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

const statusColors: Record<string, string> = {
  scheduled: 'info',
  confirmed: 'success',
  arrived: 'warning',
  completed: 'success',
  cancelled: 'destructive',
  no_show: 'secondary',
}

export function DashboardPage() {
  const { clinic } = useAuth()
  const clinicId = clinic?.id

  const today = startOfDay(new Date()).toISOString()
  const monthStart = startOfMonth(new Date()).toISOString()

  const { data: stats, isLoading } = useQuery({
    queryKey: ['dashboard-stats', clinicId],
    enabled: !!clinicId,
    queryFn: async () => {
      const [
        { count: totalPatients },
        { count: todayAppointments },
        { count: monthPatients },
        { data: revenueData },
        { count: outstanding },
      ] = await Promise.all([
        supabase.from('patients').select('*', { count: 'exact', head: true }).eq('clinic_id', clinicId!).eq('is_active', true),
        supabase.from('appointments').select('*', { count: 'exact', head: true }).eq('clinic_id', clinicId!).gte('appointment_date', today.split('T')[0]),
        supabase.from('patients').select('*', { count: 'exact', head: true }).eq('clinic_id', clinicId!).gte('created_at', monthStart),
        supabase.from('payments').select('amount').eq('clinic_id', clinicId!).gte('payment_date', monthStart),
        supabase.from('invoices').select('*', { count: 'exact', head: true }).eq('clinic_id', clinicId!).in('status', ['sent', 'partial', 'overdue']),
      ])

      const monthRevenue = revenueData?.reduce((s, p) => s + p.amount, 0) ?? 0

      return {
        totalPatients: totalPatients ?? 0,
        todayAppointments: todayAppointments ?? 0,
        monthPatients: monthPatients ?? 0,
        monthRevenue,
        outstanding: outstanding ?? 0,
      }
    },
  })

  const { data: todayAppts } = useQuery({
    queryKey: ['today-appointments', clinicId],
    enabled: !!clinicId,
    queryFn: async () => {
      const { data } = await supabase
        .from('appointments')
        .select(`*, patients(full_name, phone)`)
        .eq('clinic_id', clinicId!)
        .eq('appointment_date', format(new Date(), 'yyyy-MM-dd'))
        .order('start_time')
        .limit(10)
      return data ?? []
    },
  })

  // Sparkline data — last 7 days placeholder until real data
  const sparklineData = Array.from({ length: 7 }, (_, i) => ({
    day: format(subDays(new Date(), 6 - i), 'EEE'),
    revenue: Math.round(Math.random() * 8000 + 2000),
    patients: Math.round(Math.random() * 8 + 2),
  }))

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Dashboard</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {clinic?.name} · {format(new Date(), 'EEEE, d MMMM yyyy')}
          </p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" asChild>
            <Link to="/patients/new"><UserPlus className="h-4 w-4" />Add Patient</Link>
          </Button>
          <Button size="sm" asChild>
            <Link to="/appointments/new"><CalendarDays className="h-4 w-4" />Book Appointment</Link>
          </Button>
        </div>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
        <StatCard label="Total Patients" value={stats?.totalPatients ?? 0} icon={Users} loading={isLoading} />
        <StatCard label="Today's Appointments" value={stats?.todayAppointments ?? 0} icon={CalendarDays} iconColor="text-blue-600" iconBg="bg-blue-50" loading={isLoading} />
        <StatCard label="New This Month" value={stats?.monthPatients ?? 0} icon={TrendingUp} iconColor="text-green-600" iconBg="bg-green-50" loading={isLoading} />
        <StatCard label="Monthly Revenue" value={formatINR(stats?.monthRevenue ?? 0)} icon={IndianRupee} iconColor="text-purple-600" iconBg="bg-purple-50" loading={isLoading} />
        <StatCard label="Outstanding" value={stats?.outstanding ?? 0} icon={AlertCircle} iconColor="text-orange-600" iconBg="bg-orange-50" loading={isLoading} />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Revenue (Last 7 Days)</CardTitle></CardHeader>
          <CardContent className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={sparklineData}>
                <defs>
                  <linearGradient id="rev" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0d9488" stopOpacity={0.15} />
                    <stop offset="95%" stopColor="#0d9488" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `₹${(v / 1000).toFixed(0)}k`} />
                <Tooltip formatter={(v: number) => formatINR(v)} />
                <Area type="monotone" dataKey="revenue" stroke="#0d9488" fill="url(#rev)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Daily Patients (Last 7 Days)</CardTitle></CardHeader>
          <CardContent className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={sparklineData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="patients" fill="#0d9488" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Quick Actions + Today's Schedule */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Quick actions */}
        <Card>
          <CardHeader><CardTitle>Quick Actions</CardTitle></CardHeader>
          <CardContent className="grid grid-cols-2 gap-2">
            {[
              { label: 'Add Patient',      href: '/patients/new',      icon: UserPlus,      color: 'bg-teal-50 text-teal-700' },
              { label: 'Book Appointment', href: '/appointments/new',  icon: CalendarDays,  color: 'bg-blue-50 text-blue-700' },
              { label: 'Create Invoice',   href: '/invoices/new',      icon: Receipt,       color: 'bg-purple-50 text-purple-700' },
              { label: 'Prescription',     href: '/prescriptions/new', icon: FileText,      color: 'bg-orange-50 text-orange-700' },
            ].map(({ label, href, icon: Icon, color }) => (
              <Link
                key={href}
                to={href}
                className={`flex flex-col items-center gap-1.5 rounded-xl p-3 text-xs font-medium transition-transform hover:scale-105 ${color}`}
              >
                <Icon className="h-5 w-5" />
                {label}
              </Link>
            ))}
          </CardContent>
        </Card>

        {/* Today's appointments */}
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Today's Schedule</CardTitle>
            <Button variant="ghost" size="sm" asChild>
              <Link to="/appointments">View All</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {!todayAppts || todayAppts.length === 0 ? (
              <div className="flex flex-col items-center py-8 text-slate-400">
                <CalendarDays className="h-10 w-10 mb-2 opacity-30" />
                <p className="text-sm">No appointments today</p>
                <Button size="sm" className="mt-3" asChild>
                  <Link to="/appointments/new">Book Appointment</Link>
                </Button>
              </div>
            ) : (
              <div className="space-y-2">
                {todayAppts.map((appt: any) => (
                  <div key={appt.id} className="flex items-center justify-between rounded-lg border px-3 py-2.5 hover:bg-slate-50 transition-colors">
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 items-center justify-center rounded-full bg-teal-100 text-teal-700 text-xs font-semibold shrink-0">
                        {appt.start_time?.slice(0, 5)}
                      </div>
                      <div>
                        <p className="text-sm font-medium text-slate-800">{appt.patients?.full_name}</p>
                        <p className="text-xs text-slate-400">{appt.treatment_type ?? 'Consultation'}</p>
                      </div>
                    </div>
                    <Badge variant={(statusColors[appt.status] as any) ?? 'secondary'} className="capitalize">
                      {appt.status.replace('_', ' ')}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
