import { Suspense, useRef, useState, useEffect, Component, ReactNode } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls, Html } from '@react-three/drei'
import * as THREE from 'three'
import { ZoomIn, ZoomOut, RotateCcw, FlipHorizontal, Info, Layers } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

// ── Error boundary ────────────────────────────────────────────────────────────
class CanvasErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; error: string }
> {
  constructor(props: { children: ReactNode }) {
    super(props)
    this.state = { hasError: false, error: '' }
  }
  static getDerivedStateFromError(e: Error) {
    return { hasError: true, error: e.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-col items-center justify-center h-full text-cyan-400 gap-3">
          <p className="text-sm">WebGL error — please refresh the page</p>
          <button className="text-xs border border-cyan-500/30 px-3 py-1.5 rounded-lg hover:bg-cyan-500/10"
            onClick={() => this.setState({ hasError: false, error: '' })}>Retry</button>
        </div>
      )
    }
    return this.props.children
  }
}

// ── Types ─────────────────────────────────────────────────────────────────────
type ToothCondition = 'healthy' | 'cavity' | 'filling' | 'crown' | 'missing' | 'root_canal' | 'extraction'

interface ToothData {
  number: number
  name: string
  condition: ToothCondition
  notes: string
}

const CONDITIONS: Record<ToothCondition, { color: string; emissive: string; label: string }> = {
  healthy:    { color: '#f0f4f8', emissive: '#005577', label: 'Healthy' },
  cavity:     { color: '#7a1010', emissive: '#ff2200', label: 'Cavity' },
  filling:    { color: '#8a7040', emissive: '#ddaa00', label: 'Filling' },
  crown:      { color: '#c8a200', emissive: '#ffcc00', label: 'Crown' },
  missing:    { color: '#0a0a1a', emissive: '#8800ff', label: 'Missing' },
  root_canal: { color: '#3a0060', emissive: '#9900ff', label: 'Root Canal' },
  extraction: { color: '#1a1a1a', emissive: '#ff4400', label: 'Needs Extraction' },
}

const TOOTH_NAMES: Record<number, string> = {
  11:'Central Incisor',12:'Lateral Incisor',13:'Canine',14:'1st Premolar',
  15:'2nd Premolar',16:'1st Molar',17:'2nd Molar',18:'Wisdom',
  21:'Central Incisor',22:'Lateral Incisor',23:'Canine',24:'1st Premolar',
  25:'2nd Premolar',26:'1st Molar',27:'2nd Molar',28:'Wisdom',
  31:'Central Incisor',32:'Lateral Incisor',33:'Canine',34:'1st Premolar',
  35:'2nd Premolar',36:'1st Molar',37:'2nd Molar',38:'Wisdom',
  41:'Central Incisor',42:'Lateral Incisor',43:'Canine',44:'1st Premolar',
  45:'2nd Premolar',46:'1st Molar',47:'2nd Molar',48:'Wisdom',
}

function initTeeth(): ToothData[] {
  return [
    ...[18,17,16,15,14,13,12,11], // upper right → left
    ...[21,22,23,24,25,26,27,28], // upper left → right
    ...[31,32,33,34,35,36,37,38], // lower left → right  (mirrors upper left)
    ...[41,42,43,44,45,46,47,48], // lower right → left (mirrors upper right)
  ].map(n => ({ number: n, name: TOOTH_NAMES[n] ?? 'Tooth', condition: 'healthy' as ToothCondition, notes: '' }))
}

// ── Generate arch positions (proper U-shape) ──────────────────────────────────
// rx = arch width, rz = arch depth. i=0 is the rightmost tooth.
function archPositions(count: number, rx: number, rz: number): [number, number, number][] {
  return Array.from({ length: count }, (_, i) => {
    // Map i from 0..count-1 to angle 0..π (right to left)
    const t     = i / (count - 1)
    const angle = t * Math.PI
    const x     = Math.cos(angle) * rx        // -rx to +rx
    const z     = -Math.sin(angle) * rz + rz  // 0 at ends, rz at centre-front
    return [x, 0, z] as [number, number, number]
  })
}

// ── Ambient particles ─────────────────────────────────────────────────────────
function Particles() {
  const ref = useRef<THREE.Points>(null)
  const positions = new Float32Array(300 * 3)
  for (let i = 0; i < 300; i++) {
    positions[i * 3]     = (Math.random() - 0.5) * 18
    positions[i * 3 + 1] = (Math.random() - 0.5) * 12
    positions[i * 3 + 2] = (Math.random() - 0.5) * 18
  }
  useFrame((_, d) => { if (ref.current) ref.current.rotation.y += d * 0.03 })
  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.05} color="#00e5ff" transparent opacity={0.4} sizeAttenuation />
    </points>
  )
}

// ── Single tooth mesh ─────────────────────────────────────────────────────────
function ToothMesh({
  position, toothNumber, condition, isSelected, isHovered, onSelect, onHover, isUpper,
}: {
  position: [number, number, number]
  toothNumber: number
  condition: ToothCondition
  isSelected: boolean
  isHovered: boolean
  onSelect: () => void
  onHover: (h: boolean) => void
  isUpper: boolean
}) {
  const ref = useRef<THREE.Group>(null)
  const { color, emissive } = CONDITIONS[condition]
  const active = isSelected || isHovered
  const d = toothNumber % 10

  // Crown height and shape by tooth type
  const isMolar    = d >= 6
  const isPremolar = d === 4 || d === 5
  const isCanine   = d === 3
  const crownH     = isMolar ? 0.75 : isPremolar ? 0.70 : isCanine ? 0.85 : 0.65
  const crownW     = isMolar ? 0.75 : isPremolar ? 0.52 : isCanine ? 0.42 : 0.38
  const rootH      = isMolar ? 0.65 : 0.70

  // Crown geometry
  const crownGeo = isMolar
    ? new THREE.BoxGeometry(crownW, crownH, crownW * 0.85)
    : isPremolar
    ? new THREE.CylinderGeometry(crownW * 0.5, crownW * 0.42, crownH, 8)
    : isCanine
    ? new THREE.ConeGeometry(crownW * 0.48, crownH, 8)
    : new THREE.CylinderGeometry(crownW * 0.5, crownW * 0.42, crownH, 8)

  const rootGeo = new THREE.CylinderGeometry(
    isMolar ? 0.14 : 0.10, 0.06, rootH, 6
  )

  // Crown sits above gum line; root goes below
  const crownY = crownH / 2
  const rootY  = isUpper ? -(rootH / 2) : (rootH / 2)

  useFrame((_, delta) => {
    if (!ref.current) return
    if (active) {
      ref.current.rotation.y += delta * 0.8
    } else if (Math.abs(ref.current.rotation.y) > 0.01) {
      ref.current.rotation.y *= 0.85
    }
  })

  const scale = active ? 1.12 : 1.0

  return (
    <group position={position} ref={ref} scale={scale}>
      {/* Crown */}
      <mesh
        geometry={crownGeo}
        position={[0, crownY, 0]}
        onClick={e => { e.stopPropagation(); onSelect() }}
        onPointerOver={e => { e.stopPropagation(); onHover(true) }}
        onPointerOut={() => onHover(false)}
        castShadow
      >
        <meshStandardMaterial
          color={color}
          emissive={new THREE.Color(emissive)}
          emissiveIntensity={active ? 1.0 : 0.2}
          roughness={0.2}
          metalness={0.05}
          transparent={condition === 'missing'}
          opacity={condition === 'missing' ? 0.08 : 1}
        />
      </mesh>

      {/* Root */}
      {condition !== 'missing' && (
        <mesh geometry={rootGeo} position={[0, rootY, 0]}>
          <meshStandardMaterial
            color="#f5e6d8"
            emissive={new THREE.Color(emissive)}
            emissiveIntensity={active ? 0.2 : 0.03}
            roughness={0.7}
          />
        </mesh>
      )}

      {/* Selection ring */}
      {active && (
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, crownY, 0]}>
          <torusGeometry args={[0.42, 0.022, 6, 24]} />
          <meshBasicMaterial color={emissive} transparent opacity={0.9} />
        </mesh>
      )}

      {/* Number label */}
      <Html
        position={[0, isUpper ? crownH + 0.65 : -(crownH + 0.65), 0]}
        center distanceFactor={13}
        style={{ pointerEvents: 'none' }}
      >
        <div className={cn(
          'text-[9px] font-bold px-1 rounded select-none whitespace-nowrap',
          active ? 'text-cyan-200 bg-black/90' : 'text-slate-500 bg-black/40'
        )}>
          {toothNumber}
        </div>
      </Html>
    </group>
  )
}

// ── Gum arch (U-shaped tube) ─────────────────────────────────────────────────
function GumArch({ isUpper }: { isUpper: boolean }) {
  // Build a smooth U-shaped curve for the gum
  const pts = Array.from({ length: 32 }, (_, i) => {
    const t     = i / 31
    const angle = t * Math.PI
    const x     = Math.cos(angle) * 2.95
    const z     = -Math.sin(angle) * 1.75 + 1.75
    return new THREE.Vector3(x, 0, z)
  })
  const curve  = new THREE.CatmullRomCurve3(pts)
  const tubeGeo = new THREE.TubeGeometry(curve, 48, 0.28, 8, false)

  return (
    <mesh geometry={tubeGeo}>
      <meshStandardMaterial
        color={isUpper ? '#be3a5a' : '#c04060'}
        emissive="#550020"
        emissiveIntensity={0.1}
        roughness={0.85}
      />
    </mesh>
  )
}

// ── Jaw group (upper or lower) ────────────────────────────────────────────────
function Jaw({
  teeth, selectedTooth, hoveredTooth, onSelect, onHover, isUpper,
}: {
  teeth: ToothData[]
  selectedTooth: number | null
  hoveredTooth: number | null
  onSelect: (n: number) => void
  onHover: (n: number | null) => void
  isUpper: boolean
}) {
  // 16 teeth total per jaw (8 per quadrant), arch spanning ±2.95 in X, 1.75 depth in Z
  const pos = archPositions(16, 2.95, 1.75)

  return (
    <group>
      <GumArch isUpper={isUpper} />
      {teeth.map((tooth, i) => (
        <ToothMesh
          key={tooth.number}
          position={pos[i]}
          toothNumber={tooth.number}
          condition={tooth.condition}
          isSelected={selectedTooth === tooth.number}
          isHovered={hoveredTooth === tooth.number}
          onSelect={() => onSelect(tooth.number)}
          onHover={h => onHover(h ? tooth.number : null)}
          isUpper={isUpper}
        />
      ))}
    </group>
  )
}

// ── Camera distance ───────────────────────────────────────────────────────────
function CameraDistance({ dist }: { dist: number }) {
  const { camera } = useThree()
  useEffect(() => {
    if (Math.abs(camera.position.length() - dist) > 0.5) camera.position.setLength(dist)
  }, [dist, camera])
  return null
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
  // Upper jaw: teeth 11-28 in FDI order (right→left): 18,17..11,21,22..28
  const upper = teeth.filter(t => t.number >= 11 && t.number <= 28)
    .sort((a, b) => {
      const orderU = [18,17,16,15,14,13,12,11,21,22,23,24,25,26,27,28]
      return orderU.indexOf(a.number) - orderU.indexOf(b.number)
    })

  // Lower jaw: teeth 31-48 in FDI order: 48,47..41,31,32..38  (mirrors upper)
  const lower = teeth.filter(t => t.number >= 31 && t.number <= 48)
    .sort((a, b) => {
      const orderL = [48,47,46,45,44,43,42,41,31,32,33,34,35,36,37,38]
      return orderL.indexOf(a.number) - orderL.indexOf(b.number)
    })

  return (
    <>
      <color attach="background" args={['#030b1a']} />
      <ambientLight intensity={0.35} color="#0d1f33" />
      <directionalLight position={[0, 10, 6]} intensity={2.5} color="#ffffff" />
      <pointLight position={[-5, 4, 4]} intensity={1.2} color="#0088ff" />
      <pointLight position={[5, 4, 4]} intensity={1.2} color="#00ccff" />
      <pointLight position={[0, -4, 3]} intensity={0.8} color="#0044aa" />

      <Particles />

      <group scale={flipped ? [-1, 1, 1] : [1, 1, 1]}>
        {/* Upper jaw — sits above, teeth point downward */}
        <group position={[0, 1.4, 0]} rotation={[0, 0, 0]}>
          <Jaw
            teeth={upper}
            selectedTooth={selectedTooth}
            hoveredTooth={hoveredTooth}
            onSelect={onSelect}
            onHover={onHover}
            isUpper
          />
        </group>

        {/* Lower jaw — sits below, mirrored, teeth point upward */}
        <group position={[0, -1.4, 0]} rotation={[0, 0, Math.PI]}>
          <Jaw
            teeth={lower}
            selectedTooth={selectedTooth}
            hoveredTooth={hoveredTooth}
            onSelect={onSelect}
            onHover={onHover}
            isUpper={false}
          />
        </group>

        {/* Midline indicator */}
        <mesh position={[0, 0, 1.75]}>
          <boxGeometry args={[0.012, 3, 0.012]} />
          <meshBasicMaterial color="#00ffff" transparent opacity={0.2} />
        </mesh>
      </group>
    </>
  )
}

// ── Page ──────────────────────────────────────────────────────────────────────
export function DentalChartPage() {
  const [teeth, setTeeth] = useState<ToothData[]>(initTeeth)
  const [selectedTooth, setSelectedTooth] = useState<number | null>(null)
  const [hoveredTooth, setHoveredTooth] = useState<number | null>(null)
  const [camDist, setCamDist] = useState(13)
  const [flipped, setFlipped] = useState(false)

  const selected = selectedTooth ? teeth.find(t => t.number === selectedTooth) : null

  function setCondition(condition: ToothCondition) {
    if (!selectedTooth) return
    setTeeth(prev => prev.map(t => t.number === selectedTooth ? { ...t, condition } : t))
  }

  function setNotes(notes: string) {
    if (!selectedTooth) return
    setTeeth(prev => prev.map(t => t.number === selectedTooth ? { ...t, notes } : t))
  }

  return (
    <div className="h-[calc(100vh-4rem)] flex gap-4 animate-fade-in">

      {/* Canvas */}
      <div className="flex-1 relative rounded-2xl overflow-hidden border border-cyan-900/40">

        {/* Top badge */}
        <div className="absolute top-3 left-3 z-10 flex items-center gap-2 bg-black/70 backdrop-blur rounded-xl px-3 py-1.5 border border-cyan-500/20">
          <div className="h-2 w-2 rounded-full bg-cyan-400 animate-pulse" />
          <span className="text-xs font-semibold text-cyan-300 tracking-widest uppercase">3D Dental Chart · FDI</span>
        </div>

        <div className="absolute top-3 right-3 z-10 text-xs text-cyan-500/60 bg-black/60 px-2.5 py-1.5 rounded-xl border border-cyan-900/30">
          {teeth.filter(t => t.condition !== 'healthy').length} conditions
        </div>

        {/* Controls */}
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 flex items-center gap-2">
          <div className="flex items-center gap-1 bg-black/70 backdrop-blur rounded-full px-3 py-2 border border-cyan-500/20">
            <button onClick={() => setCamDist(d => Math.max(6, d - 2))} className="p-1.5 rounded-full hover:bg-cyan-500/20 text-cyan-400 transition-colors">
              <ZoomIn className="h-4 w-4" />
            </button>
            <button onClick={() => setCamDist(d => Math.min(24, d + 2))} className="p-1.5 rounded-full hover:bg-cyan-500/20 text-cyan-400 transition-colors">
              <ZoomOut className="h-4 w-4" />
            </button>
            <div className="w-px h-5 bg-cyan-900/60 mx-1" />
            <button onClick={() => setFlipped(f => !f)} className={cn('p-1.5 rounded-full hover:bg-cyan-500/20 transition-colors', flipped ? 'text-cyan-200 bg-cyan-500/20' : 'text-cyan-500')}>
              <FlipHorizontal className="h-4 w-4" />
            </button>
            <button onClick={() => { setTeeth(initTeeth()); setSelectedTooth(null) }} className="p-1.5 rounded-full hover:bg-red-500/20 text-cyan-500 hover:text-red-400 transition-colors">
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>
          <span className="text-[10px] text-cyan-600/50 bg-black/50 px-2 py-1 rounded-full">Drag · Scroll · Click tooth</span>
        </div>

        <CanvasErrorBoundary>
          <Canvas camera={{ position: [0, 3, camDist], fov: 42 }} shadows={false} style={{ background: '#030b1a' }}>
            <CameraDistance dist={camDist} />
            <Suspense fallback={null}>
              <Scene
                teeth={teeth}
                selectedTooth={selectedTooth}
                hoveredTooth={hoveredTooth}
                onSelect={n => setSelectedTooth(prev => prev === n ? null : n)}
                onHover={setHoveredTooth}
                flipped={flipped}
              />
            </Suspense>
            <OrbitControls enableDamping dampingFactor={0.08} minDistance={5} maxDistance={28} enablePan enableZoom enableRotate />
          </Canvas>
        </CanvasErrorBoundary>
      </div>

      {/* Right panel */}
      <div className="w-72 flex flex-col gap-3 overflow-y-auto">

        {selected ? (
          <Card className="border-cyan-500/30 bg-slate-900 text-white">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm text-cyan-300 flex items-center gap-2">
                  <span className="h-3 w-3 rounded-full" style={{ background: CONDITIONS[selected.condition].emissive, boxShadow: `0 0 6px ${CONDITIONS[selected.condition].emissive}` }} />
                  Tooth #{selected.number}
                </CardTitle>
                <Badge style={{ background: CONDITIONS[selected.condition].emissive + '33', color: CONDITIONS[selected.condition].emissive, border: `1px solid ${CONDITIONS[selected.condition].emissive}66`, fontSize: '10px' }}>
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
                      className={cn('text-[10px] px-2 py-1.5 rounded-lg border transition-all text-left',
                        selected.condition === key ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-200' : 'border-slate-700 bg-slate-800/60 text-slate-400 hover:border-slate-500'
                      )}>
                      <span className="inline-block h-2 w-2 rounded-full mr-1.5" style={{ background: val.emissive }} />
                      {val.label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <p className="text-xs text-slate-500 mb-1 font-medium uppercase tracking-wider">Notes</p>
                <textarea value={selected.notes} onChange={e => setNotes(e.target.value)}
                  placeholder="Clinical notes…" rows={3}
                  className="w-full text-xs rounded-lg bg-slate-800 border border-slate-700 text-slate-200 placeholder-slate-600 px-2.5 py-2 resize-none focus:outline-none focus:border-cyan-500/60" />
              </div>
            </CardContent>
          </Card>
        ) : (
          <Card className="border-slate-800 bg-slate-900/60 text-white">
            <CardContent className="p-6 text-center">
              <div className="h-12 w-12 mx-auto mb-3 rounded-full bg-cyan-500/10 flex items-center justify-center">
                <Info className="h-5 w-5 text-cyan-500/50" />
              </div>
              <p className="text-xs font-medium text-slate-300">Click any tooth</p>
              <p className="text-xs text-slate-500 mt-0.5">to select and set conditions</p>
            </CardContent>
          </Card>
        )}

        {/* Legend */}
        <Card className="border-slate-800 bg-slate-900/60 text-white">
          <CardHeader className="pb-1">
            <CardTitle className="text-xs text-slate-500 flex items-center gap-1.5 uppercase tracking-wider">
              <Layers className="h-3.5 w-3.5" /> Legend
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5 pb-3">
            {(Object.entries(CONDITIONS) as [ToothCondition, typeof CONDITIONS[ToothCondition]][]).map(([key, val]) => {
              const count = teeth.filter(t => t.condition === key).length
              return (
                <div key={key} className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: val.emissive, boxShadow: `0 0 4px ${val.emissive}` }} />
                    <span className="text-xs text-slate-400">{val.label}</span>
                  </div>
                  <span className={cn('text-xs font-medium tabular-nums', count > 0 ? 'text-white' : 'text-slate-700')}>{count}</span>
                </div>
              )
            })}
            <div className="pt-1.5 border-t border-slate-800 flex justify-between">
              <span className="text-xs text-slate-500">Total affected</span>
              <span className="text-xs font-bold text-white">{teeth.filter(t => t.condition !== 'healthy').length} / 32</span>
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-800 bg-slate-900/40 text-white">
          <CardContent className="p-3 space-y-1.5">
            <p className="text-[10px] font-semibold text-slate-600 uppercase tracking-wider">Controls</p>
            {[['Left drag','Rotate jaw'],['Right drag','Pan'],['Scroll','Zoom'],['Click tooth','Select']].map(([k,v]) => (
              <div key={k} className="flex justify-between">
                <span className="text-[10px] text-cyan-600">{k}</span>
                <span className="text-[10px] text-slate-500">{v}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
