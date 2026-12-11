import { Suspense, useRef, useState, useEffect, Component, ReactNode } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls, Html, Float } from '@react-three/drei'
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
          <p className="text-sm">WebGL error: {this.state.error}</p>
          <button
            className="text-xs border border-cyan-500/30 px-3 py-1.5 rounded-lg hover:bg-cyan-500/10"
            onClick={() => this.setState({ hasError: false, error: '' })}
          >
            Retry
          </button>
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
  healthy:    { color: '#ddeef5', emissive: '#004466', label: 'Healthy' },
  cavity:     { color: '#6b0000', emissive: '#cc1100', label: 'Cavity' },
  filling:    { color: '#8a7040', emissive: '#cc8800', label: 'Filling' },
  crown:      { color: '#b8960c', emissive: '#ddaa00', label: 'Crown' },
  missing:    { color: '#111122', emissive: '#440044', label: 'Missing' },
  root_canal: { color: '#3a0060', emissive: '#8800cc', label: 'Root Canal' },
  extraction: { color: '#222222', emissive: '#cc3300', label: 'Needs Extraction' },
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
    ...[11,12,13,14,15,16,17,18],
    ...[21,22,23,24,25,26,27,28],
    ...[31,32,33,34,35,36,37,38],
    ...[41,42,43,44,45,46,47,48],
  ].map(n => ({ number: n, name: TOOTH_NAMES[n] ?? 'Tooth', condition: 'healthy' as ToothCondition, notes: '' }))
}

// ── Ambient particles (pure Three.js, no shader magic) ────────────────────────
function Particles() {
  const ref = useRef<THREE.Points>(null)
  const positions = new Float32Array(200 * 3)
  for (let i = 0; i < 200; i++) {
    positions[i * 3]     = (Math.random() - 0.5) * 14
    positions[i * 3 + 1] = (Math.random() - 0.5) * 10
    positions[i * 3 + 2] = (Math.random() - 0.5) * 14
  }
  useFrame((_, delta) => {
    if (ref.current) ref.current.rotation.y += delta * 0.04
  })
  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.06} color="#00e5ff" transparent opacity={0.5} sizeAttenuation />
    </points>
  )
}

// ── Single tooth ──────────────────────────────────────────────────────────────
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
  const d = toothNumber % 10  // digit

  // Crown shape
  const crownGeo = [6,7,8].includes(d)
    ? new THREE.BoxGeometry(0.82, 0.9, 0.62)
    : d === 3
    ? new THREE.ConeGeometry(0.22, 1.1, 7)
    : d === 4 || d === 5
    ? new THREE.CylinderGeometry(0.24, 0.2, 0.9, 7)
    : new THREE.CylinderGeometry(0.2, 0.17, 0.85, 7)

  // Root shape
  const rootGeo = new THREE.CylinderGeometry(
    [6,7,8].includes(d) ? 0.18 : 0.13,
    0.08,
    [6,7,8].includes(d) ? 0.9 : 0.75,
    6
  )

  const scale = active ? 1.1 : 1.0

  useFrame((_, delta) => {
    if (ref.current && active) {
      ref.current.rotation.y += delta * 0.6
    } else if (ref.current && ref.current.rotation.y !== 0) {
      ref.current.rotation.y *= 0.9
    }
  })

  return (
    <group position={position} ref={ref} scale={scale}>
      {/* Crown */}
      <mesh
        geometry={crownGeo}
        position={[0, [6,7,8].includes(d) ? 0.45 : 0.52, 0]}
        onClick={e => { e.stopPropagation(); onSelect() }}
        onPointerOver={e => { e.stopPropagation(); onHover(true) }}
        onPointerOut={() => onHover(false)}
        castShadow
      >
        <meshStandardMaterial
          color={color}
          emissive={new THREE.Color(emissive)}
          emissiveIntensity={active ? 0.9 : 0.25}
          roughness={0.25}
          metalness={0.05}
          transparent={condition === 'missing'}
          opacity={condition === 'missing' ? 0.12 : 1}
        />
      </mesh>

      {/* Root */}
      {condition !== 'missing' && (
        <mesh
          geometry={rootGeo}
          position={[0, isUpper ? -0.42 : 0.42, 0]}
          castShadow
        >
          <meshStandardMaterial
            color="#f0ddd0"
            emissive={new THREE.Color(emissive)}
            emissiveIntensity={active ? 0.3 : 0.05}
            roughness={0.6}
            metalness={0}
          />
        </mesh>
      )}

      {/* Glow ring when selected */}
      {active && (
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0.3, 0]}>
          <torusGeometry args={[0.45, 0.025, 6, 24]} />
          <meshBasicMaterial color={emissive} transparent opacity={0.85} />
        </mesh>
      )}

      {/* Tooth number */}
      <Html
        position={[0, isUpper ? 1.6 : -1.6, 0]}
        center
        distanceFactor={14}
        style={{ pointerEvents: 'none' }}
      >
        <div className={cn(
          'text-[9px] font-bold px-1 py-0.5 rounded select-none transition-all whitespace-nowrap',
          active ? 'text-cyan-200 bg-black/90' : 'text-slate-500 bg-black/50'
        )}>
          {toothNumber}
        </div>
      </Html>
    </group>
  )
}

// ── Jaw arch ──────────────────────────────────────────────────────────────────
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
  const positions: [number, number, number][] = teeth.map((_, i) => {
    const t = i / (teeth.length - 1)         // 0 → 1

    // Simple horizontal spread with gentle arc
    const xPos = -3.2 + t * 6.4
    const zPos = -Math.sin(t * Math.PI) * 1.8 + 0.9
    return [xPos, 0, zPos]
  })

  return (
    <group>
      {/* Gum */}
      <mesh position={[0, isUpper ? -0.1 : 0.1, 0.2]}>
        <torusGeometry args={[3.0, 0.3, 6, 28, Math.PI]} />
        <meshStandardMaterial color="#c04060" emissive="#660022" emissiveIntensity={0.15} roughness={0.9} />
      </mesh>

      {teeth.map((tooth, i) => (
        <ToothMesh
          key={tooth.number}
          position={positions[i]}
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

// ── Camera distance control ───────────────────────────────────────────────────
function CameraDistance({ dist }: { dist: number }) {
  const { camera } = useThree()
  useEffect(() => {
    const len = camera.position.length()
    if (Math.abs(len - dist) > 0.1) camera.position.setLength(dist)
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
  const upper = teeth.filter(t => t.number >= 11 && t.number <= 28)
  const lower = teeth.filter(t => t.number >= 31 && t.number <= 48)

  return (
    <>
      <color attach="background" args={['#030b1a']} />
      <ambientLight intensity={0.4} color="#112233" />
      <directionalLight position={[0, 8, 5]} intensity={2.5} color="#ffffff" castShadow />
      <pointLight position={[-4, 3, 3]} intensity={1.5} color="#0088ff" />
      <pointLight position={[4, 3, 3]} intensity={1.5} color="#00ccff" />
      <pointLight position={[0, -4, 2]} intensity={1.0} color="#0044aa" />

      <Particles />

      <Float speed={0.6} rotationIntensity={0.04} floatIntensity={0.08}>
        <group scale={flipped ? [-1, 1, 1] : [1, 1, 1]}>
          {/* Upper jaw */}
          <group position={[0, 1.3, 0]}>
            <JawArch
              teeth={upper}
              selectedTooth={selectedTooth}
              hoveredTooth={hoveredTooth}
              onSelect={onSelect}
              onHover={onHover}
              isUpper
            />
          </group>

          {/* Lower jaw */}
          <group position={[0, -1.3, 0]} rotation={[0, Math.PI, 0]}>
            <JawArch
              teeth={lower}
              selectedTooth={selectedTooth}
              hoveredTooth={hoveredTooth}
              onSelect={onSelect}
              onHover={onHover}
              isUpper={false}
            />
          </group>

          {/* Midline */}
          <mesh>
            <boxGeometry args={[0.015, 3, 0.015]} />
            <meshBasicMaterial color="#00ffff" transparent opacity={0.25} />
          </mesh>
        </group>
      </Float>
    </>
  )
}

// ── Main page ─────────────────────────────────────────────────────────────────
export function DentalChartPage() {
  const [teeth, setTeeth] = useState<ToothData[]>(initTeeth)
  const [selectedTooth, setSelectedTooth] = useState<number | null>(null)
  const [hoveredTooth, setHoveredTooth] = useState<number | null>(null)
  const [camDist, setCamDist] = useState(14)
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
          <span className="text-xs font-semibold text-cyan-300 tracking-widest uppercase">
            3D Dental Chart · FDI
          </span>
        </div>

        {/* Affected count */}
        <div className="absolute top-3 right-3 z-10 text-xs text-cyan-500/70 bg-black/60 px-2.5 py-1.5 rounded-xl border border-cyan-900/30">
          {teeth.filter(t => t.condition !== 'healthy').length} conditions recorded
        </div>

        {/* Controls */}
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 flex items-center gap-2">
          <div className="flex items-center gap-1 bg-black/70 backdrop-blur rounded-full px-3 py-2 border border-cyan-500/20">
            <button onClick={() => setCamDist(d => Math.max(6, d - 2))} className="p-1.5 rounded-full hover:bg-cyan-500/20 text-cyan-400 transition-colors" title="Zoom In">
              <ZoomIn className="h-4 w-4" />
            </button>
            <button onClick={() => setCamDist(d => Math.min(24, d + 2))} className="p-1.5 rounded-full hover:bg-cyan-500/20 text-cyan-400 transition-colors" title="Zoom Out">
              <ZoomOut className="h-4 w-4" />
            </button>
            <div className="w-px h-5 bg-cyan-900/60 mx-1" />
            <button
              onClick={() => setFlipped(f => !f)}
              className={cn('p-1.5 rounded-full hover:bg-cyan-500/20 transition-colors', flipped ? 'text-cyan-200 bg-cyan-500/20' : 'text-cyan-500')}
              title="Flip"
            >
              <FlipHorizontal className="h-4 w-4" />
            </button>
            <button
              onClick={() => { setTeeth(initTeeth()); setSelectedTooth(null) }}
              className="p-1.5 rounded-full hover:bg-red-500/20 text-cyan-500 hover:text-red-400 transition-colors"
              title="Reset"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>
          <span className="text-[10px] text-cyan-600/50 bg-black/50 px-2 py-1 rounded-full">Drag · Scroll · Click</span>
        </div>

        <CanvasErrorBoundary>
          <Canvas
            camera={{ position: [0, 2, camDist], fov: 42 }}
            shadows={false}
            gl={{ antialias: true }}
            style={{ background: '#030b1a' }}
          >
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
            <OrbitControls
              enableDamping
              dampingFactor={0.08}
              minDistance={5}
              maxDistance={28}
              enablePan
              enableZoom
              enableRotate
            />
          </Canvas>
        </CanvasErrorBoundary>
      </div>

      {/* Right panel */}
      <div className="w-72 flex flex-col gap-3 overflow-y-auto">

        {/* Selected tooth */}
        {selected ? (
          <Card className="border-cyan-500/30 bg-slate-900 text-white">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm text-cyan-300 flex items-center gap-2">
                  <span
                    className="h-3 w-3 rounded-full"
                    style={{ background: CONDITIONS[selected.condition].emissive, boxShadow: `0 0 6px ${CONDITIONS[selected.condition].emissive}` }}
                  />
                  Tooth #{selected.number}
                </CardTitle>
                <Badge style={{
                  background: CONDITIONS[selected.condition].emissive + '33',
                  color: CONDITIONS[selected.condition].emissive,
                  border: `1px solid ${CONDITIONS[selected.condition].emissive}66`,
                  fontSize: '10px',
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
                    <button
                      key={key}
                      onClick={() => setCondition(key)}
                      className={cn(
                        'text-[10px] px-2 py-1.5 rounded-lg border transition-all text-left',
                        selected.condition === key
                          ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-200'
                          : 'border-slate-700 bg-slate-800/60 text-slate-400 hover:border-slate-500'
                      )}
                    >
                      <span className="inline-block h-2 w-2 rounded-full mr-1.5" style={{ background: val.emissive }} />
                      {val.label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <p className="text-xs text-slate-500 mb-1 font-medium uppercase tracking-wider">Notes</p>
                <textarea
                  value={selected.notes}
                  onChange={e => setNotes(e.target.value)}
                  placeholder="Clinical notes…"
                  rows={3}
                  className="w-full text-xs rounded-lg bg-slate-800 border border-slate-700 text-slate-200 placeholder-slate-600 px-2.5 py-2 resize-none focus:outline-none focus:border-cyan-500/60"
                />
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
                  <span className={cn('text-xs font-medium tabular-nums', count > 0 ? 'text-white' : 'text-slate-700')}>
                    {count}
                  </span>
                </div>
              )
            })}
            <div className="pt-1.5 border-t border-slate-800 flex justify-between">
              <span className="text-xs text-slate-500">Total affected</span>
              <span className="text-xs font-bold text-white">{teeth.filter(t => t.condition !== 'healthy').length} / 32</span>
            </div>
          </CardContent>
        </Card>

        {/* Controls guide */}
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
