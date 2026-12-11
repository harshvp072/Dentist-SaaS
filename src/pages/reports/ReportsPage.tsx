import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ClipboardList, Download, IndianRupee, Users, CalendarDays, TrendingDown } from 'lucide-react'
import { format, startOfMonth, endOfMonth, subMonths } from 'date-fns'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { formatINR, formatDate } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'

type ReportType = 'revenue' | 'patients' | 'appointments' | 'expenses'

const REPORT_CARDS = [
  { type: 'revenue'      as ReportType, label: 'Revenue Report',      desc: 'Collections, outstanding, payment methods', icon: IndianRupee, color: 'bg-teal-50 text-teal-600' },
  { type: 'patients'     as ReportType, label: 'Patient Report',       desc: 'New registrations, demographics',          icon: Users,       color: 'bg-blue-50 text-blue-600' },
  { type: 'appointments' as ReportType, label: 'Appointment Report',   desc: 'Bookings, cancellations, no-shows',         icon: CalendarDays, color: 'bg-purple-50 text-purple-600' },
  { type: 'expenses'     as ReportType, label: 'Expense Report',       desc: 'Spending by category',                     icon: TrendingDown, color: 'bg-orange-50 text-orange-600' },
]

export function ReportsPage() {
  const { clinic } = useAuth()
  const [selectedReport, setSelectedReport] = useState<ReportType | null>(null)
  const [dateFrom, setDateFrom] = useState(format(startOfMonth(new Date()), 'yyyy-MM-dd'))
  const [dateTo,   setDateTo]   = useState(format(endOfMonth(new Date()),   'yyyy-MM-dd'))

  const { data: reportData } = useQuery({
    queryKey: ['report', clinic?.id, selectedReport, dateFrom, dateTo],
    enabled: !!clinic?.id && !!selectedReport,
    queryFn: async () => {
      if (!selectedReport) return null

      if (selectedReport === 'revenue') {
        const [{ data: payments }, { data: invoices }] = await Promise.all([
          supabase.from('payments').select('amount, payment_method, payment_date, patients(full_name)')
            .eq('clinic_id', clinic!.id).gte('payment_date', dateFrom).lte('payment_date', dateTo)
            .order('payment_date', { ascending: false }),
          supabase.from('invoices').select('total_amount, paid_amount, balance_amount, status, invoice_number, invoice_date, patients(full_name)')
            .eq('clinic_id', clinic!.id).gte('invoice_date', dateFrom).lte('invoice_date', dateTo),
        ])
        const rows = (payments ?? []) as any[]
        const invRows = (invoices ?? []) as any[]
        const totalCollected = rows.reduce((s: number, r: any) => s + r.amount, 0)
        const outstanding    = invRows.filter((r: any) => r.balance_amount > 0).reduce((s: number, r: any) => s + r.balance_amount, 0)
        const byMethod = rows.reduce((acc: any, r: any) => ({ ...acc, [r.payment_method]: (acc[r.payment_method] ?? 0) + r.amount }), {})
        return { type: 'revenue', totalCollected, outstanding, byMethod, rows, invRows }
      }

      if (selectedReport === 'patients') {
        const { data } = await supabase.from('patients').select('*')
          .eq('clinic_id', clinic!.id).gte('created_at', `${dateFrom}T00:00:00`)
          .lte('created_at', `${dateTo}T23:59:59`).order('created_at', { ascending: false })
        const rows = (data ?? []) as any[]
        const byGender = rows.reduce((acc: any, r: any) => ({ ...acc, [r.gender ?? 'unknown']: (acc[r.gender ?? 'unknown'] ?? 0) + 1 }), {})
        const byCity   = rows.reduce((acc: any, r: any) => ({ ...acc, [r.city ?? 'unknown']: (acc[r.city ?? 'unknown'] ?? 0) + 1 }), {})
        return { type: 'patients', total: rows.length, byGender, byCity, rows }
      }

      if (selectedReport === 'appointments') {
        const { data } = await supabase.from('appointments').select('*, patients(full_name)')
          .eq('clinic_id', clinic!.id).gte('appointment_date', dateFrom).lte('appointment_date', dateTo)
          .order('appointment_date', { ascending: false })
        const rows = (data ?? []) as any[]
        const byStatus = rows.reduce((acc: any, r: any) => ({ ...acc, [r.status]: (acc[r.status] ?? 0) + 1 }), {})
        return { type: 'appointments', total: rows.length, byStatus, rows }
      }

      if (selectedReport === 'expenses') {
        const { data } = await supabase.from('expenses').select('*')
          .eq('clinic_id', clinic!.id).gte('expense_date', dateFrom).lte('expense_date', dateTo)
          .order('expense_date', { ascending: false })
        const rows = (data ?? []) as any[]
        const total = rows.reduce((s: number, r: any) => s + r.amount, 0)
        const byCategory = rows.reduce((acc: any, r: any) => ({ ...acc, [r.category]: (acc[r.category] ?? 0) + r.amount }), {})
        return { type: 'expenses', total, byCategory, rows }
      }

      return null
    },
  })

  function downloadCSV() {
    if (!reportData) return
    let csv = ''
    if (reportData.type === 'revenue') {
      csv = 'Date,Patient,Amount,Method\n' +
        reportData.rows.map((r: any) => `${r.payment_date},${r.patients?.full_name ?? ''},${r.amount},${r.payment_method}`).join('\n')
    } else if (reportData.type === 'patients') {
      csv = 'Name,Phone,Gender,City,Registered\n' +
        reportData.rows.map((r: any) => `${r.full_name},${r.phone},${r.gender ?? ''},${r.city ?? ''},${r.created_at?.slice(0,10)}`).join('\n')
    } else if (reportData.type === 'appointments') {
      csv = 'Date,Patient,Status,Treatment\n' +
        reportData.rows.map((r: any) => `${r.appointment_date},${r.patients?.full_name ?? ''},${r.status},${r.treatment_type ?? ''}`).join('\n')
    } else if (reportData.type === 'expenses') {
      csv = 'Date,Category,Description,Amount,Method\n' +
        reportData.rows.map((r: any) => `${r.expense_date},${r.category},${r.description ?? ''},${r.amount},${r.payment_method}`).join('\n')
    }
    const blob = new Blob([csv], { type: 'text/csv' })
    const url  = URL.createObjectURL(blob)
    const a    = document.createElement('a')
    a.href = url; a.download = `dentflow-${reportData.type}-${dateFrom}-to-${dateTo}.csv`
    a.click(); URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Reports</h1>
        <p className="text-sm text-slate-500 mt-0.5">Generate and export clinic reports</p>
      </div>

      {/* Report type cards */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {REPORT_CARDS.map(rc => {
          const Icon = rc.icon
          return (
            <Card key={rc.type}
              className={`cursor-pointer transition-all hover:shadow-md ${selectedReport === rc.type ? 'ring-2 ring-teal-500' : ''}`}
              onClick={() => setSelectedReport(rc.type)}>
              <CardContent className="p-4">
                <div className={`flex h-9 w-9 items-center justify-center rounded-xl mb-3 ${rc.color}`}>
                  <Icon className="h-4 w-4" />
                </div>
                <p className="text-sm font-semibold text-slate-800">{rc.label}</p>
                <p className="text-xs text-slate-400 mt-0.5">{rc.desc}</p>
              </CardContent>
            </Card>
          )
        })}
      </div>

      {/* Date range + generate */}
      <Card>
        <CardContent className="p-5">
          <div className="flex items-end gap-4 flex-wrap">
            <div className="space-y-1.5">
              <Label>From</Label>
              <Input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>To</Label>
              <Input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} />
            </div>
            <div className="flex gap-2 pb-0.5">
              {[
                { label: 'This Month', fn: () => { setDateFrom(format(startOfMonth(new Date()),'yyyy-MM-dd')); setDateTo(format(endOfMonth(new Date()),'yyyy-MM-dd')) }},
                { label: 'Last Month', fn: () => { const lm = subMonths(new Date(),1); setDateFrom(format(startOfMonth(lm),'yyyy-MM-dd')); setDateTo(format(endOfMonth(lm),'yyyy-MM-dd')) }},
              ].map(p => (
                <Button key={p.label} size="sm" variant="outline" onClick={p.fn}>{p.label}</Button>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Report output */}
      {!selectedReport && (
        <div className="flex flex-col items-center py-16 text-slate-400">
          <ClipboardList className="h-14 w-14 mb-3 opacity-30" />
          <p className="font-medium">Select a report type above</p>
        </div>
      )}

      {selectedReport && reportData && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>{REPORT_CARDS.find(r => r.type === selectedReport)?.label}</CardTitle>
              <CardDescription>{formatDate(dateFrom)} – {formatDate(dateTo)}</CardDescription>
            </div>
            <Button size="sm" variant="outline" onClick={downloadCSV}>
              <Download className="h-4 w-4" /> Export CSV
            </Button>
          </CardHeader>
          <CardContent>
            {/* Revenue */}
            {reportData.type === 'revenue' && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="rounded-xl bg-teal-50 p-4">
                    <p className="text-xs text-slate-500">Total Collected</p>
                    <p className="text-2xl font-bold text-teal-700">{formatINR(reportData.totalCollected)}</p>
                  </div>
                  <div className="rounded-xl bg-orange-50 p-4">
                    <p className="text-xs text-slate-500">Outstanding</p>
                    <p className="text-2xl font-bold text-orange-600">{formatINR(reportData.outstanding)}</p>
                  </div>
                </div>
                <div>
                  <p className="text-xs font-semibold text-slate-500 uppercase mb-2">By Payment Method</p>
                  <div className="space-y-1">
                    {Object.entries(reportData.byMethod).map(([method, amt]) => (
                      <div key={method} className="flex justify-between text-sm py-1 border-b">
                        <span className="capitalize text-slate-600">{String(method).replace('_', ' ')}</span>
                        <span className="font-medium">{formatINR(amt as number)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Patients */}
            {reportData.type === 'patients' && (
              <div className="space-y-4">
                <p className="text-3xl font-bold text-slate-900">{reportData.total} <span className="text-sm font-normal text-slate-400">new patients</span></p>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-xs font-semibold text-slate-500 uppercase mb-2">By Gender</p>
                    {Object.entries(reportData.byGender).map(([g, c]) => (
                      <div key={g} className="flex justify-between text-sm py-1 border-b capitalize">
                        <span className="text-slate-600">{g}</span><span className="font-medium">{c as number}</span>
                      </div>
                    ))}
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-slate-500 uppercase mb-2">By City</p>
                    {Object.entries(reportData.byCity).slice(0, 5).map(([city, c]) => (
                      <div key={city} className="flex justify-between text-sm py-1 border-b">
                        <span className="text-slate-600">{city}</span><span className="font-medium">{c as number}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Appointments */}
            {reportData.type === 'appointments' && (
              <div className="space-y-4">
                <p className="text-3xl font-bold text-slate-900">{reportData.total} <span className="text-sm font-normal text-slate-400">total appointments</span></p>
                <div>
                  <p className="text-xs font-semibold text-slate-500 uppercase mb-2">By Status</p>
                  <div className="space-y-1">
                    {Object.entries(reportData.byStatus).map(([s, c]) => (
                      <div key={s} className="flex justify-between text-sm py-1 border-b capitalize">
                        <span className="text-slate-600">{String(s).replace('_', ' ')}</span>
                        <span className="font-medium">{c as number}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Expenses */}
            {reportData.type === 'expenses' && (
              <div className="space-y-4">
                <p className="text-3xl font-bold text-slate-900">{formatINR(reportData.total)} <span className="text-sm font-normal text-slate-400">total spent</span></p>
                <div>
                  <p className="text-xs font-semibold text-slate-500 uppercase mb-2">By Category</p>
                  <div className="space-y-1">
                    {Object.entries(reportData.byCategory).sort((a,b) => (b[1] as number) - (a[1] as number)).map(([cat, amt]) => (
                      <div key={cat} className="flex justify-between text-sm py-1 border-b">
                        <span className="text-slate-600">{cat}</span>
                        <span className="font-medium">{formatINR(amt as number)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
