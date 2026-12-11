import { useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft, Receipt, User, IndianRupee, CheckCircle2,
  Loader2, CreditCard,
} from 'lucide-react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { format } from 'date-fns'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { formatINR, formatDate } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'

type InvStatus = 'draft' | 'sent' | 'paid' | 'partial' | 'overdue' | 'cancelled'

const STATUS_CONFIG: Record<InvStatus, { label: string; variant: any }> = {
  draft:     { label: 'Draft',     variant: 'secondary' },
  sent:      { label: 'Sent',      variant: 'info' },
  paid:      { label: 'Paid',      variant: 'success' },
  partial:   { label: 'Partial',   variant: 'warning' },
  overdue:   { label: 'Overdue',   variant: 'destructive' },
  cancelled: { label: 'Cancelled', variant: 'secondary' },
}

const paySchema = z.object({
  amount:          z.coerce.number().min(1, 'Amount required'),
  payment_method:  z.enum(['cash', 'upi', 'card', 'bank_transfer', 'other']),
  reference_number: z.string().optional(),
})
type PayForm = z.infer<typeof paySchema>

export function InvoiceDetailPage() {
  const { id } = useParams<{ id: string }>()
  const { clinic } = useAuth()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [showPayForm, setShowPayForm] = useState(false)
  const [paying, setPaying]           = useState(false)
  const [payError, setPayError]       = useState('')

  const { register, handleSubmit, reset, setValue, formState: { errors } } = useForm<PayForm>({
    resolver: zodResolver(paySchema),
    defaultValues: { payment_method: 'cash' },
  })

  type InvoiceRow = {
    id: string; invoice_number: string; invoice_date: string; due_date: string | null
    subtotal: number; discount_amount: number; tax_amount: number
    total_amount: number; paid_amount: number; balance_amount: number
    status: InvStatus; notes: string | null
    patients: { id: string; full_name: string; phone: string } | null
    invoice_items: Array<{ id: string; description: string; quantity: number; unit_price: number; total_price: number }>
  }

  const { data: invoice, isLoading } = useQuery({
    queryKey: ['invoice', id],
    enabled: !!id && !!clinic?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('invoices')
        .select('*, patients(id,full_name,phone), invoice_items(*)')
        .eq('id', id!).eq('clinic_id', clinic!.id).single()
      if (error) throw error
      return data as unknown as InvoiceRow
    },
  })

  const { data: payments } = useQuery({
    queryKey: ['invoice-payments', id],
    enabled: !!id && !!clinic?.id,
    queryFn: async () => {
      const { data } = await supabase.from('payments')
        .select('*').eq('invoice_id', id!).order('payment_date', { ascending: false })
      return (data ?? []) as Array<{
        id: string; amount: number; payment_method: string
        payment_date: string; reference_number: string | null
      }>
    },
  })

  async function onPaySubmit(data: PayForm) {
    if (!invoice || !clinic?.id) return
    setPaying(true); setPayError('')
    try {
      const { error: payErr } = await (supabase.from('payments') as any).insert({
        clinic_id:        clinic.id,
        invoice_id:       invoice.id,
        patient_id:       invoice.patients?.id,
        amount:           data.amount,
        payment_method:   data.payment_method,
        payment_date:     format(new Date(), 'yyyy-MM-dd'),
        reference_number: data.reference_number || null,
      })
      if (payErr) throw payErr

      const newPaid    = invoice.paid_amount + data.amount
      const newBalance = Math.max(0, invoice.total_amount - newPaid)
      const newStatus  = newBalance <= 0 ? 'paid' : 'partial'
      await (supabase.from('invoices') as any).update({
        paid_amount: newPaid, balance_amount: newBalance, status: newStatus,
      }).eq('id', invoice.id)

      reset()
      setShowPayForm(false)
      qc.invalidateQueries({ queryKey: ['invoice', id] })
      qc.invalidateQueries({ queryKey: ['invoice-payments', id] })
      qc.invalidateQueries({ queryKey: ['invoices'] })
    } catch (e: unknown) {
      setPayError(e instanceof Error ? e.message : 'Failed to record payment')
    } finally {
      setPaying(false)
    }
  }

  if (isLoading) {
    return (
      <div className="max-w-2xl mx-auto space-y-4">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    )
  }

  if (!invoice) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-slate-400">
        <Receipt className="h-14 w-14 mb-3 opacity-30" />
        <p className="text-lg font-medium text-slate-600">Invoice not found</p>
        <Button className="mt-4" variant="outline" onClick={() => navigate('/invoices')}>
          Back to Invoices
        </Button>
      </div>
    )
  }

  const sc = STATUS_CONFIG[invoice.status]
  const canPay = !['paid', 'cancelled'].includes(invoice.status)

  return (
    <div className="max-w-2xl mx-auto space-y-5 animate-fade-in">
      {/* Back */}
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" asChild>
          <Link to="/invoices"><ArrowLeft className="h-4 w-4" /></Link>
        </Button>
        <span className="text-sm text-slate-500">Invoices</span>
        <span className="text-slate-300">/</span>
        <span className="text-sm font-medium text-slate-700">{invoice.invoice_number}</span>
      </div>

      {/* Invoice header */}
      <Card>
        <CardContent className="p-6">
          <div className="flex items-start justify-between flex-wrap gap-4">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <Receipt className="h-5 w-5 text-teal-600" />
                <h1 className="text-xl font-bold text-slate-900">{invoice.invoice_number}</h1>
                <Badge variant={sc.variant}>{sc.label}</Badge>
              </div>
              <p className="text-sm text-slate-500">Date: {formatDate(invoice.invoice_date)}</p>
              {invoice.due_date && (
                <p className="text-sm text-slate-500">Due: {formatDate(invoice.due_date)}</p>
              )}
            </div>
            <div className="text-right">
              <p className="text-xs text-slate-400">Patient</p>
              <p className="font-semibold text-slate-800">{invoice.patients?.full_name}</p>
              <p className="text-xs text-slate-400">{invoice.patients?.phone}</p>
              <Button size="sm" variant="ghost" className="mt-1 h-7 text-xs" asChild>
                <Link to={`/patients/${invoice.patients?.id}`}>
                  <User className="h-3 w-3" /> View Profile
                </Link>
              </Button>
            </div>
          </div>

          {/* Line items */}
          <div className="mt-5 space-y-1">
            <div className="grid grid-cols-12 gap-2 text-xs font-medium text-slate-400 pb-1 border-b">
              <span className="col-span-6">Description</span>
              <span className="col-span-2 text-center">Qty</span>
              <span className="col-span-2 text-right">Price</span>
              <span className="col-span-2 text-right">Total</span>
            </div>
            {invoice.invoice_items.map(item => (
              <div key={item.id} className="grid grid-cols-12 gap-2 text-sm py-1.5">
                <span className="col-span-6 text-slate-800">{item.description}</span>
                <span className="col-span-2 text-center text-slate-500">{item.quantity}</span>
                <span className="col-span-2 text-right text-slate-500">{formatINR(item.unit_price)}</span>
                <span className="col-span-2 text-right font-medium text-slate-800">{formatINR(item.total_price)}</span>
              </div>
            ))}
          </div>

          {/* Totals */}
          <div className="mt-4 space-y-1.5 border-t pt-3">
            <div className="flex justify-between text-sm text-slate-600">
              <span>Subtotal</span><span>{formatINR(invoice.subtotal)}</span>
            </div>
            {invoice.discount_amount > 0 && (
              <div className="flex justify-between text-sm text-green-600">
                <span>Discount</span><span>– {formatINR(invoice.discount_amount)}</span>
              </div>
            )}
            <Separator />
            <div className="flex justify-between font-bold text-slate-900">
              <span>Total</span><span>{formatINR(invoice.total_amount)}</span>
            </div>
            <div className="flex justify-between text-sm text-green-600">
              <span>Paid</span><span>{formatINR(invoice.paid_amount)}</span>
            </div>
            {invoice.balance_amount > 0 && (
              <div className="flex justify-between font-semibold text-orange-600">
                <span>Balance Due</span><span>{formatINR(invoice.balance_amount)}</span>
              </div>
            )}
          </div>

          {invoice.notes && (
            <div className="mt-4 rounded-lg bg-slate-50 px-4 py-3 text-xs text-slate-600">
              {invoice.notes}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Record payment */}
      {canPay && (
        <Card className="border-teal-200">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm flex items-center gap-2">
                <CreditCard className="h-4 w-4 text-teal-600" /> Record Payment
              </CardTitle>
              {!showPayForm && (
                <Button size="sm" onClick={() => { setShowPayForm(true); setValue('amount', invoice.balance_amount) }}>
                  <IndianRupee className="h-4 w-4" /> Pay {formatINR(invoice.balance_amount)}
                </Button>
              )}
            </div>
          </CardHeader>
          {showPayForm && (
            <CardContent>
              <form onSubmit={handleSubmit(onPaySubmit)} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label>Amount (₹)</Label>
                    <Input type="number" min={1} {...register('amount')} />
                    {errors.amount && <p className="text-xs text-red-500">{errors.amount.message}</p>}
                  </div>
                  <div className="space-y-1.5">
                    <Label>Method</Label>
                    <select {...register('payment_method')}
                      className="flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      <option value="cash">Cash</option>
                      <option value="upi">UPI</option>
                      <option value="card">Card</option>
                      <option value="bank_transfer">Bank Transfer</option>
                      <option value="other">Other</option>
                    </select>
                  </div>
                  <div className="col-span-2 space-y-1.5">
                    <Label>Reference No. (optional)</Label>
                    <Input placeholder="UPI ref / cheque number" {...register('reference_number')} />
                  </div>
                </div>
                {payError && <p className="text-xs text-red-600">{payError}</p>}
                <div className="flex justify-end gap-3">
                  <Button type="button" variant="outline" size="sm"
                    onClick={() => { setShowPayForm(false); reset() }}>Cancel</Button>
                  <Button type="submit" size="sm" disabled={paying}>
                    {paying ? <><Loader2 className="h-4 w-4 animate-spin" /> Recording…</> : 'Record Payment'}
                  </Button>
                </div>
              </form>
            </CardContent>
          )}
        </Card>
      )}

      {/* Payment history */}
      {payments && payments.length > 0 && (
        <Card>
          <CardHeader><CardTitle className="text-sm">Payment History</CardTitle></CardHeader>
          <CardContent className="p-0">
            <div className="divide-y">
              {payments.map(p => (
                <div key={p.id} className="flex items-center justify-between px-5 py-3">
                  <div>
                    <p className="text-sm font-medium text-slate-800 capitalize">{p.payment_method.replace('_', ' ')}</p>
                    <p className="text-xs text-slate-400">
                      {formatDate(p.payment_date)}
                      {p.reference_number ? ` · ${p.reference_number}` : ''}
                    </p>
                  </div>
                  <p className="font-semibold text-green-600">{formatINR(p.amount)}</p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {invoice.status === 'paid' && (
        <div className="flex items-center gap-2 justify-center text-green-600 py-2">
          <CheckCircle2 className="h-5 w-5" />
          <span className="font-medium">Fully paid</span>
        </div>
      )}
    </div>
  )
}
