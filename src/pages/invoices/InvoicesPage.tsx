import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Plus, Search, Receipt, IndianRupee } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { formatINR, formatDate } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'

type InvoiceStatus = 'draft' | 'sent' | 'paid' | 'partial' | 'overdue' | 'cancelled'

const statusConfig: Record<InvoiceStatus, { label: string; variant: any }> = {
  draft:     { label: 'Draft',     variant: 'secondary' },
  sent:      { label: 'Sent',      variant: 'info' },
  paid:      { label: 'Paid',      variant: 'success' },
  partial:   { label: 'Partial',   variant: 'warning' },
  overdue:   { label: 'Overdue',   variant: 'destructive' },
  cancelled: { label: 'Cancelled', variant: 'secondary' },
}

const STATUS_FILTERS: Array<{ value: string; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'sent', label: 'Sent' },
  { value: 'partial', label: 'Partial' },
  { value: 'overdue', label: 'Overdue' },
  { value: 'paid', label: 'Paid' },
]

export function InvoicesPage() {
  const { clinic } = useAuth()
  const [search, setSearch]           = useState('')
  const [statusFilter, setStatusFilter] = useState('all')

  const { data: invoices, isLoading } = useQuery({
    queryKey: ['invoices', clinic?.id, statusFilter],
    enabled: !!clinic?.id,
    queryFn: async () => {
      let q = supabase
        .from('invoices')
        .select('*, patients(full_name, phone)')
        .eq('clinic_id', clinic!.id)
        .order('invoice_date', { ascending: false })
        .limit(50)
      if (statusFilter !== 'all') q = q.eq('status', statusFilter)
      const { data, error } = await q
      if (error) throw error
      return (data ?? []) as Array<{
        id: string; invoice_number: string; invoice_date: string;
        total_amount: number; paid_amount: number; balance_amount: number;
        status: InvoiceStatus;
        patients: { full_name: string; phone: string } | null
      }>
    },
  })

  const { data: summary } = useQuery({
    queryKey: ['invoice-summary', clinic?.id],
    enabled: !!clinic?.id,
    queryFn: async () => {
      const [{ data: outstanding }, { data: monthly }] = await Promise.all([
        supabase.from('invoices').select('balance_amount')
          .eq('clinic_id', clinic!.id).in('status', ['sent', 'partial', 'overdue']),
        supabase.from('invoices').select('total_amount')
          .eq('clinic_id', clinic!.id).eq('status', 'paid')
          .gte('invoice_date', new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10)),
      ])
      return {
        outstanding: (outstanding ?? []).reduce((s: number, r: any) => s + r.balance_amount, 0),
        monthPaid:   (monthly ?? []).reduce((s: number, r: any) => s + r.total_amount, 0),
      }
    },
  })

  const filtered = (invoices ?? []).filter(inv =>
    !search || inv.patients?.full_name.toLowerCase().includes(search.toLowerCase()) ||
    inv.invoice_number.toLowerCase().includes(search.toLowerCase())
  )

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Invoices</h1>
          <p className="text-sm text-slate-500 mt-0.5">{filtered.length} invoices</p>
        </div>
        <Button asChild>
          <Link to="/invoices/new"><Plus className="h-4 w-4" />New Invoice</Link>
        </Button>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 gap-4">
        <Card>
          <CardContent className="p-5 flex items-center gap-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50">
              <IndianRupee className="h-5 w-5 text-orange-500" />
            </div>
            <div>
              <p className="text-xs text-slate-500">Outstanding</p>
              <p className="text-xl font-bold text-slate-900">{formatINR(summary?.outstanding ?? 0)}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5 flex items-center gap-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-green-50">
              <IndianRupee className="h-5 w-5 text-green-500" />
            </div>
            <div>
              <p className="text-xs text-slate-500">Collected This Month</p>
              <p className="text-xl font-bold text-slate-900">{formatINR(summary?.monthPaid ?? 0)}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <div className="flex gap-3 flex-wrap">
        <div className="relative flex-1 max-w-xs">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input className="pl-9" placeholder="Search patient or invoice #…"
            value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        <div className="flex gap-1 p-0.5 rounded-lg border bg-white">
          {STATUS_FILTERS.map(f => (
            <button key={f.value} onClick={() => setStatusFilter(f.value)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                statusFilter === f.value ? 'bg-teal-600 text-white' : 'text-slate-500 hover:text-slate-800'
              }`}>
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Invoice list */}
      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-6 space-y-3">
              {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-14 w-full rounded-lg" />)}
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center py-16 text-slate-400">
              <Receipt className="h-12 w-12 mb-3 opacity-30" />
              <p className="font-medium">No invoices found</p>
              <Button className="mt-4" asChild>
                <Link to="/invoices/new">Create Invoice</Link>
              </Button>
            </div>
          ) : (
            <div className="divide-y">
              {filtered.map(inv => (
                <Link key={inv.id} to={`/invoices/${inv.id}`}
                  className="flex items-center gap-4 px-5 py-4 hover:bg-slate-50 transition-colors">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="font-medium text-slate-900">{inv.patients?.full_name ?? 'Unknown'}</p>
                      <span className="text-xs text-slate-400">{inv.invoice_number}</span>
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">{formatDate(inv.invoice_date)}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold text-slate-900">{formatINR(inv.total_amount)}</p>
                    {inv.balance_amount > 0 && (
                      <p className="text-xs text-red-500">Due {formatINR(inv.balance_amount)}</p>
                    )}
                  </div>
                  <Badge variant={statusConfig[inv.status]?.variant ?? 'secondary'}>
                    {statusConfig[inv.status]?.label ?? inv.status}
                  </Badge>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
