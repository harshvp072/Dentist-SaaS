import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm, useFieldArray } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import {
  Plus, Trash2, Tag, Edit2, X, Loader2,
  CheckCircle2, Package, ChevronDown, ChevronUp,
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { formatINR } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'

// ── Types ─────────────────────────────────────────────────────────────────────
interface PackageItem { name: string; price: number }
interface TreatmentPackage {
  id: string
  name: string
  description: string | null
  items: PackageItem[]
  total_price: number
  original_price: number
  is_active: boolean
  created_at: string
}

// ── Validation ────────────────────────────────────────────────────────────────
const itemSchema = z.object({
  name:  z.string().min(1, 'Treatment name required'),
  price: z.coerce.number().min(0, 'Price required'),
})
const packageSchema = z.object({
  name:          z.string().min(2, 'Package name required'),
  description:   z.string().optional(),
  total_price:   z.coerce.number().min(1, 'Package price required'),
  items:         z.array(itemSchema).min(1, 'Add at least one treatment'),
})
type PackageForm = z.infer<typeof packageSchema>

// ── Preset treatment suggestions ─────────────────────────────────────────────
const TREATMENT_SUGGESTIONS = [
  { name: 'Scaling & Polishing',      price: 800 },
  { name: 'Fluoride Treatment',       price: 500 },
  { name: 'Dental X-Ray (Full Mouth)',price: 400 },
  { name: 'Tooth Extraction (Simple)',price: 600 },
  { name: 'Dental Filling (Composite)',price: 1200 },
  { name: 'Root Canal Treatment',     price: 4000 },
  { name: 'Dental Crown (Ceramic)',   price: 7000 },
  { name: 'Teeth Whitening',          price: 3500 },
  { name: 'Braces Consultation',      price: 500 },
  { name: 'Gum Treatment (Curettage)',price: 1500 },
  { name: 'Dental Implant',           price: 25000 },
  { name: 'Denture (Complete)',        price: 8000 },
]

// ── PackageForm modal ─────────────────────────────────────────────────────────
function PackageModal({
  initial,
  onClose,
  onSave,
}: {
  initial?: TreatmentPackage | null
  onClose: () => void
  onSave:  () => void
}) {
  const { clinic } = useAuth()
  const [saving, setSaving]   = useState(false)
  const [error, setError]     = useState('')
  const [manualTotal, setManualTotal] = useState(!!initial)

  const { register, handleSubmit, control, watch, setValue, formState: { errors } } = useForm<PackageForm>({
    resolver: zodResolver(packageSchema),
    defaultValues: initial
      ? {
          name:        initial.name,
          description: initial.description ?? '',
          total_price: initial.total_price,
          items:       initial.items,
        }
      : { items: [{ name: '', price: 0 }] },
  })

  const { fields, append, remove } = useFieldArray({ control, name: 'items' })
  const watchItems = watch('items')

  const originalTotal = watchItems.reduce((s, it) => s + (Number(it.price) || 0), 0)

  // Auto-set package price to original total unless dentist has manually changed it
  function handlePriceAutoFill() {
    if (!manualTotal) setValue('total_price', originalTotal)
  }

  async function onSubmit(data: PackageForm) {
    if (!clinic?.id) return
    setSaving(true); setError('')
    try {
      const payload = {
        clinic_id:      clinic.id,
        name:           data.name,
        description:    data.description || null,
        items:          data.items,
        total_price:    data.total_price,
        original_price: originalTotal,
        is_active:      true,
      }
      if (initial) {
        const { error: err } = await (supabase.from('treatment_packages') as any)
          .update(payload).eq('id', initial.id)
        if (err) throw err
      } else {
        const { error: err } = await (supabase.from('treatment_packages') as any).insert(payload)
        if (err) throw err
      }
      onSave()
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  const savings = originalTotal - (Number(watch('total_price')) || 0)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto">

        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b sticky top-0 bg-white z-10">
          <h2 className="text-lg font-semibold text-slate-900">
            {initial ? 'Edit Package' : 'New Treatment Package'}
          </h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="p-5 space-y-5">

          {/* Name + description */}
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Package Name <span className="text-red-500">*</span></Label>
              <Input placeholder='e.g. "Smile Makeover Pack"' {...register('name')} />
              {errors.name && <p className="text-xs text-red-500">{errors.name.message}</p>}
            </div>
            <div className="space-y-1.5">
              <Label>Description <span className="text-slate-400 font-normal text-xs">(shown to patient)</span></Label>
              <Input placeholder='e.g. "Complete cleaning + whitening at a special price"' {...register('description')} />
            </div>
          </div>

          <Separator />

          {/* Treatment items */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label>Treatments Included <span className="text-red-500">*</span></Label>
              <Button type="button" size="sm" variant="outline"
                onClick={() => { append({ name: '', price: 0 }); setManualTotal(false) }}>
                <Plus className="h-3.5 w-3.5" /> Add
              </Button>
            </div>

            {/* Quick add from suggestions */}
            <div>
              <p className="text-xs text-slate-400 mb-2">Quick add:</p>
              <div className="flex flex-wrap gap-1.5">
                {TREATMENT_SUGGESTIONS.slice(0, 8).map(s => (
                  <button
                    key={s.name} type="button"
                    className="text-xs border border-dashed border-slate-300 rounded-full px-2.5 py-1 text-slate-500 hover:border-teal-400 hover:text-teal-700 transition-colors"
                    onClick={() => { append({ name: s.name, price: s.price }); setManualTotal(false) }}
                  >
                    + {s.name}
                  </button>
                ))}
              </div>
            </div>

            {/* Item rows */}
            <div className="space-y-2">
              {fields.map((field, idx) => (
                <div key={field.id} className="flex items-start gap-2">
                  <div className="flex-1 space-y-1">
                    <Input
                      placeholder="Treatment name"
                      {...register(`items.${idx}.name`)}
                      onBlur={handlePriceAutoFill}
                    />
                    {errors.items?.[idx]?.name && (
                      <p className="text-xs text-red-500">{errors.items[idx]?.name?.message}</p>
                    )}
                  </div>
                  <div className="w-28">
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm">₹</span>
                      <Input
                        type="number" min={0} className="pl-7"
                        placeholder="0"
                        {...register(`items.${idx}.price`)}
                        onBlur={handlePriceAutoFill}
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={fields.length === 1}
                    onClick={() => { remove(idx); setManualTotal(false) }}
                    className="mt-2 text-slate-300 hover:text-red-500 disabled:opacity-30 transition-colors"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <Separator />

          {/* Pricing */}
          <div className="space-y-3">
            <div className="rounded-xl bg-slate-50 p-4 space-y-2">
              <div className="flex justify-between text-sm text-slate-500">
                <span>Individual total</span>
                <span>{formatINR(originalTotal)}</span>
              </div>
              {savings > 0 && (
                <div className="flex justify-between text-sm text-green-600">
                  <span>Patient saves</span>
                  <span>– {formatINR(savings)}</span>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>
                Package Price (₹) <span className="text-red-500">*</span>
                <span className="ml-2 text-xs text-slate-400 font-normal">
                  Set lower than individual total to show savings
                </span>
              </Label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">₹</span>
                <Input
                  type="number" min={1} className="pl-8 text-lg font-bold"
                  {...register('total_price')}
                  onChange={e => { setValue('total_price', Number(e.target.value)); setManualTotal(true) }}
                />
              </div>
              {errors.total_price && <p className="text-xs text-red-500">{errors.total_price.message}</p>}
            </div>
          </div>

          {error && <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded p-2">{error}</p>}

          <div className="flex justify-end gap-3">
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={saving}>
              {saving ? <><Loader2 className="h-4 w-4 animate-spin" /> Saving…</> : 'Save Package'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ── Main page ─────────────────────────────────────────────────────────────────
export function PackagesPage() {
  const { clinic } = useAuth()
  const qc = useQueryClient()
  const [showModal, setShowModal]   = useState(false)
  const [editing, setEditing]       = useState<TreatmentPackage | null>(null)
  const [expanded, setExpanded]     = useState<string | null>(null)
  const [toggling, setToggling]     = useState<string | null>(null)

  const { data: packages, isLoading } = useQuery({
    queryKey: ['packages', clinic?.id],
    enabled: !!clinic?.id,
    queryFn: async () => {
      const { data, error } = await (supabase.from('treatment_packages') as any)
        .select('*').eq('clinic_id', clinic!.id).order('created_at', { ascending: false })
      if (error) throw error
      return (data ?? []) as TreatmentPackage[]
    },
  })

  async function toggleActive(pkg: TreatmentPackage) {
    setToggling(pkg.id)
    await (supabase.from('treatment_packages') as any)
      .update({ is_active: !pkg.is_active }).eq('id', pkg.id)
    qc.invalidateQueries({ queryKey: ['packages'] })
    setToggling(null)
  }

  async function deletePackage(id: string) {
    if (!confirm('Delete this package?')) return
    await (supabase.from('treatment_packages') as any).delete().eq('id', id)
    qc.invalidateQueries({ queryKey: ['packages'] })
  }

  function closeModal() {
    setShowModal(false)
    setEditing(null)
    qc.invalidateQueries({ queryKey: ['packages'] })
  }

  const active   = (packages ?? []).filter(p => p.is_active)
  const inactive = (packages ?? []).filter(p => !p.is_active)

  return (
    <div className="max-w-3xl mx-auto space-y-6 animate-fade-in">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Treatment Packages</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Bundle treatments at a special price — apply directly to invoices
          </p>
        </div>
        <Button onClick={() => { setEditing(null); setShowModal(true) }}>
          <Plus className="h-4 w-4" /> New Package
        </Button>
      </div>

      {/* How it works */}
      <div className="rounded-xl bg-teal-50 border border-teal-200 p-4 text-sm text-teal-800">
        <p className="font-semibold mb-1 flex items-center gap-1.5">
          <Tag className="h-4 w-4" /> How packages work
        </p>
        <p className="text-xs text-teal-700">
          Create bundles like "Teeth Cleaning + Polishing = ₹1,200" (instead of ₹1,600 individually).
          When creating an invoice, select a package and all treatments are added automatically at the discounted price.
        </p>
      </div>

      {/* Loading */}
      {isLoading && (
        <div className="space-y-3">
          {[1,2,3].map(i => <div key={i} className="h-24 rounded-xl bg-slate-100 animate-pulse" />)}
        </div>
      )}

      {/* Empty state */}
      {!isLoading && (!packages || packages.length === 0) && (
        <Card>
          <CardContent className="flex flex-col items-center py-16 text-slate-400">
            <Package className="h-14 w-14 mb-3 opacity-30" />
            <p className="font-medium text-slate-600">No packages yet</p>
            <p className="text-sm mt-1 text-center max-w-xs">
              Create your first treatment bundle — patients love seeing the savings clearly displayed
            </p>
            <Button className="mt-5" onClick={() => { setEditing(null); setShowModal(true) }}>
              <Plus className="h-4 w-4" /> Create First Package
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Active packages */}
      {active.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
            Active Packages ({active.length})
          </h2>
          {active.map(pkg => {
            const isExp    = expanded === pkg.id
            const savings  = pkg.original_price - pkg.total_price
            const savingPct = pkg.original_price > 0
              ? Math.round(savings / pkg.original_price * 100)
              : 0

            return (
              <Card key={pkg.id} className="overflow-hidden">
                {/* Package header */}
                <div
                  className="flex items-center gap-4 p-5 cursor-pointer hover:bg-slate-50 transition-colors"
                  onClick={() => setExpanded(isExp ? null : pkg.id)}
                >
                  {/* Icon */}
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-100 shrink-0">
                    <Tag className="h-5 w-5 text-teal-700" />
                  </div>

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-semibold text-slate-900">{pkg.name}</p>
                      {savingPct > 0 && (
                        <Badge className="bg-green-100 text-green-700 border-green-200 text-[10px]">
                          Save {savingPct}%
                        </Badge>
                      )}
                    </div>
                    {pkg.description && (
                      <p className="text-xs text-slate-500 mt-0.5 truncate">{pkg.description}</p>
                    )}
                    <p className="text-xs text-slate-400 mt-0.5">
                      {pkg.items.length} treatment{pkg.items.length !== 1 ? 's' : ''}
                    </p>
                  </div>

                  {/* Price */}
                  <div className="text-right shrink-0">
                    <p className="text-xl font-bold text-slate-900">{formatINR(pkg.total_price)}</p>
                    {pkg.original_price !== pkg.total_price && (
                      <p className="text-xs text-slate-400 line-through">{formatINR(pkg.original_price)}</p>
                    )}
                  </div>

                  {/* Expand */}
                  {isExp
                    ? <ChevronUp className="h-4 w-4 text-slate-400 shrink-0" />
                    : <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" />}
                </div>

                {/* Expanded details */}
                {isExp && (
                  <div className="border-t bg-slate-50 px-5 py-4 space-y-4">
                    {/* Treatment list */}
                    <div className="space-y-1.5">
                      {pkg.items.map((item, i) => (
                        <div key={i} className="flex justify-between text-sm">
                          <span className="text-slate-700">
                            <CheckCircle2 className="h-3.5 w-3.5 text-teal-500 inline mr-1.5" />
                            {item.name}
                          </span>
                          <span className="text-slate-500">{formatINR(item.price)}</span>
                        </div>
                      ))}
                      <div className="flex justify-between text-xs text-slate-400 pt-1 border-t">
                        <span>Individual total</span>
                        <span>{formatINR(pkg.original_price)}</span>
                      </div>
                      {savings > 0 && (
                        <div className="flex justify-between text-xs text-green-600 font-medium">
                          <span>Patient saves</span>
                          <span>– {formatINR(savings)}</span>
                        </div>
                      )}
                    </div>

                    {/* Actions */}
                    <div className="flex gap-2 pt-1">
                      <Button size="sm" variant="outline" className="flex-1"
                        onClick={() => { setEditing(pkg); setShowModal(true) }}>
                        <Edit2 className="h-3.5 w-3.5" /> Edit
                      </Button>
                      <Button size="sm" variant="outline"
                        disabled={toggling === pkg.id}
                        onClick={() => toggleActive(pkg)}>
                        {toggling === pkg.id
                          ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          : 'Deactivate'}
                      </Button>
                      <Button size="sm" variant="ghost" className="text-red-500 hover:text-red-600 hover:bg-red-50"
                        onClick={() => deletePackage(pkg.id)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                )}
              </Card>
            )
          })}
        </div>
      )}

      {/* Inactive packages */}
      {inactive.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
            Inactive ({inactive.length})
          </h2>
          {inactive.map(pkg => (
            <Card key={pkg.id} className="opacity-60">
              <div className="flex items-center gap-4 p-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 shrink-0">
                  <Tag className="h-4 w-4 text-slate-400" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-slate-600">{pkg.name}</p>
                  <p className="text-xs text-slate-400">{pkg.items.length} treatments</p>
                </div>
                <p className="font-semibold text-slate-500 mr-2">{formatINR(pkg.total_price)}</p>
                <Button size="sm" variant="outline" disabled={toggling === pkg.id}
                  onClick={() => toggleActive(pkg)}>
                  {toggling === pkg.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Activate'}
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Modal */}
      {showModal && (
        <PackageModal
          initial={editing}
          onClose={closeModal}
          onSave={closeModal}
        />
      )}
    </div>
  )
}
