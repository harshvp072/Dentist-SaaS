import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, TrendingDown } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { format, startOfMonth } from 'date-fns'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { formatINR, formatDate } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'

const schema = z.object({
  category:       z.string().min(1, 'Category required'),
  description:    z.string().optional(),
  amount:         z.coerce.number().min(1, 'Amount required'),
  payment_method: z.enum(['cash', 'upi', 'card', 'bank_transfer', 'other']),
  expense_date:   z.string().min(1),
})
type FormData = z.infer<typeof schema>

const CATEGORIES = ['Supplies', 'Equipment', 'Rent', 'Utilities', 'Salaries', 'Marketing', 'Lab Charges', 'Medicines', 'Maintenance', 'Other']

export function ExpensesPage() {
  const { clinic } = useAuth()
  const qc = useQueryClient()
  const [showForm, setShowForm] = useState(false)
  const [saving, setSaving]     = useState(false)
  const [formError, setFormError] = useState('')

  const { data: expenses, isLoading } = useQuery({
    queryKey: ['expenses', clinic?.id],
    enabled: !!clinic?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('expenses').select('*').eq('clinic_id', clinic!.id)
        .order('expense_date', { ascending: false }).limit(50)
      if (error) throw error
      return (data ?? []) as Array<{
        id: string; category: string; description: string | null
        amount: number; payment_method: string; expense_date: string
      }>
    },
  })

  const { data: summary } = useQuery({
    queryKey: ['expense-summary', clinic?.id],
    enabled: !!clinic?.id,
    queryFn: async () => {
      const monthStart = startOfMonth(new Date()).toISOString().slice(0, 10)
      const { data } = await supabase.from('expenses').select('amount, expense_date, category')
        .eq('clinic_id', clinic!.id)
      const rows = (data ?? []) as Array<{ amount: number; expense_date: string; category: string }>
      const thisMonth = rows.filter(r => r.expense_date >= monthStart)
      const byCategory = rows.reduce((acc, r) => ({ ...acc, [r.category]: (acc[r.category] ?? 0) + r.amount }), {} as Record<string, number>)
      const topCat = Object.entries(byCategory).sort((a, b) => b[1] - a[1])[0]
      return {
        total: rows.reduce((s, r) => s + r.amount, 0),
        thisMonth: thisMonth.reduce((s, r) => s + r.amount, 0),
        topCategory: topCat ? topCat[0] : '—',
      }
    },
  })

  const { register, handleSubmit, reset, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { payment_method: 'cash', expense_date: format(new Date(), 'yyyy-MM-dd') },
  })

  async function onSubmit(data: FormData) {
    if (!clinic?.id) return
    setSaving(true); setFormError('')
    try {
      const { error } = await (supabase.from('expenses') as any).insert({
        clinic_id:      clinic.id,
        category:       data.category,
        description:    data.description || null,
        amount:         data.amount,
        payment_method: data.payment_method,
        expense_date:   data.expense_date,
      })
      if (error) throw error
      reset()
      setShowForm(false)
      qc.invalidateQueries({ queryKey: ['expenses'] })
      qc.invalidateQueries({ queryKey: ['expense-summary'] })
    } catch (e: unknown) {
      setFormError(e instanceof Error ? e.message : 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Expenses</h1>
          <p className="text-sm text-slate-500 mt-0.5">Track clinic expenditure</p>
        </div>
        <Button onClick={() => setShowForm(v => !v)}>
          <Plus className="h-4 w-4" /> Add Expense
        </Button>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-3 gap-4">
        {[
          { label: 'Total Spent', value: formatINR(summary?.total ?? 0) },
          { label: 'This Month', value: formatINR(summary?.thisMonth ?? 0) },
          { label: 'Top Category', value: summary?.topCategory ?? '—' },
        ].map(s => (
          <Card key={s.label}>
            <CardContent className="p-4">
              <p className="text-xs text-slate-400">{s.label}</p>
              <p className="text-lg font-bold text-slate-800 mt-0.5 truncate">{s.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Inline add form */}
      {showForm && (
        <Card className="border-teal-200">
          <CardHeader><CardTitle className="text-sm">New Expense</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Category <span className="text-red-500">*</span></Label>
                  <select {...register('category')}
                    className="flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    <option value="">Select category</option>
                    {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                  {errors.category && <p className="text-xs text-red-500">{errors.category.message}</p>}
                </div>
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
                  <Input type="date" {...register('expense_date')} />
                </div>
                <div className="col-span-2 space-y-1.5">
                  <Label>Description</Label>
                  <Input placeholder="What was this expense for?" {...register('description')} />
                </div>
              </div>
              {formError && <p className="text-xs text-red-600">{formError}</p>}
              <div className="flex justify-end gap-3">
                <Button type="button" variant="outline" onClick={() => { setShowForm(false); reset() }}>Cancel</Button>
                <Button type="submit" disabled={saving}>
                  {saving ? 'Saving…' : 'Save Expense'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* List */}
      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-6 space-y-3">
              {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}
            </div>
          ) : !expenses || expenses.length === 0 ? (
            <div className="flex flex-col items-center py-16 text-slate-400">
              <TrendingDown className="h-12 w-12 mb-3 opacity-30" />
              <p className="font-medium">No expenses recorded</p>
            </div>
          ) : (
            <div className="divide-y">
              {expenses.map(exp => (
                <div key={exp.id} className="flex items-center gap-4 px-5 py-3 hover:bg-slate-50">
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-orange-100 shrink-0">
                    <TrendingDown className="h-4 w-4 text-orange-600" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-slate-800">{exp.category}</p>
                    <p className="text-xs text-slate-400">
                      {exp.description ?? '—'} · {formatDate(exp.expense_date)} · {exp.payment_method.toUpperCase()}
                    </p>
                  </div>
                  <p className="font-semibold text-slate-900">{formatINR(exp.amount)}</p>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
