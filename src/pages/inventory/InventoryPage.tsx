import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Package, Plus, AlertTriangle, X, Loader2, Edit2, Minus } from 'lucide-react'
// date-fns used in inventory transactions (future)
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { formatINR, formatDate } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'

const schema = z.object({
  name:          z.string().min(2, 'Name required'),
  category:      z.string().optional(),
  quantity:      z.coerce.number().min(0),
  unit:          z.string().optional(),
  purchase_price: z.coerce.number().min(0).optional(),
  supplier:      z.string().optional(),
  minimum_stock: z.coerce.number().min(0),
  expiry_date:   z.string().optional(),
})
type FormData = z.infer<typeof schema>

const CATEGORIES = ['Consumables', 'Instruments', 'Medicines', 'PPE', 'Impression Materials', 'Restorative', 'Anaesthetics', 'X-Ray', 'Sterilization', 'Other']

export function InventoryPage() {
  const { clinic } = useAuth()
  const qc = useQueryClient()
  const [showAdd, setShowAdd]       = useState(false)
  const [saving, setSaving]         = useState(false)
  const [formError, setFormError]   = useState('')
  const [adjustItem, setAdjustItem] = useState<{ id: string; name: string; qty: number } | null>(null)
  const [adjustQty, setAdjustQty]   = useState(0)

  const { data: items, isLoading } = useQuery({
    queryKey: ['inventory', clinic?.id],
    enabled: !!clinic?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('inventory_items').select('*')
        .eq('clinic_id', clinic!.id).eq('is_active', true)
        .order('name')
      if (error) throw error
      return (data ?? []) as Array<{
        id: string; name: string; category: string | null; quantity: number
        unit: string | null; purchase_price: number | null; supplier: string | null
        minimum_stock: number; expiry_date: string | null
      }>
    },
  })

  const lowStock  = (items ?? []).filter(i => i.quantity <= i.minimum_stock)
  const expiringSoon = (items ?? []).filter(i => {
    if (!i.expiry_date) return false
    const days = Math.ceil((new Date(i.expiry_date).getTime() - Date.now()) / 86400000)
    return days <= 30 && days >= 0
  })

  const { register, handleSubmit, reset, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { quantity: 0, minimum_stock: 5 },
  })

  async function onSubmit(data: FormData) {
    if (!clinic?.id) return
    setSaving(true); setFormError('')
    try {
      const { error } = await (supabase.from('inventory_items') as any).insert({
        clinic_id:      clinic.id,
        name:           data.name,
        category:       data.category || null,
        quantity:       data.quantity,
        unit:           data.unit || null,
        purchase_price: data.purchase_price ?? null,
        supplier:       data.supplier || null,
        minimum_stock:  data.minimum_stock,
        expiry_date:    data.expiry_date || null,
        is_active:      true,
      })
      if (error) throw error
      reset()
      setShowAdd(false)
      qc.invalidateQueries({ queryKey: ['inventory'] })
    } catch (e: unknown) {
      setFormError(e instanceof Error ? e.message : 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  async function adjustStock(id: string, delta: number) {
    const item = items?.find(i => i.id === id)
    if (!item) return
    const newQty = Math.max(0, item.quantity + delta)
    await (supabase.from('inventory_items') as any).update({ quantity: newQty }).eq('id', id)
    qc.invalidateQueries({ queryKey: ['inventory'] })
    setAdjustItem(null)
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Inventory</h1>
          <p className="text-sm text-slate-500 mt-0.5">{items?.length ?? 0} items · {lowStock.length} low stock</p>
        </div>
        <Button onClick={() => setShowAdd(v => !v)}>
          <Plus className="h-4 w-4" /> Add Item
        </Button>
      </div>

      {/* Alerts */}
      {lowStock.length > 0 && (
        <div className="rounded-xl bg-orange-50 border border-orange-200 p-4">
          <div className="flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 text-orange-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-orange-800">Low Stock Alert</p>
              <p className="text-xs text-orange-700 mt-0.5">
                {lowStock.map(i => i.name).join(', ')} {lowStock.length === 1 ? 'is' : 'are'} running low.
              </p>
            </div>
          </div>
        </div>
      )}

      {expiringSoon.length > 0 && (
        <div className="rounded-xl bg-red-50 border border-red-200 p-4">
          <div className="flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-red-800">Expiring Soon</p>
              <p className="text-xs text-red-700 mt-0.5">
                {expiringSoon.map(i => `${i.name} (${formatDate(i.expiry_date!)})`).join(', ')}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Add form */}
      {showAdd && (
        <Card className="border-teal-200">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm">Add Inventory Item</CardTitle>
              <button onClick={() => { setShowAdd(false); reset() }}
                className="text-slate-400 hover:text-slate-600"><X className="h-4 w-4" /></button>
            </div>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-2 space-y-1.5">
                  <Label>Item Name <span className="text-red-500">*</span></Label>
                  <Input placeholder="e.g. Dental Gloves, Composite Resin" {...register('name')} />
                  {errors.name && <p className="text-xs text-red-500">{errors.name.message}</p>}
                </div>
                <div className="space-y-1.5">
                  <Label>Category</Label>
                  <select {...register('category')}
                    className="flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    <option value="">Select…</option>
                    {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label>Unit</Label>
                  <Input placeholder="pcs, boxes, ml, grams…" {...register('unit')} />
                </div>
                <div className="space-y-1.5">
                  <Label>Current Quantity</Label>
                  <Input type="number" min={0} {...register('quantity')} />
                </div>
                <div className="space-y-1.5">
                  <Label>Min. Stock Alert</Label>
                  <Input type="number" min={0} {...register('minimum_stock')} />
                </div>
                <div className="space-y-1.5">
                  <Label>Purchase Price (₹)</Label>
                  <Input type="number" min={0} step="0.01" placeholder="0" {...register('purchase_price')} />
                </div>
                <div className="space-y-1.5">
                  <Label>Supplier</Label>
                  <Input placeholder="Supplier name" {...register('supplier')} />
                </div>
                <div className="space-y-1.5">
                  <Label>Expiry Date</Label>
                  <Input type="date" {...register('expiry_date')} />
                </div>
              </div>
              {formError && <p className="text-xs text-red-600">{formError}</p>}
              <div className="flex justify-end gap-3">
                <Button type="button" variant="outline" onClick={() => { setShowAdd(false); reset() }}>Cancel</Button>
                <Button type="submit" disabled={saving}>
                  {saving ? <><Loader2 className="h-4 w-4 animate-spin" /> Saving…</> : 'Add Item'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Stock adjust modal */}
      {adjustItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <Card className="w-full max-w-xs">
            <CardHeader>
              <CardTitle className="text-sm">Adjust: {adjustItem.name}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-slate-500">Current: <strong>{adjustItem.qty}</strong></p>
              <div className="flex items-center gap-3">
                <Button size="icon" variant="outline" onClick={() => setAdjustQty(q => q - 1)}><Minus className="h-4 w-4" /></Button>
                <Input type="number" value={adjustQty} onChange={e => setAdjustQty(Number(e.target.value))} className="text-center w-20" />
                <Button size="icon" variant="outline" onClick={() => setAdjustQty(q => q + 1)}><Plus className="h-4 w-4" /></Button>
              </div>
              <p className="text-xs text-slate-400">New quantity: {Math.max(0, adjustItem.qty + adjustQty)}</p>
              <div className="flex gap-2">
                <Button variant="outline" className="flex-1" onClick={() => { setAdjustItem(null); setAdjustQty(0) }}>Cancel</Button>
                <Button className="flex-1" onClick={() => adjustStock(adjustItem.id, adjustQty)}>Save</Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Item list */}
      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-6 space-y-3">{Array.from({length:4}).map((_,i) => <Skeleton key={i} className="h-14 w-full"/>)}</div>
          ) : !items || items.length === 0 ? (
            <div className="flex flex-col items-center py-16 text-slate-400">
              <Package className="h-12 w-12 mb-3 opacity-30" />
              <p className="font-medium">No inventory items</p>
              <Button className="mt-4" onClick={() => setShowAdd(true)}>Add Item</Button>
            </div>
          ) : (
            <div className="divide-y">
              {items.map(item => {
                const isLow = item.quantity <= item.minimum_stock
                return (
                  <div key={item.id} className="flex items-center gap-4 px-5 py-3.5 hover:bg-slate-50">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="font-medium text-slate-900">{item.name}</p>
                        {isLow && <Badge variant="warning" className="text-[10px]">Low</Badge>}
                        {item.expiry_date && new Date(item.expiry_date) < new Date(Date.now() + 30*86400000) && (
                          <Badge variant="destructive" className="text-[10px]">Expiring</Badge>
                        )}
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {item.category ?? 'Uncategorised'}
                        {item.supplier ? ` · ${item.supplier}` : ''}
                        {item.expiry_date ? ` · Exp: ${formatDate(item.expiry_date)}` : ''}
                        {item.purchase_price ? ` · ${formatINR(item.purchase_price)}` : ''}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className={`font-semibold ${isLow ? 'text-orange-600' : 'text-slate-800'}`}>
                        {item.quantity} {item.unit ?? 'pcs'}
                      </p>
                      <p className="text-xs text-slate-400">min {item.minimum_stock}</p>
                    </div>
                    <Button size="sm" variant="ghost"
                      onClick={() => { setAdjustItem({ id: item.id, name: item.name, qty: item.quantity }); setAdjustQty(0) }}>
                      <Edit2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
