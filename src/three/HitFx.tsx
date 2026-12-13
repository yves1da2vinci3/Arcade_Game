import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useSim } from '../game/SimContext'
import { CHARACTERS } from '../game/characters'
import { STRIKE_COLORS } from '../game/config'

const MAX_SPARKS = 320
/** Ondes de choc des coups spéciaux (pool fixe). */
const SHOCKS = 4
const SHOCK_LIFE = 0.38
interface Shock {
  life: number
  p: THREE.Vector3
  size: number
}

interface Spark {
  p: THREE.Vector3
  v: THREE.Vector3
  life: number
  max: number
  color: THREE.Color
}

/**
 * Gerbes d'étincelles à chaque impact, et onde de choc colorée (anneau face caméra + anneau au sol)
 * pour les coups spéciaux et l'uppercut. Les onomatopées (« BAM ! »…) s'affichent sur les cartes
 * des joueurs du HUD (TvFight, src/game/hitWords.ts), pas sur le ring.
 */
export function HitFx() {
  const sim = useSim()
  const sparks = useMemo<Spark[]>(
    () => Array.from({ length: MAX_SPARKS }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, max: 1, color: new THREE.Color() })),
    [],
  )
  const cursor = useRef(0)
  const mesh = useRef<THREE.InstancedMesh>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const shocks = useMemo<Shock[]>(() => Array.from({ length: SHOCKS }, () => ({ life: 0, p: new THREE.Vector3(), size: 1 })), [])
  const shockNext = useRef(0)
  const shockMeshes = useRef<(THREE.Mesh | null)[]>([])
  const floorMeshes = useRef<(THREE.Mesh | null)[]>([])
  const shockMats = useMemo(
    () =>
      Array.from({ length: SHOCKS * 2 }, () => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide })),
    [],
  )

  useEffect(() => {
    const burst = (x: number, y: number, z: number, n: number, color: string, power: number) => {
      for (let i = 0; i < n; i++) {
        const s = sparks[cursor.current]
        cursor.current = (cursor.current + 1) % MAX_SPARKS
        s.p.set(x, y, z)
        s.v.set(Math.random() - 0.5, Math.random() * 0.8 + 0.1, Math.random() - 0.5).normalize().multiplyScalar(power * (0.4 + Math.random()))
        s.max = s.life = 0.35 + Math.random() * 0.35
        s.color.set(color).multiplyScalar(3 + Math.random() * 3)
      }
    }
    const shock = (x: number, y: number, z: number, color: string, size: number) => {
      const i = shockNext.current
      shockNext.current = (i + 1) % SHOCKS
      shocks[i].life = SHOCK_LIFE
      shocks[i].p.set(x, y, z)
      shocks[i].size = size
      shockMats[2 * i].color.set(color).multiplyScalar(3)
      shockMats[2 * i + 1].color.set(color).multiplyScalar(2)
    }
    return sim.on((e) => {
      if (e.type === 'hit' && !e.blocked) {
        if (e.move) shock(e.x, e.move === 'highKick' ? 1.75 : e.move === 'frontKick' ? 1.05 : 1.35, e.z, STRIKE_COLORS[e.move], e.strong ? 1.5 : 1.1)
        else if (e.strong) shock(e.x, 1.45, e.z, CHARACTERS[e.char].accent, 1.35)
      }
      if (e.type === 'hit') {
        if (e.blocked) {
          burst(e.x, 1.25, e.z, 10, '#9be8ff', 2.5)
        } else if (e.word) {
          burst(e.x, 1.4, e.z, e.strong ? 36 : 16, e.strong ? '#ffb45c' : '#ffd27a', e.strong ? 5 : 3.2)
        } else if (e.strong) {
          // Uppercut = spéciale du perso : étincelles à sa couleur
          const c = CHARACTERS[e.char]
          burst(e.x, 1.45, e.z, 46, c.accent, 6)
          burst(e.x, 1.45, e.z, 18, '#ffffff', 4)
        } else {
          burst(e.x, 1.3, e.z, 18, '#ffd27a', 3.5)
        }
      } else if (e.type === 'ko') {
        const f = sim.fighters[e.target]
        burst(f.x, 1.0, f.z, 60, '#ff4fd8', 5)
      } else if (e.type === 'bonusPick') {
        const f = sim.fighters[e.who]
        burst(f.x, 1.0, f.z, 40, e.bonus === 'gold' ? '#ffc233' : e.bonus === 'drink' ? '#3dff9a' : '#3fd0ff', 3)
      }
    })
  }, [sim, sparks, shocks, shockMats])

  useFrame(({ camera }, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    for (let i = 0; i < SHOCKS; i++) {
      const sh = shocks[i]
      const ring = shockMeshes.current[i]
      const floor = floorMeshes.current[i]
      if (!ring || !floor) continue
      sh.life = Math.max(0, sh.life - dt)
      const k = 1 - sh.life / SHOCK_LIFE
      const on = sh.life > 0
      ring.visible = floor.visible = on
      if (!on) continue
      const ease = 1 - Math.pow(1 - k, 3)
      ring.position.copy(sh.p)
      ring.lookAt(camera.position)
      ring.scale.setScalar(sh.size * (0.15 + ease * 1.1))
      floor.position.set(sh.p.x, 0.03, sh.p.z)
      floor.scale.setScalar(sh.size * (0.2 + ease * 1.6))
      shockMats[2 * i].opacity = (1 - k) * 0.95
      shockMats[2 * i + 1].opacity = (1 - k) * 0.7
    }
    const m = mesh.current
    if (!m) return
    for (let i = 0; i < MAX_SPARKS; i++) {
      const s = sparks[i]
      if (s.life > 0) {
        s.life -= dt
        s.v.y -= 9 * dt
        s.p.addScaledVector(s.v, dt)
        if (s.p.y < 0.03) {
          s.p.y = 0.03
          s.v.y *= -0.3
          s.v.x *= 0.6
          s.v.z *= 0.6
        }
      }
      const k = Math.max(0, s.life / s.max)
      dummy.position.copy(s.p)
      dummy.scale.setScalar(k > 0 ? 0.02 + k * 0.035 : 0)
      dummy.updateMatrix()
      m.setMatrixAt(i, dummy.matrix)
      m.setColorAt(i, s.color)
    }
    m.instanceMatrix.needsUpdate = true
    if (m.instanceColor) m.instanceColor.needsUpdate = true
  })

  return (
    <group>
      <instancedMesh ref={mesh} args={[undefined, undefined, MAX_SPARKS]} frustumCulled={false}>
        <sphereGeometry args={[1, 6, 4]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      {shocks.map((_, i) => (
        <group key={i}>
          <mesh ref={(el) => void (shockMeshes.current[i] = el)} material={shockMats[2 * i]} visible={false} frustumCulled={false}>
            <ringGeometry args={[0.78, 1, 48]} />
          </mesh>
          <mesh ref={(el) => void (floorMeshes.current[i] = el)} material={shockMats[2 * i + 1]} rotation-x={-Math.PI / 2} visible={false} frustumCulled={false}>
            <ringGeometry args={[0.85, 1, 48]} />
          </mesh>
        </group>
      ))}
    </group>
  )
}
