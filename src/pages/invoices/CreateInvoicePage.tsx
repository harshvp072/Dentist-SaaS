import { useState, useEffect } from 'react'
import { useNavigate, useSearchParams, Link } from 'react-router-dom'
import { useForm, useFieldArray } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Plus, Trash2, Loader2, Search, Tag, ChevronDown } from 'lucide-react'
import { format } from 'date-fns'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { formatINR } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
// Badge used in package dropdown via className styling

const lineSchema = z.object({
  description: z.string().min(1, 'Required'),
  quantity:    z.coerce.number().min(1),
  unit_price:  z.coerce.number().min(0),
})

const schema = z.object({
  patient_id:   z.string().min(1, 'Select a patient'),
  invoice_date: z.string().min(1),
  due_date:     z.string().optional(),
  discount:     z.coerce.number().min(0).max(100),
  notes:        z.string().optional(),
  items:        z.array(lineSchema).min(1, 'Add at least one item'),
})
type FormData = z.infer<typeof schema>

interface PatientOption { id: string; full_name: string; phone: string; patient_number: string }
interface PackageOption {
  id: string; name: string; description: string | null
  items: Array<{ name: string; price: number }>
  total_price: number; original_price: number
}

export function CreateInvoicePage() {
  const { clinic } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const prePatientId = searchParams.get('patient') ?? ''

  const [patientSearch, setPatientSearch]   = useState('')
  const [showDrop, setShowDrop]             = useState(false)
  const [selectedPatient, setSelectedPatient] = useState<PatientOption | null>(null)
  const [saving, setSaving]                 = useState(false)
  const [serverError, setServerError]       = useState('')
  const [showPackages, setShowPackages]       = useState(false)
  const [appliedPackages, setAppliedPackages] = useState<PackageOption[]>([])

  const { register, handleSubmit, control, watch, setValue,
    formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      patient_id:   prePatientId,
      invoice_date: format(new Date(), 'yyyy-MM-dd'),
      discount:     0,
      items:        [{ description: '', quantity: 1, unit_price: 0 }],
    },
  })

  const { fields, append, remove } = useFieldArray({ control, name: 'items' })
  const watchItems    = watch('items')
  const watchDiscount = watch('discount')

  // ── Totals ─────────────────────────────────────────────────────────────────
  const subtotal = watchItems.reduce((s, it) =>
    s + (Number(it.quantity) || 0) * (Number(it.unit_price) || 0), 0)
  const discountAmt = subtotal * (Number(watchDiscount) || 0) / 100
  const total       = subtotal - discountAmt

  // ── Pre-load patient ───────────────────────────────────────────────────────
  useEffect(() => {
    if (!prePatientId || !clinic?.id) return
    supabase.from('patients').select('id,full_name,phone,patient_number')
      .eq('id', prePatientId).single()
      .then(({ data }) => { if (data) setSelectedPatient(data as PatientOption) })
  }, [prePatientId, clinic?.id])

  // ── Patient search ─────────────────────────────────────────────────────────
  const { data: patientResults } = useQuery({
    queryKey: ['patient-search-inv', patientSearch, clinic?.id],
    enabled: patientSearch.length >= 2 && !!clinic?.id,
    queryFn: async () => {
      const { data } = await supabase.from('patients')
        .select('id,full_name,phone,patient_number')
        .eq('clinic_id', clinic!.id)
        .or(`full_name.ilike.%${patientSearch}%,phone.ilike.%${patientSearch}%`)
        .limit(6)
      return (data ?? []) as PatientOption[]
    },
  })

  // ── Packages ───────────────────────────────────────────────────────────────
  const { data: packages } = useQuery({
    queryKey: ['packages-invoice', clinic?.id],
    enabled: !!clinic?.id,
    queryFn: async () => {
      const { data } = await (supabase.from('treatment_packages') as any)
        .select('id,name,description,items,total_price,original_price')
        .eq('clinic_id', clinic!.id).eq('is_active', true).order('name')
      return (data ?? []) as PackageOption[]
    },
  })

  function applyPackage(pkg: PackageOption) {
    // APPEND items — don't replace existing ones
    // Remove blank starter row if it's the only item and still empty
    const currentItems = watchItems
    const isStarterEmpty =
      currentItems.length === 1 &&
      !currentItems[0].description &&
      Number(currentItems[0].unit_price) === 0

    if (isStarterEmpty) {
      // Replace the empty starter row with package items
      setValue('items', pkg.items.map(i => ({ description: i.name, quantity: 1, unit_price: i.price })) as any)
    } else {
      // Append package items after existing ones
      pkg.items.forEach(i => append({ description: i.name, quantity: 1, unit_price: i.price }))
    }

    // Track applied packages list
    setAppliedPackages(prev => [...prev, pkg])
    setShowPackages(false)
  }

  function removePackage(pkgId: string) {
    // Find the package, remove its items from the form
    const pkg = appliedPackages.find(p => p.id === pkgId)
    if (!pkg) return
    // Remove items matching this package's treatments (by description)
    const pkgNames = new Set(pkg.items.map(i => i.name))
    const updated  = watchItems.filter(it => !pkgNames.has(it.description))
    setValue('items', updated.length > 0 ? updated as any : [{ description: '', quantity: 1, unit_price: 0 }])
    setAppliedPackages(prev => prev.filter(p => p.id !== pkgId))
  }

  // ── Generate invoice number ────────────────────────────────────────────────
  async function genInvoiceNumber(): Promise<string> {
    const year = new Date().getFullYear()
    const { count } = await supabase.from('invoices')
      .select('*', { count: 'exact', head: true })
      .eq('clinic_id', clinic!.id)
    return `INV-${year}-${String((count ?? 0) + 1).padStart(4, '0')}`
  }

  // ── Submit ─────────────────────────────────────────────────────────────────
  async function onSubmit(data: FormData) {
    if (!clinic?.id) return
    setSaving(true); setServerError('')
    try {
      const invoice_number = await genInvoiceNumber()
      const sub  = data.items.reduce((s, it) => s + it.quantity * it.unit_price, 0)
      const disc = sub * (data.discount / 100)
      const tot  = sub - disc

      const { data: inv, error: invErr } = await (supabase.from('invoices') as any)
        .insert({
          clinic_id:      clinic.id,
          patient_id:     data.patient_id,
          invoice_number,
          invoice_date:   data.invoice_date,
          due_date:       data.due_date || null,
          subtotal:       sub,
          discount_amount: disc,
          tax_amount:     0,
          total_amount:   tot,
          paid_amount:    0,
          balance_amount: tot,
          status:         'draft',
          notes:          data.notes || null,
        })
        .select('id').single()
      if (invErr) throw invErr

      const lineItems = data.items.map(it => ({
        invoice_id:  inv.id,
        clinic_id:   clinic.id,
        description: it.description,
        quantity:    it.quantity,
        unit_price:  it.unit_price,
        total_price: it.quantity * it.unit_price,
      }))
      const { error: liErr } = await (supabase.from('invoice_items') as any).insert(lineItems)
      if (liErr) throw liErr

      navigate(`/invoices`)
    } catch (err: unknown) {
      setServerError(err instanceof Error ? err.message : 'Failed to create invoice')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6 animate-fade-in">
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" asChild>
          <Link to="/invoices"><ArrowLeft className="h-4 w-4" /></Link>
        </Button>
        <div>
          <h1 className="text-2xl font-bold text-slate-900">New Invoice</h1>
          <p className="text-sm text-slate-500">Create a patient invoice</p>
        </div>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">

        {/* Patient */}
        <Card>
          <CardHeader><CardTitle className="text-sm">Patient</CardTitle></CardHeader>
          <CardContent>
            {selectedPatient ? (
              <div className="flex items-center justify-between rounded-lg border bg-teal-50 border-teal-200 px-4 py-3">
                <div>
                  <p className="font-medium text-teal-900">{selectedPatient.full_name}</p>
                  <p className="text-xs text-teal-600">{selectedPatient.phone} · {selectedPatient.patient_number}</p>
                </div>
                <Button size="sm" variant="ghost" type="button"
                  onClick={() => { setSelectedPatient(null); setValue('patient_id', '') }}>
                  Change
                </Button>
              </div>
            ) : (
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <Input className="pl-9" placeholder="Search patient…"
                  value={patientSearch}
                  onChange={e => { setPatientSearch(e.target.value); setShowDrop(true) }}
                  onFocus={() => setShowDrop(true)} />
                {showDrop && patientResults && patientResults.length > 0 && (
                  <div className="absolute z-20 w-full mt-1 rounded-lg border bg-white shadow-lg">
                    {patientResults.map(pt => (
                      <button key={pt.id} type="button"
                        className="w-full text-left px-4 py-2.5 hover:bg-slate-50 text-sm"
                        onClick={() => {
                          setSelectedPatient(pt); setValue('patient_id', pt.id)
                          setPatientSearch(''); setShowDrop(false)
                        }}>
                        <p className="font-medium text-slate-800">{pt.full_name}</p>
                        <p className="text-xs text-slate-400">{pt.phone}</p>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
            {errors.patient_id && <p className="text-xs text-red-500 mt-1">{errors.patient_id.message}</p>}
          </CardContent>
        </Card>

        {/* Invoice details */}
        <Card>
          <CardHeader><CardTitle className="text-sm">Invoice Details</CardTitle></CardHeader>
          <CardContent className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>Invoice Date</Label>
              <Input type="date" {...register('invoice_date')} />
            </div>
            <div className="space-y-1.5">
              <Label>Due Date <span className="text-slate-400 font-normal">(optional)</span></Label>
              <Input type="date" {...register('due_date')} />
            </div>
          </CardContent>
        </Card>

        {/* Line items */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-sm">Items</CardTitle>
            <div className="flex gap-2">
              {/* Apply package button */}
              {packages && packages.length > 0 && (
                <div className="relative">
                  <Button type="button" size="sm" variant="outline"
                    className="border-teal-300 text-teal-700 hover:bg-teal-50"
                    onClick={() => setShowPackages(v => !v)}>
                    <Tag className="h-3.5 w-3.5" /> Apply Package
                    <ChevronDown className="h-3 w-3 ml-0.5" />
                  </Button>
                  {showPackages && (
                    <div className="absolute right-0 top-9 z-30 w-72 rounded-xl border bg-white shadow-xl overflow-hidden">
                      <div className="px-3 py-2 border-b bg-slate-50">
                        <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                          Select a package
                        </p>
                      </div>
                      {packages.map(pkg => {
                        const savings    = pkg.original_price - pkg.total_price
                        const isApplied  = appliedPackages.some(p => p.id === pkg.id)
                        return (
                          <button key={pkg.id} type="button"
                            className={`w-full text-left px-4 py-3 hover:bg-teal-50 transition-colors border-b last:border-0 ${isApplied ? 'bg-teal-50/50' : ''}`}
                            onClick={() => applyPackage(pkg)}>
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <p className="text-sm font-semibold text-slate-900">{pkg.name}</p>
                                  {isApplied && (
                                    <span className="text-[10px] bg-teal-100 text-teal-700 px-1.5 py-0.5 rounded-full">
                                      Added ✓
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs text-slate-400 mt-0.5">
                                  {pkg.items.length} treatments · click to add again
                                </p>
                              </div>
                              <div className="text-right shrink-0">
                                <p className="text-sm font-bold text-teal-700">{formatINR(pkg.total_price)}</p>
                                {savings > 0 && (
                                  <p className="text-[10px] text-green-600">Save {formatINR(savings)}</p>
                                )}
                              </div>
                            </div>
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>
              )}
              <Button type="button" size="sm" variant="outline"
                onClick={() => append({ description: '', quantity: 1, unit_price: 0 })}>
                <Plus className="h-3.5 w-3.5" /> Add Item
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {/* Applied packages — multiple tags */}
            {appliedPackages.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs text-slate-400 font-medium">Applied packages:</p>
                <div className="flex flex-wrap gap-2">
                  {appliedPackages.map(pkg => {
                    const savings = pkg.original_price - pkg.total_price
                    return (
                      <div key={pkg.id}
                        className="flex items-center gap-1.5 bg-teal-50 border border-teal-200 rounded-full pl-2.5 pr-1.5 py-1">
                        <Tag className="h-3 w-3 text-teal-600 shrink-0" />
                        <span className="text-xs font-medium text-teal-800">{pkg.name}</span>
                        {savings > 0 && (
                          <span className="text-[10px] text-green-600 bg-green-100 px-1.5 py-0.5 rounded-full">
                            −{formatINR(savings)}
                          </span>
                        )}
                        <button type="button"
                          className="ml-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-teal-200 hover:bg-red-200 text-teal-700 hover:text-red-600 transition-colors"
                          onClick={() => removePackage(pkg.id)}
                          title="Remove package">
                          ×
                        </button>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
            {/* Header row */}
            <div className="grid grid-cols-12 gap-2 text-xs font-medium text-slate-400 px-1">
              <span className="col-span-6">Description</span>
              <span className="col-span-2 text-center">Qty</span>
              <span className="col-span-3 text-right">Price (₹)</span>
              <span className="col-span-1" />
            </div>
            {fields.map((field, idx) => {
              const lineTotal = (Number(watchItems[idx]?.quantity) || 0) * (Number(watchItems[idx]?.unit_price) || 0)
              return (
                <div key={field.id} className="grid grid-cols-12 gap-2 items-start">
                  <div className="col-span-6">
                    <Input placeholder="Consultation / RCT / Filling…"
                      {...register(`items.${idx}.description`)} />
                    {errors.items?.[idx]?.description && (
                      <p className="text-xs text-red-500">{errors.items[idx]?.description?.message}</p>
                    )}
                  </div>
                  <Input className="col-span-2 text-center" type="number" min={1}
                    {...register(`items.${idx}.quantity`)} />
                  <Input className="col-span-3 text-right" type="number" min={0} step={0.01}
                    placeholder="0.00" {...register(`items.${idx}.unit_price`)} />
                  <button type="button" onClick={() => fields.length > 1 && remove(idx)}
                    disabled={fields.length === 1}
                    className="col-span-1 flex items-center justify-center h-10 text-slate-300 hover:text-red-500 disabled:opacity-30 transition-colors">
                    <Trash2 className="h-4 w-4" />
                  </button>
                  {lineTotal > 0 && (
                    <div className="col-span-11 text-right text-xs text-slate-400 -mt-1 pr-8">
                      = {formatINR(lineTotal)}
                    </div>
                  )}
                </div>
              )
            })}

            <Separator />

            {/* Totals */}
            <div className="space-y-2 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span>{formatINR(subtotal)}</span>
              </div>
              <div className="flex items-center justify-between text-slate-600 gap-4">
                <span className="shrink-0">Discount (%)</span>
                <div className="flex items-center gap-2">
                  <Input type="number" min={0} max={100} className="w-20 h-8 text-right text-sm"
                    {...register('discount')} />
                  <span className="text-slate-400 w-16 text-right">– {formatINR(discountAmt)}</span>
                </div>
              </div>
              <Separator />
              <div className="flex justify-between font-bold text-slate-900 text-base">
                <span>Total</span>
                <span>{formatINR(total)}</span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Notes */}
        <Card>
          <CardContent className="pt-4">
            <div className="space-y-1.5">
              <Label>Notes <span className="text-slate-400 font-normal">(optional)</span></Label>
              <textarea {...register('notes')} rows={2}
                placeholder="Payment instructions, thank you note…"
                className="flex w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none" />
            </div>
          </CardContent>
        </Card>

        {serverError && (
          <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-600">
            {serverError}
          </div>
        )}

        <div className="flex justify-end gap-3">
          <Button type="button" variant="outline" onClick={() => navigate('/invoices')}>Cancel</Button>
          <Button type="submit" disabled={saving}>
            {saving ? <><Loader2 className="h-4 w-4 animate-spin" /> Creating…</> : 'Create Invoice'}
          </Button>
        </div>
      </form>
    </div>
  )
}
