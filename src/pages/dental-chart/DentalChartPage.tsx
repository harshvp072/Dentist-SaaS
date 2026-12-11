import { Suspense, useRef, useState, useEffect } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls, Environment, Html, Float, Sparkles } from '@react-three/drei'
import * as THREE from 'three'
import {
  ZoomIn, ZoomOut, RotateCcw, FlipHorizontal, Info,
  Layers
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

// ── Tooth condition types ─────────────────────────────────────────────────────
type ToothCondition = 'healthy' | 'cavity' | 'filling' | 'crown' | 'missing' | 'root_canal' | 'extraction'

interface ToothData {
  number: number
  name: string
  condition: ToothCondition
  notes: string
}

const CONDITION_COLORS: Record<ToothCondition, { main: string; emissive: string; label: string }> = {
  healthy:     { main: '#e8f4f8', emissive: '#00ffff', label: 'Healthy' },
  cavity:      { main: '#8B0000', emissive: '#ff2200', label: 'Cavity' },
  filling:     { main: '#c0a060', emissive: '#ffaa00', label: 'Filling' },
  crown:       { main: '#d4af37', emissive: '#ffd700', label: 'Crown' },
  missing:     { main: '#1a1a2e', emissive: '#ff00ff', label: 'Missing' },
  root_canal:  { main: '#4a0080', emissive: '#aa00ff', label: 'Root Canal' },
  extraction:  { main: '#2d2d2d', emissive: '#ff4400', label: 'Needs Extraction' },
}

// FDI tooth numbering: upper right (11-18), upper left (21-28), lower left (31-38), lower right (41-48)
const TOOTH_NAMES: Record<number, string> = {
  11: 'Central Incisor', 12: 'Lateral Incisor', 13: 'Canine',
  14: 'First Premolar', 15: 'Second Premolar', 16: 'First Molar',
  17: 'Second Molar', 18: 'Third Molar (Wisdom)',
  21: 'Central Incisor', 22: 'Lateral Incisor', 23: 'Canine',
  24: 'First Premolar', 25: 'Second Premolar', 26: 'First Molar',
  27: 'Second Molar', 28: 'Third Molar (Wisdom)',
  31: 'Central Incisor', 32: 'Lateral Incisor', 33: 'Canine',
  34: 'First Premolar', 35: 'Second Premolar', 36: 'First Molar',
  37: 'Second Molar', 38: 'Third Molar (Wisdom)',
  41: 'Central Incisor', 42: 'Lateral Incisor', 43: 'Canine',
  44: 'First Premolar', 45: 'Second Premolar', 46: 'First Molar',
  47: 'Second Molar', 48: 'Third Molar (Wisdom)',
}

function initTeeth(): ToothData[] {
  const numbers = [
    ...Array.from({length:8},(_,i)=>11+i), // upper right
    ...Array.from({length:8},(_,i)=>21+i), // upper left
    ...Array.from({length:8},(_,i)=>31+i), // lower left
    ...Array.from({length:8},(_,i)=>41+i), // lower right
  ]
  return numbers.map(n => ({
    number: n,
    name: TOOTH_NAMES[n] ?? 'Tooth',
    condition: 'healthy',
    notes: '',
  }))
}

// ── Single tooth 3D mesh ──────────────────────────────────────────────────────
function ToothMesh({
  position, scale, condition, isSelected, isHovered,
  onSelect, onHover, toothNumber, isUpper,
}: {
  position: [number, number, number]
  scale: [number, number, number]
  condition: ToothCondition
  isSelected: boolean
  isHovered: boolean
  onSelect: () => void
  onHover: (h: boolean) => void
  toothNumber: number
  isUpper: boolean
}) {
  const meshRef = useRef<THREE.Mesh>(null)
  const { main, emissive } = CONDITION_COLORS[condition]
  const active = isSelected || isHovered

  useFrame((_, delta) => {
    if (!meshRef.current) return
    if (active) {
      meshRef.current.rotation.y += delta * 0.5
    }
  })

  // Build a tooth shape: cylinder base (root) + rounded top (crown)
  const isMolar = [6,7,8].includes(toothNumber % 10)
  const isPremolar = [4,5].includes(toothNumber % 10)
  const isCanine = toothNumber % 10 === 3

  const toothGeometry = isMolar
    ? new THREE.BoxGeometry(0.9, 1.4, 0.7, 2, 2, 2)
    : isPremolar
    ? new THREE.CylinderGeometry(0.28, 0.22, 1.3, 8)
    : isCanine
    ? new THREE.ConeGeometry(0.22, 1.5, 8)
    : new THREE.CylinderGeometry(0.22, 0.18, 1.2, 8)

  const emissiveColor = new THREE.Color(emissive)
  const emissiveIntensity = active ? 0.6 : 0.15

  return (
    <group position={position}>
      {/* Root */}
      <mesh
        ref={meshRef}
        geometry={toothGeometry}
        onClick={(e) => { e.stopPropagation(); onSelect() }}
        onPointerOver={(e) => { e.stopPropagation(); onHover(true) }}
        onPointerOut={() => onHover(false)}
        scale={active ? [scale[0]*1.08, scale[1]*1.08, scale[2]*1.08] : scale}
        castShadow
      >
        <meshPhysicalMaterial
          color={main}
          emissive={emissiveColor}
          emissiveIntensity={emissiveIntensity}
          metalness={0.1}
          roughness={0.3}
          transmission={condition === 'missing' ? 0.9 : 0.1}
          transparent={condition === 'missing'}
          opacity={condition === 'missing' ? 0.15 : 1}
          envMapIntensity={1.5}
        />
      </mesh>

      {/* Hologram glow ring on selection */}
      {active && (
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.5, 0.03, 8, 32]} />
          <meshBasicMaterial color={emissive} transparent opacity={0.7} />
        </mesh>
      )}

      {/* Tooth number label */}
      <Html
        position={[0, isUpper ? 1.2 : -1.2, 0]}
        center
        distanceFactor={12}
        style={{ pointerEvents: 'none' }}
      >
        <div className={cn(
          'text-[9px] font-bold px-1 rounded select-none transition-all',
          active
            ? 'text-cyan-300 bg-black/80 scale-110'
            : 'text-slate-400 bg-black/40'
        )}>
          {toothNumber}
        </div>
      </Html>
    </group>
  )
}

// ── Jaw arch (upper or lower) ─────────────────────────────────────────────────
function JawArch({
  teeth, selectedTooth, hoveredTooth, onSelect, onHover, isUpper,
}: {
  teeth: ToothData[]
  selectedTooth: number | null
  hoveredTooth: number | null
  onSelect: (n: number) => void
  onHover: (n: number | null) => void
  isUpper: boolean
}) {
  // 8 teeth per arch arranged in a U-shape
  const positions = teeth.map((_, i) => {
    const angle = (i / 7) * Math.PI  // 0 to π
    const radius = 3.2
    const x = Math.cos(angle) * radius - radius / 2
    const z = Math.sin(angle) * 1.6 - 0.5
    const y = isUpper ? 0.7 : -0.7
    return [x, y, z] as [number, number, number]
  })

  const getToothScale = (tooth: ToothData): [number, number, number] => {
    const isMolar = [6,7,8].includes(tooth.number % 10)
    const isPremolar = [4,5].includes(tooth.number % 10)
    return isMolar ? [1.1, 1, 1.1] : isPremolar ? [0.85, 1, 0.85] : [0.75, 1, 0.75]
  }

  return (
    <group>
      {teeth.map((tooth, i) => (
        <ToothMesh
          key={tooth.number}
          position={positions[i]}
          scale={getToothScale(tooth)}
          condition={tooth.condition}
          isSelected={selectedTooth === tooth.number}
          isHovered={hoveredTooth === tooth.number}
          onSelect={() => onSelect(tooth.number)}
          onHover={(h) => onHover(h ? tooth.number : null)}
          toothNumber={tooth.number}
          isUpper={isUpper}
        />
      ))}

      {/* Gum / jaw base */}
      <mesh position={[0, isUpper ? 0 : 0, 0]} receiveShadow>
        <torusGeometry args={[3, 0.35, 8, 32, Math.PI]} />
        <meshPhysicalMaterial
          color={isUpper ? '#c0506a' : '#c0506a'}
          emissive="#ff2255"
          emissiveIntensity={0.08}
          roughness={0.8}
          metalness={0}
        />
      </mesh>
    </group>
  )
}

// ── Hologram ambient particles ────────────────────────────────────────────────
function HologramEffects() {
  return (
    <>
      <Sparkles
        count={80}
        scale={12}
        size={1.2}
        speed={0.3}
        opacity={0.4}
        color="#00ffff"
      />
      {/* Scan line effect */}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
        <ringGeometry args={[4.5, 4.7, 64]} />
        <meshBasicMaterial color="#00ffff" transparent opacity={0.1} side={THREE.DoubleSide} />
      </mesh>
    </>
  )
}

// ── Scene ─────────────────────────────────────────────────────────────────────
function Scene({
  teeth, selectedTooth, hoveredTooth, onSelect, onHover, flipped,
}: {
  teeth: ToothData[]
  selectedTooth: number | null
  hoveredTooth: number | null
  onSelect: (n: number) => void
  onHover: (n: number | null) => void
  flipped: boolean
}) {
  const upper = teeth.filter(t => t.number >= 11 && t.number <= 28)
  const lower = teeth.filter(t => t.number >= 31 && t.number <= 48)

  return (
    <>
      <ambientLight intensity={0.3} color="#0a1628" />
      <pointLight position={[0, 8, 4]} intensity={2} color="#00e5ff" />
      <pointLight position={[-5, 2, 2]} intensity={1} color="#0066ff" />
      <pointLight position={[5, 2, 2]} intensity={1} color="#00aaff" />
      <spotLight
        position={[0, 10, 0]}
        angle={0.4}
        penumbra={0.5}
        intensity={3}
        color="#ffffff"
        castShadow
      />

      <Environment preset="night" />
      <HologramEffects />

      <Float speed={0.8} rotationIntensity={0.05} floatIntensity={0.1}>
        <group scale={flipped ? [-1, 1, 1] : [1, 1, 1]}>
          {/* Upper jaw (quadrants 1 & 2: teeth 11-28) */}
          <group position={[0, 1, 0]}>
            <JawArch
              teeth={upper}
              selectedTooth={selectedTooth}
              hoveredTooth={hoveredTooth}
              onSelect={onSelect}
              onHover={onHover}
              isUpper
            />
          </group>

          {/* Lower jaw (quadrants 3 & 4: teeth 31-48) */}
          <group position={[0, -1, 0]} rotation={[0, Math.PI, 0]}>
            <JawArch
              teeth={lower}
              selectedTooth={selectedTooth}
              hoveredTooth={hoveredTooth}
              onSelect={onSelect}
              onHover={onHover}
              isUpper={false}
            />
          </group>

          {/* Centre divider line */}
          <mesh position={[0, 0, 0]}>
            <boxGeometry args={[0.02, 2.5, 0.02]} />
            <meshBasicMaterial color="#00ffff" transparent opacity={0.3} />
          </mesh>
        </group>
      </Float>
    </>
  )
}

// ── Camera controls wrapper ───────────────────────────────────────────────────
function CameraControls({ zoom }: { zoom: number }) {
  const { camera } = useThree()
  useEffect(() => {
    camera.position.setLength(zoom)
  }, [zoom, camera])
  return null
}

// ── Main page ─────────────────────────────────────────────────────────────────
export function DentalChartPage() {
  const [teeth, setTeeth] = useState<ToothData[]>(initTeeth)
  const [selectedTooth, setSelectedTooth] = useState<number | null>(null)
  const [hoveredTooth, setHoveredTooth] = useState<number | null>(null)
  const [zoom, setZoom] = useState(14)
  const [flipped, setFlipped] = useState(false)

  const selected = selectedTooth ? teeth.find(t => t.number === selectedTooth) : null

  function setCondition(condition: ToothCondition) {
    if (!selectedTooth) return
    setTeeth(prev => prev.map(t =>
      t.number === selectedTooth ? { ...t, condition } : t
    ))
  }

  function setNotes(notes: string) {
    if (!selectedTooth) return
    setTeeth(prev => prev.map(t =>
      t.number === selectedTooth ? { ...t, notes } : t
    ))
  }

  function resetAll() {
    setTeeth(initTeeth())
    setSelectedTooth(null)
  }

  const conditionCounts = Object.entries(CONDITION_COLORS).map(([key, val]) => ({
    condition: key as ToothCondition,
    label: val.label,
    color: val.emissive,
    count: teeth.filter(t => t.condition === key).length,
  })).filter(c => c.condition !== 'healthy')

  return (
    <div className="h-[calc(100vh-4rem)] flex gap-4 animate-fade-in">

      {/* ── 3D Canvas ─────────────────────────────────────────────────────── */}
      <div className="flex-1 relative rounded-2xl overflow-hidden border border-cyan-900/40 bg-[#030b1a]">

        {/* Top bar */}
        <div className="absolute top-3 left-3 right-3 flex items-center justify-between z-10">
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 bg-black/60 backdrop-blur-sm rounded-xl px-3 py-1.5 border border-cyan-500/20">
              <div className="h-2 w-2 rounded-full bg-cyan-400 animate-pulse" />
              <span className="text-xs font-semibold text-cyan-300 tracking-widest uppercase">
                Dental Chart — FDI System
              </span>
            </div>
          </div>
          <div className="flex gap-1.5">
            <span className="text-xs text-cyan-500/60 bg-black/60 px-2 py-1 rounded-lg border border-cyan-900/30">
              {teeth.filter(t => t.condition !== 'healthy').length} conditions recorded
            </span>
          </div>
        </div>

        {/* Controls overlay */}
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-2 z-10">
          <div className="flex items-center gap-1 bg-black/70 backdrop-blur-sm rounded-full px-3 py-2 border border-cyan-500/20">
            <button
              onClick={() => setZoom(z => Math.max(6, z - 2))}
              className="p-1.5 rounded-full hover:bg-cyan-500/20 text-cyan-400 transition-colors"
              title="Zoom In"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
            <button
              onClick={() => setZoom(z => Math.min(22, z + 2))}
              className="p-1.5 rounded-full hover:bg-cyan-500/20 text-cyan-400 transition-colors"
              title="Zoom Out"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <div className="w-px h-5 bg-cyan-900/60 mx-1" />
            <button
              onClick={() => setFlipped(f => !f)}
              className={cn(
                'p-1.5 rounded-full hover:bg-cyan-500/20 transition-colors',
                flipped ? 'text-cyan-300 bg-cyan-500/20' : 'text-cyan-500'
              )}
              title="Flip Horizontal"
            >
              <FlipHorizontal className="h-4 w-4" />
            </button>
            <button
              onClick={resetAll}
              className="p-1.5 rounded-full hover:bg-red-500/20 text-cyan-500 hover:text-red-400 transition-colors"
              title="Reset Chart"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>
          <div className="text-[10px] text-cyan-600/60 bg-black/50 px-2 py-1 rounded-full">
            Drag to rotate · Scroll to zoom · Click a tooth
          </div>
        </div>

        <Canvas
          camera={{ position: [0, 2, zoom], fov: 45 }}
          shadows
          gl={{ antialias: true, alpha: true }}
          className="w-full h-full"
        >
          <CameraControls zoom={zoom} />
          <Suspense fallback={null}>
            <Scene
              teeth={teeth}
              selectedTooth={selectedTooth}
              hoveredTooth={hoveredTooth}
              onSelect={(n) => {
                setSelectedTooth(prev => prev === n ? null : n)
              }}
              onHover={setHoveredTooth}
              flipped={flipped}
            />
          </Suspense>
          <OrbitControls
            enablePan={true}
            enableZoom={true}
            enableRotate={true}
            minDistance={5}
            maxDistance={25}
            dampingFactor={0.08}
            enableDamping
          />
        </Canvas>
      </div>

      {/* ── Right panel ───────────────────────────────────────────────────── */}
      <div className="w-72 flex flex-col gap-3 overflow-y-auto">

        {/* Selected tooth detail */}
        {selected ? (
          <Card className="border-cyan-500/30 bg-slate-900/80 backdrop-blur text-white">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm text-cyan-300 flex items-center gap-2">
                  <div
                    className="h-3 w-3 rounded-full"
                    style={{ background: CONDITION_COLORS[selected.condition].emissive,
                             boxShadow: `0 0 6px ${CONDITION_COLORS[selected.condition].emissive}` }}
                  />
                  Tooth #{selected.number}
                </CardTitle>
                <Badge
                  className="text-[10px]"
                  style={{
                    background: CONDITION_COLORS[selected.condition].emissive + '33',
                    color: CONDITION_COLORS[selected.condition].emissive,
                    border: `1px solid ${CONDITION_COLORS[selected.condition].emissive}66`,
                  }}
                >
                  {CONDITION_COLORS[selected.condition].label}
                </Badge>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">{selected.name}</p>
            </CardHeader>
            <CardContent className="space-y-3">
              {/* Condition picker */}
              <div>
                <p className="text-xs text-slate-400 mb-2 font-medium">Set Condition</p>
                <div className="grid grid-cols-2 gap-1.5">
                  {(Object.entries(CONDITION_COLORS) as [ToothCondition, typeof CONDITION_COLORS[ToothCondition]][]).map(([key, val]) => (
                    <button
                      key={key}
                      onClick={() => setCondition(key)}
                      className={cn(
                        'text-[10px] px-2 py-1.5 rounded-lg border transition-all text-left',
                        selected.condition === key
                          ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                          : 'border-slate-700 bg-slate-800/60 text-slate-400 hover:border-slate-500'
                      )}
                      style={selected.condition === key ? {
                        boxShadow: `0 0 8px ${val.emissive}66`
                      } : {}}
                    >
                      <span
                        className="inline-block h-2 w-2 rounded-full mr-1.5"
                        style={{ background: val.emissive }}
                      />
                      {val.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Notes */}
              <div>
                <p className="text-xs text-slate-400 mb-1 font-medium">Clinical Notes</p>
                <textarea
                  value={selected.notes}
                  onChange={e => setNotes(e.target.value)}
                  placeholder="Add notes for this tooth…"
                  rows={3}
                  className="w-full text-xs rounded-lg bg-slate-800 border border-slate-700
                             text-slate-200 placeholder-slate-600 px-2.5 py-2 resize-none
                             focus:outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500/30"
                />
              </div>
            </CardContent>
          </Card>
        ) : (
          <Card className="border-cyan-900/30 bg-slate-900/50 text-white">
            <CardContent className="p-5 text-center">
              <div className="h-12 w-12 mx-auto mb-3 rounded-full bg-cyan-500/10 flex items-center justify-center">
                <Info className="h-5 w-5 text-cyan-500/60" />
              </div>
              <p className="text-xs font-medium text-slate-300">Click any tooth</p>
              <p className="text-xs text-slate-500 mt-0.5">to view details and set conditions</p>
            </CardContent>
          </Card>
        )}

        {/* Legend */}
        <Card className="border-slate-800 bg-slate-900/60 text-white">
          <CardHeader className="pb-2">
            <CardTitle className="text-xs text-slate-400 flex items-center gap-1.5">
              <Layers className="h-3.5 w-3.5" /> Condition Legend
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5 pb-3">
            {(Object.entries(CONDITION_COLORS) as [ToothCondition, typeof CONDITION_COLORS[ToothCondition]][]).map(([key, val]) => {
              const count = teeth.filter(t => t.condition === key).length
              return (
                <div key={key} className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 rounded-full flex-shrink-0"
                      style={{ background: val.emissive, boxShadow: `0 0 4px ${val.emissive}` }}
                    />
                    <span className="text-xs text-slate-400">{val.label}</span>
                  </div>
                  <span className={cn(
                    'text-xs font-medium tabular-nums',
                    count > 0 ? 'text-slate-200' : 'text-slate-600'
                  )}>{count}</span>
                </div>
              )
            })}
          </CardContent>
        </Card>

        {/* Summary */}
        {conditionCounts.some(c => c.count > 0) && (
          <Card className="border-amber-900/30 bg-slate-900/60 text-white">
            <CardHeader className="pb-2">
              <CardTitle className="text-xs text-amber-400">Conditions Summary</CardTitle>
            </CardHeader>
            <CardContent className="pb-3 space-y-1.5">
              {conditionCounts.filter(c => c.count > 0).map(c => (
                <div key={c.condition} className="flex items-center justify-between">
                  <span className="text-xs text-slate-400">{c.label}</span>
                  <span
                    className="text-xs font-bold px-2 py-0.5 rounded-full"
                    style={{
                      background: c.color + '22',
                      color: c.color,
                      border: `1px solid ${c.color}44`,
                    }}
                  >
                    {c.count} tooth{c.count > 1 ? 'ies' : ''}
                  </span>
                </div>
              ))}
              <div className="pt-1 border-t border-slate-800 flex justify-between">
                <span className="text-xs text-slate-500">Total affected</span>
                <span className="text-xs font-bold text-white">
                  {teeth.filter(t => t.condition !== 'healthy').length} / 32
                </span>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Instructions */}
        <Card className="border-slate-800 bg-slate-900/40 text-white">
          <CardContent className="p-3 space-y-1.5">
            <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Controls</p>
            {[
              ['Left drag', 'Rotate jaw'],
              ['Right drag', 'Pan view'],
              ['Scroll', 'Zoom in/out'],
              ['Click tooth', 'Select & edit'],
            ].map(([key, val]) => (
              <div key={key} className="flex justify-between">
                <span className="text-[10px] text-cyan-600">{key}</span>
                <span className="text-[10px] text-slate-500">{val}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
