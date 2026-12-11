import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Receipt, IndianRupee } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { formatINR, formatDate } from '@/lib/utils'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'

const STATUS_CONFIG: Record<string, { label: string; variant: any }> = {
  draft:     { label: 'Draft',     variant: 'secondary' },
  sent:      { label: 'Sent',      variant: 'info' },
  paid:      { label: 'Paid ✓',   variant: 'success' },
  partial:   { label: 'Partial',   variant: 'warning' },
  overdue:   { label: 'Overdue',   variant: 'destructive' },
  cancelled: { label: 'Cancelled', variant: 'secondary' },
}

export function PatientInvoicesPage() {
  const { patientRecord } = useAuth()

  const { data: invoices, isLoading } = useQuery({
    queryKey: ['patient-portal-invoices', patientRecord?.id],
    enabled: !!patientRecord?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('invoices')
        .select('id, invoice_number, invoice_date, total_amount, paid_amount, balance_amount, status')
        .eq('patient_id', patientRecord!.id)
        .order('invoice_date', { ascending: false })
        .limit(30)
      if (error) throw error
      return (data ?? []) as Array<{
        id: string; invoice_number: string; invoice_date: string
        total_amount: number; paid_amount: number; balance_amount: number; status: string
      }>
    },
  })

  const totalDue  = (invoices ?? []).reduce((s, i) => s + i.balance_amount, 0)
  const totalPaid = (invoices ?? []).reduce((s, i) => s + i.paid_amount, 0)

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">My Bills</h1>
        <p className="text-sm text-slate-500 mt-0.5">View and track your treatment invoices</p>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-2 gap-4">
        <Card>
          <CardContent className="p-5 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-green-100">
              <IndianRupee className="h-5 w-5 text-green-600" />
            </div>
            <div>
              <p className="text-xs text-slate-400">Total Paid</p>
              <p className="text-lg font-bold text-green-700">{formatINR(totalPaid)}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-100">
              <IndianRupee className="h-5 w-5 text-orange-600" />
            </div>
            <div>
              <p className="text-xs text-slate-400">Amount Due</p>
              <p className="text-lg font-bold text-orange-700">{formatINR(totalDue)}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-6 space-y-3">{Array.from({length:3}).map((_,i) => <Skeleton key={i} className="h-14 w-full" />)}</div>
          ) : !invoices || invoices.length === 0 ? (
            <div className="flex flex-col items-center py-16 text-slate-400">
              <Receipt className="h-12 w-12 mb-3 opacity-30" />
              <p className="font-medium">No invoices yet</p>
              <p className="text-sm text-slate-400 mt-1">Your bills from the clinic will appear here</p>
            </div>
          ) : (
            <div className="divide-y">
              {invoices.map(inv => {
                const sc = STATUS_CONFIG[inv.status] ?? STATUS_CONFIG.sent
                return (
                  <Link key={inv.id} to={`/invoices/${inv.id}`}
                    className="flex items-center gap-4 px-5 py-4 hover:bg-slate-50 transition-colors">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 shrink-0">
                      <Receipt className="h-5 w-5 text-slate-500" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-slate-900">{inv.invoice_number}</p>
                      <p className="text-xs text-slate-400 mt-0.5">{formatDate(inv.invoice_date)}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold text-slate-900">{formatINR(inv.total_amount)}</p>
                      {inv.balance_amount > 0 && (
                        <p className="text-xs text-orange-600">Due: {formatINR(inv.balance_amount)}</p>
                      )}
                    </div>
                    <Badge variant={sc.variant}>{sc.label}</Badge>
                  </Link>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
