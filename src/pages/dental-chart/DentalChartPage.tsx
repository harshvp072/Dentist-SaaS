import { useState } from 'react'
import { RotateCcw, Info, Layers, ZoomIn, ZoomOut } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

// ── Types ─────────────────────────────────────────────────────────────────────
type ToothCondition = 'healthy' | 'cavity' | 'filling' | 'crown' | 'missing' | 'root_canal' | 'extraction' | 'implant'

interface ToothData {
  number: number
  name: string
  condition: ToothCondition
  notes: string
}

const CONDITIONS: Record<ToothCondition, { fill: string; stroke: string; label: string; textColor: string }> = {
  healthy:    { fill: '#ffffff', stroke: '#334155',  label: 'Healthy',           textColor: '#334155' },
  cavity:     { fill: '#dc2626', stroke: '#991b1b',  label: 'Cavity',            textColor: '#ffffff' },
  filling:    { fill: '#d97706', stroke: '#92400e',  label: 'Filling',           textColor: '#ffffff' },
  crown:      { fill: '#eab308', stroke: '#713f12',  label: 'Crown',             textColor: '#000000' },
  missing:    { fill: '#1e293b', stroke: '#475569',  label: 'Missing',           textColor: '#94a3b8' },
  root_canal: { fill: '#7c3aed', stroke: '#4c1d95',  label: 'Root Canal',        textColor: '#ffffff' },
  extraction: { fill: '#374151', stroke: '#6b7280',  label: 'Needs Extraction',  textColor: '#d1d5db' },
  implant:    { fill: '#0ea5e9', stroke: '#0369a1',  label: 'Implant',           textColor: '#ffffff' },
}

const TOOTH_NAMES: Record<number, string> = {
  11:'Central Incisor', 12:'Lateral Incisor', 13:'Canine', 14:'1st Premolar',
  15:'2nd Premolar',    16:'1st Molar',       17:'2nd Molar', 18:'Wisdom',
  21:'Central Incisor', 22:'Lateral Incisor', 23:'Canine', 24:'1st Premolar',
  25:'2nd Premolar',    26:'1st Molar',       27:'2nd Molar', 28:'Wisdom',
  31:'Central Incisor', 32:'Lateral Incisor', 33:'Canine', 34:'1st Premolar',
  35:'2nd Premolar',    36:'1st Molar',       37:'2nd Molar', 38:'Wisdom',
  41:'Central Incisor', 42:'Lateral Incisor', 43:'Canine', 44:'1st Premolar',
  45:'2nd Premolar',    46:'1st Molar',       47:'2nd Molar', 48:'Wisdom',
}

// FDI layout: upper right (18→11), upper left (21→28), lower left (31→38), lower right (41→48)
const UPPER_ROW = [18,17,16,15,14,13,12,11, 21,22,23,24,25,26,27,28]
const LOWER_ROW = [48,47,46,45,44,43,42,41, 31,32,33,34,35,36,37,38]

function initTeeth(): ToothData[] {
  return [...UPPER_ROW, ...LOWER_ROW].map(n => ({
    number: n, name: TOOTH_NAMES[n] ?? 'Tooth', condition: 'healthy', notes: '',
  }))
}

// ── SVG tooth shape ───────────────────────────────────────────────────────────
// Each tooth is drawn as: root (tapered rect) + crown (rounded rect with surface lines)
// Molars are wider; incisors are narrow; canines are pointed
function ToothSVG({
  number, condition, isSelected, onClick, isUpper,
}: {
  number: number
  condition: ToothCondition
  isSelected: boolean
  onClick: () => void
  isUpper: boolean
}) {
  const d = number % 10
  const isMolar    = d >= 6
  const isPremolar = d === 4 || d === 5
  const isCanine   = d === 3

  const { fill, stroke } = CONDITIONS[condition]
  const isMissing = condition === 'missing'

  // Crown dimensions
  const cw = isMolar ? 28 : isPremolar ? 22 : isCanine ? 18 : 16
  const ch = isMolar ? 22 : isPremolar ? 24 : isCanine ? 26 : 22

  // Root dimensions
  const rw = isMolar ? 10 : isPremolar ? 9 : 8
  const rh = isMolar ? 20 : isPremolar ? 24 : isCanine ? 28 : 22

  // Total height
  const totalH = ch + rh + 2
  const cx = 16  // centre x within 32px viewbox

  // Crown shape path (rounded rectangle with slight taper for canines)
  const crownPath = isCanine
    ? `M${cx - cw/2},${ch} L${cx - 4},0 L${cx + 4},0 L${cx + cw/2},${ch} Z`
    : `M${cx - cw/2 + 3},${ch} L${cx - cw/2},3 Q${cx - cw/2},0 ${cx - cw/2 + 3},0 L${cx + cw/2 - 3},0 Q${cx + cw/2},0 ${cx + cw/2},3 L${cx + cw/2},${ch} Z`

  // Root path (single or bifurcated for molars)
  const rootY = ch + 2
  const rootPath = isMolar
    ? `M${cx - 7},${rootY} L${cx - 9},${rootY + rh * 0.9} L${cx - 4},${rootY + rh} L${cx},${rootY + rh * 0.6} L${cx + 4},${rootY + rh} L${cx + 9},${rootY + rh * 0.9} L${cx + 7},${rootY} Z`
    : `M${cx - rw/2},${rootY} L${cx - rw/2 + 2},${rootY + rh} L${cx + rw/2 - 2},${rootY + rh} L${cx + rw/2},${rootY} Z`

  // Surface lines inside crown (occlusal markings)
  const surfaceLines = isMolar ? (
    <>
      <line x1={cx - cw/2 + 6} y1={3} x2={cx - cw/2 + 6} y2={ch - 2} stroke={stroke} strokeWidth="0.8" opacity="0.4"/>
      <line x1={cx + cw/2 - 6} y1={3} x2={cx + cw/2 - 6} y2={ch - 2} stroke={stroke} strokeWidth="0.8" opacity="0.4"/>
      <line x1={cx - cw/2 + 4} y1={ch / 2} x2={cx + cw/2 - 4} y2={ch / 2} stroke={stroke} strokeWidth="0.8" opacity="0.4"/>
    </>
  ) : isPremolar ? (
    <line x1={cx} y1={3} x2={cx} y2={ch - 2} stroke={stroke} strokeWidth="0.8" opacity="0.4"/>
  ) : null

  const transform = isUpper
    ? undefined
    : `translate(0, ${totalH}) scale(1, -1)`

  return (
    <svg
      viewBox={`0 0 32 ${totalH}`}
      width={32}
      height={totalH}
      onClick={onClick}
      className={cn(
        'cursor-pointer transition-all duration-150 hover:drop-shadow-lg',
        isSelected ? 'drop-shadow-[0_0_8px_rgba(14,165,233,0.8)]' : ''
      )}
      style={{ filter: isSelected ? 'drop-shadow(0 0 6px #0ea5e9)' : undefined }}
    >
      <g transform={transform}>
        {/* Root */}
        {!isMissing && (
          <path
            d={rootPath}
            fill="#f5e0d0"
            stroke={stroke}
            strokeWidth="1"
            opacity="0.9"
          />
        )}

        {/* Crown */}
        {isMissing ? (
          // Missing tooth — X mark
          <>
            <path d={crownPath} fill="#1e293b" stroke="#475569" strokeWidth="1" strokeDasharray="2,2" />
            <line x1={cx - cw/2 + 4} y1={4} x2={cx + cw/2 - 4} y2={ch - 4} stroke="#64748b" strokeWidth="1.5"/>
            <line x1={cx + cw/2 - 4} y1={4} x2={cx - cw/2 + 4} y2={ch - 4} stroke="#64748b" strokeWidth="1.5"/>
          </>
        ) : (
          <>
            <path d={crownPath} fill={fill} stroke={stroke} strokeWidth="1.2" />
            {surfaceLines}
            {/* Root canal marker */}
            {condition === 'root_canal' && (
              <line x1={cx} y1={2} x2={cx} y2={ch - 2} stroke="#7c3aed" strokeWidth="2" />
            )}
            {/* Crown cap */}
            {condition === 'crown' && (
              <path d={crownPath} fill="none" stroke="#eab308" strokeWidth="2.5" />
            )}
            {/* Implant screw lines */}
            {condition === 'implant' && (
              <>
                <line x1={cx - cw/2 + 3} y1={5} x2={cx + cw/2 - 3} y2={5} stroke="#0ea5e9" strokeWidth="1"/>
                <line x1={cx - cw/2 + 3} y1={10} x2={cx + cw/2 - 3} y2={10} stroke="#0ea5e9" strokeWidth="1"/>
                <line x1={cx - cw/2 + 3} y1={15} x2={cx + cw/2 - 3} y2={15} stroke="#0ea5e9" strokeWidth="1"/>
              </>
            )}
          </>
        )}

        {/* Selection highlight */}
        {isSelected && !isMissing && (
          <path d={crownPath} fill="none" stroke="#0ea5e9" strokeWidth="2" />
        )}
      </g>
    </svg>
  )
}

// ── Tooth cell with number ────────────────────────────────────────────────────
function ToothCell({
  tooth, isSelected, onSelect, isUpper,
}: {
  tooth: ToothData
  isSelected: boolean
  onSelect: () => void
  isUpper: boolean
}) {

  return (
    <div
      className={cn(
        'flex flex-col items-center gap-0.5 cursor-pointer select-none group',
        isUpper ? 'flex-col' : 'flex-col-reverse'
      )}
      onClick={onSelect}
      title={`${tooth.number} — ${tooth.name}`}
    >
      {/* Tooth number */}
      <span className={cn(
        'text-[9px] font-bold tabular-nums transition-colors',
        isSelected ? 'text-sky-400' : 'text-slate-400 group-hover:text-slate-200'
      )}>
        {tooth.number}
      </span>

      {/* SVG tooth */}
      <ToothSVG
        number={tooth.number}
        condition={tooth.condition}
        isSelected={isSelected}
        onClick={onSelect}
        isUpper={isUpper}
      />
    </div>
  )
}

// ── Main page ─────────────────────────────────────────────────────────────────
export function DentalChartPage() {
  const [teeth, setTeeth] = useState<ToothData[]>(initTeeth)
  const [selectedTooth, setSelectedTooth] = useState<number | null>(null)
  const [zoom, setZoom] = useState(1)

  const selected = selectedTooth ? teeth.find(t => t.number === selectedTooth) : null
  const upperTeeth = UPPER_ROW.map(n => teeth.find(t => t.number === n)!)
  const lowerTeeth = LOWER_ROW.map(n => teeth.find(t => t.number === n)!)

  function setCondition(condition: ToothCondition) {
    if (!selectedTooth) return
    setTeeth(prev => prev.map(t => t.number === selectedTooth ? { ...t, condition } : t))
  }

  function setNotes(notes: string) {
    if (!selectedTooth) return
    setTeeth(prev => prev.map(t => t.number === selectedTooth ? { ...t, notes } : t))
  }

  return (
    <div className="h-[calc(100vh-4rem)] flex gap-4 animate-fade-in overflow-hidden">

      {/* Chart area */}
      <div className="flex-1 flex flex-col bg-slate-950 rounded-2xl border border-slate-800 overflow-hidden">

        {/* Header */}
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <div className="h-2 w-2 rounded-full bg-teal-400" />
              <span className="text-xs font-semibold text-slate-300 uppercase tracking-widest">Odontogram — FDI Notation</span>
            </div>
            <span className="text-xs text-slate-600 border border-slate-800 rounded px-2 py-0.5">
              {teeth.filter(t => t.condition !== 'healthy').length} conditions recorded
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button onClick={() => setZoom(z => Math.min(1.6, z + 0.1))} className="p-1.5 rounded hover:bg-slate-800 text-slate-400 hover:text-slate-200">
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
            <button onClick={() => setZoom(z => Math.max(0.6, z - 0.1))} className="p-1.5 rounded hover:bg-slate-800 text-slate-400 hover:text-slate-200">
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <button onClick={() => { setTeeth(initTeeth()); setSelectedTooth(null) }} className="p-1.5 rounded hover:bg-slate-800 text-slate-400 hover:text-red-400">
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Chart */}
        <div className="flex-1 flex items-center justify-center overflow-auto p-4">
          <div style={{ transform: `scale(${zoom})`, transformOrigin: 'center' }}>

            {/* Quadrant labels */}
            <div className="flex justify-between mb-1 px-2">
              <span className="text-[9px] text-slate-600 font-medium">UR (Q1)</span>
              <span className="text-[9px] text-slate-600 font-medium">UL (Q2)</span>
            </div>

            {/* Upper jaw */}
            <div className="flex items-end justify-center gap-0.5 mb-0">
              {upperTeeth.map(tooth => (
                <ToothCell
                  key={tooth.number}
                  tooth={tooth}
                  isSelected={selectedTooth === tooth.number}
                  onSelect={() => setSelectedTooth(prev => prev === tooth.number ? null : tooth.number)}
                  isUpper
                />
              ))}
            </div>

            {/* Midline / occlusal plane */}
            <div className="flex items-center gap-1 my-1">
              <div className="flex-1 h-px bg-slate-700" />
              <span className="text-[8px] text-slate-600 font-medium px-1">OCCLUSAL PLANE</span>
              <div className="flex-1 h-px bg-slate-700" />
            </div>

            {/* Lower jaw */}
            <div className="flex items-start justify-center gap-0.5 mt-0">
              {lowerTeeth.map(tooth => (
                <ToothCell
                  key={tooth.number}
                  tooth={tooth}
                  isSelected={selectedTooth === tooth.number}
                  onSelect={() => setSelectedTooth(prev => prev === tooth.number ? null : tooth.number)}
                  isUpper={false}
                />
              ))}
            </div>

            {/* Quadrant labels */}
            <div className="flex justify-between mt-1 px-2">
              <span className="text-[9px] text-slate-600 font-medium">LR (Q4)</span>
              <span className="text-[9px] text-slate-600 font-medium">LL (Q3)</span>
            </div>

            {/* Midline marker */}
            <div className="flex justify-center mt-2">
              <div className="flex items-center gap-6 text-[8px] text-slate-700">
                <span>← Patient's Right</span>
                <div className="h-4 w-px bg-slate-700" />
                <span>Patient's Left →</span>
              </div>
            </div>

          </div>
        </div>

        {/* Bottom legend bar */}
        <div className="flex items-center gap-3 px-4 py-2 border-t border-slate-800 flex-wrap">
          {(Object.entries(CONDITIONS) as [ToothCondition, typeof CONDITIONS[ToothCondition]][]).map(([key, val]) => (
            <div key={key} className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-sm border flex-shrink-0"
                style={{ background: val.fill, borderColor: val.stroke }} />
              <span className="text-[9px] text-slate-500">{val.label}</span>
              <span className="text-[9px] text-slate-700 font-bold">
                {teeth.filter(t => t.condition === key).length > 0
                  ? `(${teeth.filter(t => t.condition === key).length})`
                  : ''}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Right panel */}
      <div className="w-72 flex flex-col gap-3 overflow-y-auto">

        {selected ? (
          <Card className="border-slate-700 bg-slate-900 text-white">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm text-slate-200 flex items-center gap-2">
                  <span className="h-3 w-3 rounded-sm border" style={{ background: CONDITIONS[selected.condition].fill, borderColor: CONDITIONS[selected.condition].stroke }} />
                  Tooth #{selected.number}
                </CardTitle>
                <Badge className="text-[10px]" style={{
                  background: CONDITIONS[selected.condition].fill,
                  color: CONDITIONS[selected.condition].textColor,
                  border: `1px solid ${CONDITIONS[selected.condition].stroke}`,
                }}>
                  {CONDITIONS[selected.condition].label}
                </Badge>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">{selected.name}</p>
            </CardHeader>
            <CardContent className="space-y-3">
              <div>
                <p className="text-xs text-slate-500 mb-2 font-medium uppercase tracking-wider">Set Condition</p>
                <div className="grid grid-cols-2 gap-1.5">
                  {(Object.entries(CONDITIONS) as [ToothCondition, typeof CONDITIONS[ToothCondition]][]).map(([key, val]) => (
                    <button key={key} onClick={() => setCondition(key)}
                      className={cn(
                        'text-[10px] px-2 py-1.5 rounded-lg border transition-all text-left flex items-center gap-1.5',
                        selected.condition === key
                          ? 'ring-1 ring-sky-400 border-sky-500 bg-sky-500/10 text-sky-200'
                          : 'border-slate-700 bg-slate-800/60 text-slate-400 hover:border-slate-500'
                      )}>
                      <span className="h-2.5 w-2.5 rounded-sm border flex-shrink-0" style={{ background: val.fill, borderColor: val.stroke }} />
                      {val.label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <p className="text-xs text-slate-500 mb-1 font-medium uppercase tracking-wider">Notes</p>
                <textarea value={selected.notes} onChange={e => setNotes(e.target.value)}
                  placeholder="Clinical notes…" rows={3}
                  className="w-full text-xs rounded-lg bg-slate-800 border border-slate-700 text-slate-200 placeholder-slate-600 px-2.5 py-2 resize-none focus:outline-none focus:border-sky-500/60" />
              </div>
            </CardContent>
          </Card>
        ) : (
          <Card className="border-slate-800 bg-slate-900/60 text-white">
            <CardContent className="p-6 text-center">
              <div className="h-12 w-12 mx-auto mb-3 rounded-full bg-teal-500/10 flex items-center justify-center">
                <Info className="h-5 w-5 text-teal-500/50" />
              </div>
              <p className="text-xs font-medium text-slate-300">Click any tooth</p>
              <p className="text-xs text-slate-500 mt-0.5">to view details and set conditions</p>
            </CardContent>
          </Card>
        )}

        {/* Legend */}
        <Card className="border-slate-800 bg-slate-900/60 text-white">
          <CardHeader className="pb-1">
            <CardTitle className="text-xs text-slate-500 flex items-center gap-1.5 uppercase tracking-wider">
              <Layers className="h-3.5 w-3.5" /> Summary
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5 pb-3">
            {(Object.entries(CONDITIONS) as [ToothCondition, typeof CONDITIONS[ToothCondition]][]).map(([key, val]) => {
              const count = teeth.filter(t => t.condition === key).length
              if (count === 0 && key === 'healthy') return null
              return (
                <div key={key} className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="h-3 w-3 rounded-sm border flex-shrink-0" style={{ background: val.fill, borderColor: val.stroke }} />
                    <span className="text-xs text-slate-400">{val.label}</span>
                  </div>
                  <span className={cn('text-xs font-bold tabular-nums', count > 0 ? 'text-white' : 'text-slate-700')}>{count}</span>
                </div>
              )
            })}
            <div className="pt-1.5 border-t border-slate-800 flex justify-between">
              <span className="text-xs text-slate-500">Healthy teeth</span>
              <span className="text-xs font-bold text-green-400">{teeth.filter(t => t.condition === 'healthy').length} / 32</span>
            </div>
          </CardContent>
        </Card>

        {/* Quick reference */}
        <Card className="border-slate-800 bg-slate-900/40 text-white">
          <CardContent className="p-3 space-y-2">
            <p className="text-[10px] font-semibold text-slate-600 uppercase tracking-wider">FDI Quadrants</p>
            <div className="grid grid-cols-2 gap-1 text-[10px]">
              {[['Q1 UR','11–18'],['Q2 UL','21–28'],['Q3 LL','31–38'],['Q4 LR','41–48']].map(([q,r]) => (
                <div key={q} className="flex justify-between bg-slate-800/50 rounded px-2 py-1">
                  <span className="text-slate-400">{q}</span>
                  <span className="text-slate-600">{r}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
