import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { CreditCard, Plus, Search, Loader2, X } from 'lucide-react'
import { format, startOfMonth } from 'date-fns'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { formatINR, formatDate } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
// Badge removed — using className-based styling instead
import { Skeleton } from '@/components/ui/skeleton'

const schema = z.object({
  invoice_id:      z.string().min(1, 'Select an invoice'),
  amount:          z.coerce.number().min(1, 'Amount required'),
  payment_method:  z.enum(['cash', 'upi', 'card', 'bank_transfer', 'other']),
  payment_date:    z.string().min(1),
  reference_number: z.string().optional(),
  notes:           z.string().optional(),
})
type FormData = z.infer<typeof schema>

const METHOD_COLORS: Record<string, string> = {
  cash:          'bg-green-100 text-green-700',
  upi:           'bg-purple-100 text-purple-700',
  card:          'bg-blue-100 text-blue-700',
  bank_transfer: 'bg-orange-100 text-orange-700',
  other:         'bg-slate-100 text-slate-700',
}

export function PaymentsPage() {
  const { clinic } = useAuth()
  const qc = useQueryClient()
  const [showForm, setShowForm] = useState(false)
  const [saving, setSaving]     = useState(false)
  const [formError, setFormError] = useState('')
  const [search, setSearch]     = useState('')

  const { data: payments, isLoading } = useQuery({
    queryKey: ['payments', clinic?.id],
    enabled: !!clinic?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('payments')
        .select('*, patients(full_name), invoices(invoice_number)')
        .eq('clinic_id', clinic!.id)
        .order('payment_date', { ascending: false })
        .limit(50)
      if (error) throw error
      return (data ?? []) as Array<{
        id: string; amount: number; payment_method: string; payment_date: string
        reference_number: string | null; notes: string | null
        patients: { full_name: string } | null
        invoices: { invoice_number: string } | null
      }>
    },
  })

  const { data: openInvoices } = useQuery({
    queryKey: ['open-invoices', clinic?.id],
    enabled: !!clinic?.id && showForm,
    queryFn: async () => {
      const { data } = await supabase
        .from('invoices')
        .select('id, invoice_number, balance_amount, patients(full_name)')
        .eq('clinic_id', clinic!.id)
        .in('status', ['sent', 'partial', 'overdue'])
        .order('invoice_date', { ascending: false })
        .limit(30)
      return (data ?? []) as Array<{
        id: string; invoice_number: string; balance_amount: number
        patients: { full_name: string } | null
      }>
    },
  })

  const { data: summary } = useQuery({
    queryKey: ['payment-summary', clinic?.id],
    enabled: !!clinic?.id,
    queryFn: async () => {
      const monthStart = startOfMonth(new Date()).toISOString().slice(0, 10)
      const { data } = await supabase.from('payments').select('amount, payment_date, payment_method')
        .eq('clinic_id', clinic!.id)
      const rows = (data ?? []) as Array<{ amount: number; payment_date: string; payment_method: string }>
      const thisMonth = rows.filter(r => r.payment_date >= monthStart)
      return {
        total: rows.reduce((s, r) => s + r.amount, 0),
        thisMonth: thisMonth.reduce((s, r) => s + r.amount, 0),
        count: rows.length,
      }
    },
  })

  const { register, handleSubmit, reset, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { payment_method: 'cash', payment_date: format(new Date(), 'yyyy-MM-dd') },
  })

  async function onSubmit(data: FormData) {
    if (!clinic?.id) return
    setSaving(true); setFormError('')
    try {
      // Get the invoice to find patient_id
      const { data: inv } = await supabase.from('invoices')
        .select('patient_id, paid_amount, total_amount, balance_amount')
        .eq('id', data.invoice_id).single()
      if (!inv) throw new Error('Invoice not found')

      const invData = inv as { patient_id: string; paid_amount: number; total_amount: number; balance_amount: number }

      // Insert payment
      const { error: payErr } = await (supabase.from('payments') as any).insert({
        clinic_id:        clinic.id,
        invoice_id:       data.invoice_id,
        patient_id:       invData.patient_id,
        amount:           data.amount,
        payment_method:   data.payment_method,
        payment_date:     data.payment_date,
        reference_number: data.reference_number || null,
        notes:            data.notes || null,
      })
      if (payErr) throw payErr

      // Update invoice paid_amount and status
      const newPaid    = invData.paid_amount + data.amount
      const newBalance = invData.total_amount - newPaid
      const newStatus  = newBalance <= 0 ? 'paid' : 'partial'
      await (supabase.from('invoices') as any).update({
        paid_amount: newPaid, balance_amount: Math.max(0, newBalance), status: newStatus,
      }).eq('id', data.invoice_id)

      reset()
      setShowForm(false)
      qc.invalidateQueries({ queryKey: ['payments'] })
      qc.invalidateQueries({ queryKey: ['invoices'] })
      qc.invalidateQueries({ queryKey: ['payment-summary'] })
    } catch (e: unknown) {
      setFormError(e instanceof Error ? e.message : 'Failed to record payment')
    } finally {
      setSaving(false)
    }
  }

  const filtered = (payments ?? []).filter(p =>
    !search || p.patients?.full_name.toLowerCase().includes(search.toLowerCase()) ||
    p.invoices?.invoice_number.toLowerCase().includes(search.toLowerCase())
  )

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Payments</h1>
          <p className="text-sm text-slate-500 mt-0.5">{filtered.length} records</p>
        </div>
        <Button onClick={() => setShowForm(v => !v)}>
          <Plus className="h-4 w-4" /> Record Payment
        </Button>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-3 gap-4">
        {[
          { label: 'Total Collected', value: formatINR(summary?.total ?? 0) },
          { label: 'This Month', value: formatINR(summary?.thisMonth ?? 0) },
          { label: 'Transactions', value: summary?.count ?? 0 },
        ].map(s => (
          <Card key={s.label}>
            <CardContent className="p-4">
              <p className="text-xs text-slate-400">{s.label}</p>
              <p className="text-lg font-bold text-slate-800 mt-0.5">{s.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Record payment form */}
      {showForm && (
        <Card className="border-teal-200">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm">Record Payment</CardTitle>
              <button onClick={() => { setShowForm(false); reset() }}
                className="text-slate-400 hover:text-slate-600"><X className="h-4 w-4" /></button>
            </div>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div className="space-y-1.5">
                <Label>Invoice <span className="text-red-500">*</span></Label>
                <select {...register('invoice_id')}
                  className="flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <option value="">Select open invoice</option>
                  {(openInvoices ?? []).map(inv => (
                    <option key={inv.id} value={inv.id}>
                      {inv.invoice_number} — {inv.patients?.full_name ?? 'Unknown'} (Due: {formatINR(inv.balance_amount)})
                    </option>
                  ))}
                </select>
                {errors.invoice_id && <p className="text-xs text-red-500">{errors.invoice_id.message}</p>}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Amount (₹) <span className="text-red-500">*</span></Label>
                  <Input type="number" min={1} placeholder="0" {...register('amount')} />
                  {errors.amount && <p className="text-xs text-red-500">{errors.amount.message}</p>}
                </div>
                <div className="space-y-1.5">
                  <Label>Payment Method</Label>
                  <select {...register('payment_method')}
                    className="flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    <option value="cash">Cash</option>
                    <option value="upi">UPI</option>
                    <option value="card">Card</option>
                    <option value="bank_transfer">Bank Transfer</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label>Date</Label>
                  <Input type="date" {...register('payment_date')} />
                </div>
                <div className="space-y-1.5">
                  <Label>Reference No.</Label>
                  <Input placeholder="UPI ref / cheque no." {...register('reference_number')} />
                </div>
              </div>

              {formError && <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded p-2">{formError}</p>}
              <div className="flex justify-end gap-3">
                <Button type="button" variant="outline" onClick={() => { setShowForm(false); reset() }}>Cancel</Button>
                <Button type="submit" disabled={saving}>
                  {saving ? <><Loader2 className="h-4 w-4 animate-spin" /> Recording…</> : 'Record Payment'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Search + list */}
      <div className="relative max-w-xs">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <Input className="pl-9" placeholder="Search patient or invoice…"
          value={search} onChange={e => setSearch(e.target.value)} />
      </div>

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-6 space-y-3">
              {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center py-16 text-slate-400">
              <CreditCard className="h-12 w-12 mb-3 opacity-30" />
              <p className="font-medium">No payments recorded</p>
            </div>
          ) : (
            <div className="divide-y">
              {filtered.map(p => (
                <div key={p.id} className="flex items-center gap-4 px-5 py-3.5 hover:bg-slate-50">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="font-medium text-slate-800">{p.patients?.full_name ?? 'Unknown'}</p>
                      <span className="text-xs text-slate-400">{p.invoices?.invoice_number}</span>
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {formatDate(p.payment_date)}
                      {p.reference_number ? ` · Ref: ${p.reference_number}` : ''}
                    </p>
                  </div>
                  <span className={`text-xs font-medium px-2.5 py-1 rounded-full capitalize ${METHOD_COLORS[p.payment_method] ?? 'bg-slate-100 text-slate-700'}`}>
                    {p.payment_method.replace('_', ' ')}
                  </span>
                  <p className="font-semibold text-slate-900 w-20 text-right">{formatINR(p.amount)}</p>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
