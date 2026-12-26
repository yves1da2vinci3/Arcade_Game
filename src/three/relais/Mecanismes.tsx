/** Tout ce qui bouge dans le décor : ponts, planches, portes, manivelle, levier, dalles, poulie, blocs piégés, gong, orbes. */
import { useMemo, useRef, type ReactNode } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { R } from '../../game/relais/config'
import { hauteur, ile, sectionDe, SECTIONS, SOLIDS } from '../../game/relais/level'
import type { RelaisSim, Solid } from '../../game/relais/sim'
import { cap, monde } from './chemin'
import { dessus, type SolidDef } from '../../game/relais/terrain'
import { Chute } from './Eau'
import { matiere } from './materiaux'
import { Essaim, Piece } from './Pieces'
import { crankPhase, leverAngle, TREUIL, treuilAngle, type RelaisFx } from './scene'
import { THEMES } from './themes'

/** Groupe tenu par une fonction appelée à chaque image. */
function Mobile({ at, children }: { at: (g: THREE.Group, t: number, dt: number) => void; children: ReactNode }) {
  const ref = useRef<THREE.Group>(null)
  useFrame(({ clock }, dt) => ref.current && at(ref.current, clock.elapsedTime, Math.min(dt, 0.05)))
  return <group ref={ref}>{children}</group>
}
/** Repère du parcours à l'abscisse x : dedans, on place tout à plat, le virage vient d'ici. */
function Virage({ x, children }: { x: number; children: ReactNode }) {
  const p = monde(x, 0, 0)
  return (
    <group position={[p.x, 0, p.z]} rotation-y={cap(x)}>
      <group position-x={-x}>{children}</group>
    </group>
  )
}
const ease = (from: number, to: number, dt: number, k = 10) => from + (to - from) * (1 - Math.exp(-dt * k))
const tremble = (t: number, a: number) => Math.sin(t * 71) * a

/** Mécanismes de toutes les sections du niveau ; seule l'île en cours est affichée. */
export function Mecanismes({ sim, fx }: { sim: RelaisSim; fx: RelaisFx }) {
  const list = useMemo(() => SECTIONS.map((_, k) => k).filter((k) => sim.rangs.some((o) => ile(o) === ile(k))), [sim])
  return (
    <>
      {list.map((k) => (
        <Mobile key={k} at={(g) => void (g.visible = ile(sim.section) === ile(k))}>
          <DeSection sim={sim} fx={fx} k={k} />
        </Mobile>
      ))}
    </>
  )
}

function DeSection({ sim, fx, k }: { sim: RelaisSim; fx: RelaisFx; k: number }) {
  const S = SECTIONS[k]
  const mine = () => sim.section === k
  const of = (id: string): Solid => sim.solid(id)
  const warn = (id: string) => sim.trap.step === 'warn' && sim.trap.id !== 'vent' && (sim.trap.id === 'bloc' ? sim.sec.trap.block : sim.sec.trap.panel) === id
  const defs = useMemo(() => {
    const own = SOLIDS.filter((s) => sectionDe((s.x0 + s.x1) / 2) === k)
    return { by: (kind: string) => own.filter((s) => s.kind === kind), blocks: own.filter((s) => s.kind === 'pilier') }
  }, [k])
  const file = useRef(0)
  const venus = useRef(new Map<string, number>())
  /** 0 → 1 dès que le duo passe `from` : la pièce vient se mettre en place, et y reste jusqu'au passage suivant. */
  const venir = (id: string, from: number, dt: number, speed: number) => {
    const m = venus.current
    const head = Math.max(sim.duo[0].x, sim.duo[1].x)
    let v = m.get(id) ?? 0
    if (!mine()) v = 1
    else if (sim.phase === 'INTRO' || sim.phase === 'SABOTAGE_WINDOW') v = head > from ? 1 : Math.max(0, v - dt * 1.5)
    else if (v > 0 || head > from) v = Math.min(1, v + dt * speed)
    m.set(id, v)
    return 1 - (1 - v) ** 3
  }
  const pulleys = [...new Map(S.posts.filter((p) => p.pulley).map((p) => [p.pulley![0], p.pulley!])).values()]
  return (
    <>
      {defs.by('pont').map((d) => (
        <Virage key={d.id} x={(d.x0 + d.x1) / 2 + (d.slide ?? 0)}>
        <Mobile at={(g) => g.position.set((of(d.id).x0 + of(d.id).x1) / 2, of(d.id).top, 0)}>
          <group scale={[(d.x1 - d.x0) / 4.5, 1, 1]}>
            <Piece id="pont" />
          </group>
        </Mobile>
        {/* Câbles du monte-charge : de la roue au plateau */}
        {d.rise &&
          [-0.42, 0.42].map((dx) => (
            <Mobile
              key={dx}
              at={(g) => {
                const y = of(d.id).top
                g.position.set((d.x0 + d.x1) / 2 + dx, (y + 7.7) / 2, -1.4)
                g.scale.y = 7.7 - y
              }}
            >
              <mesh material={matiere('rope')}>
                <cylinderGeometry args={[0.028, 0.028, 1, 8]} />
              </mesh>
            </Mobile>
          ))}
        </Virage>
      ))}
      {defs.by('planche').map((d) => (
        <Virage key={d.id} x={(d.x0 + d.x1) / 2}>
        <Mobile
          at={(g, t, dt) => {
            const q = of(d.id)
            const come = venir(d.id, d.x0 - 9, dt, 2.2)
            const gone = q.t > R.crumble
            const f = Math.max(0, q.t - R.crumble)
            const back = Math.max(0, f - (R.regrow - 0.35)) / 0.35
            const shake = q.t >= 0 && !gone ? q.t / R.crumble : warn(d.id) ? 0.7 : 0
            const trap = q.id === sim.sec.trap.block ? q.open : 0
            g.position.set((d.x0 + d.x1) / 2 + tremble(t, 0.025 * shake), d.top - (gone && !back ? 11 * f * f : 0) - 0.05 * shake - trap * 0.4, -trap * 3 - (1 - come) * 7 + (gone && !back ? 7 * f * f : 0))
            g.position.y -= (1 - come) * 1.6
            g.rotation.set((gone && !back ? f * 2.6 : 0) - (1 - come) * 0.5, 0, tremble(t + 1, 0.03 * shake) + (gone && !back ? f * 0.9 : 0))
            g.scale.setScalar(gone ? (back ? back : Math.max(0.001, 1 - f * 0.6)) : 1)
          }}
        >
          <Piece id="planche" />
        </Mobile>
        </Virage>
      ))}
      {defs.blocks.map((d) => (
        <Virage key={d.id} x={(d.x0 + d.x1) / 2}>
        <Mobile at={(g, t, dt) => g.position.set((d.x0 + d.x1) / 2 + (warn(d.id) ? tremble(t, 0.03) : 0), d.top - (d.fond ? 7 * (1 - venir(d.id, d.x0 - 12.5, dt, 1.1)) : 0), -of(d.id).open * 3.2)}>
          <group scale={[(d.x1 - d.x0) / 2.6, 1, d.x1 - d.x0 < 2.3 ? 0.8 : 1]}>
            <Piece id={d.bottom - d.top > -1.5 ? 'marche' : THEMES[sim.map].pilier} />
          </group>
        </Mobile>
        </Virage>
      ))}
      {defs.by('radeau').map((d) => (
        <Mobile
          key={d.id}
          at={(g, t, dt) => {
            const q = of(d.id)
            const x = (q.x0 + q.x1) / 2
            monde(x, q.top + 0.015 * Math.sin(t * 1.3 + x), 0, g.position)
            // Il penche du côté où l'on se tient
            const side = sim.duo.reduce((a, p) => (p.grounded === q ? a + p.x - x : a), 0)
            g.rotation.set(0.02 * Math.sin(t * 1.1 + x), cap(x), ease(g.rotation.z, -0.055 * side + 0.02 * Math.sin(t * 0.9 + x), dt, 4), 'YXZ')
          }}
        >
          <group scale={[(d.x1 - d.x0) / 2.6, 1, 1]}>
            <Piece id="radeau" />
          </group>
        </Mobile>
      ))}
      {defs.by('baquet').map((d) => (
        <Mobile
          key={d.id}
          at={(g, t) => {
            const q = of(d.id)
            const x = (q.x0 + q.x1) / 2
            monde(x, q.top, 0, g.position)
            g.rotation.set(0.03 * Math.sin(t * 1.4 + x), cap(x), 0.035 * Math.sin(t * 1.1 + x * 2), 'YXZ')
          }}
        >
          <Piece id="baquet" />
        </Mobile>
      ))}
      {(S.roues ?? []).map((w, n) => (
        <Virage key={n} x={w.at[0]}>
          <Mobile
            at={(g) => {
              g.position.set(w.at[0], w.at[1], -1.5)
              g.rotation.z = mine() ? -sim.tours[n] : 0
            }}
          >
            <group scale={[w.r / 3.4, w.r / 3.4, 1]}>
              <Piece id="roue" />
            </group>
          </Mobile>
        </Virage>
      ))}
      {defs.by('cran').map((d) => (
        <Virage key={d.id} x={S.roues![d.cran![0]].at[0]}>
          <Mobile at={(g) => g.position.set((of(d.id).x0 + of(d.id).x1) / 2, of(d.id).top, 0)}>
            <Piece id="cran" />
          </Mobile>
        </Virage>
      ))}
      {defs.by('lame').map((d) => (
        <PontDeCorde key={d.id} d={d} of={of} />
      ))}
      {(S.cascades ?? []).map((c, n) =>
        // Le gros derrière le passage, un voile devant
        [[-1.15, 0.95], [1.3, 0.3]].map(([z, alpha]) => (
          <group key={`${n}${z}`} position={monde((c.x0 + c.x1) / 2, 1.5, z)} rotation-y={cap((c.x0 + c.x1) / 2)}>
            <Chute w={c.x1 - c.x0 + 0.5} h={19} alpha={alpha} force={() => (mine() ? sim.coule(n) : 0)} />
          </group>
        )),
      )}
      {sim.map !== 'crepuscule' && !S.gong && <Arrivee sim={sim} fx={fx} k={k} />}
      {(S.glacons ?? []).map((x, n) => (
        <Virage key={x} x={x}>
          <Mobile
            at={(g, t) => {
              const u = mine() ? (sim.glacons[n] ?? -1) : -1
              const floor = hauteur(x)
              const y = u < 0 ? floor + R.icicle.height : sim.glacon(n)
              // Brisé au sol, puis il repousse sous l'avant-toit
              const grow = (u - (R.icicle.regrow - 0.8)) / 0.8
              const broken = u >= 0 && y < floor - 0.1
              const s = broken ? Math.max(0.001, grow) : 1
              g.visible = !broken || grow > 0
              g.scale.setScalar(s * 1.15)
              g.position.set(x + (u >= 0 && u < R.icicle.warn ? tremble(t, 0.035) : 0), broken ? floor + R.icicle.height + 1.1 * (1 - s) : y, 0)
            }}
          >
            <Piece id="glacon" />
          </Mobile>
        </Virage>
      ))}
      {defs.by('porte').map((d) => (
        <Virage key={d.id} x={(d.x0 + d.x1) / 2}>
          <Mobile at={(g) => g.position.set((d.x0 + d.x1) / 2, of(d.id).open * 3.35, 0)}>
            <Piece id="porte_panneau" />
          </Mobile>
        </Virage>
      ))}
      {defs.by('panneau').map((d) => (
        <Virage key={d.id} x={(d.x0 + d.x1) / 2}>
          <Mobile
            at={(g, t) => {
              const w = warn(d.id) ? 1 : 0
              // Rentré dans le sol : caché, la roche est en retrait et le laisserait voir
              g.visible = !!d.fond || w > 0 || of(d.id).open < 0.97
              // En relief, il attend au fond et surgit vers l'écran ; ailleurs il sort du sol
              if (d.fond) g.position.set((d.x0 + d.x1) / 2 + w * tremble(t, 0.03), d.bottom, -4.6 * of(d.id).open + w * 0.7)
              else g.position.set((d.x0 + d.x1) / 2, d.bottom - 3.35 * of(d.id).open + w * (0.32 + tremble(t, 0.03)), 0)
            }}
          >
            <Piece id="panneau" />
          </Mobile>
        </Virage>
      ))}
      {S.crank && (
        <Virage x={S.crank}>
          <Mobile
            at={(g) => {
              g.position.set(S.crank!, hauteur(S.crank!) + 1, -0.42)
              // Poignée en haut au repos ; elle part vers l'avant (+x), comme les mains dans le clip
              g.rotation.z = mine() ? -crankPhase(sim) * Math.PI * 2 : 0
            }}
          >
            <Piece id="manivelle_roue" />
          </Mobile>
        </Virage>
      )}
      {S.lever && (
        <Virage x={S.lever}>
          <Mobile
            at={(g, _, dt) => {
              g.position.set(S.lever!, hauteur(S.lever!) + 0.25, 0)
              g.rotation.z = ease(g.rotation.z, mine() ? -leverAngle(sim) : 0.49, dt, 40)
            }}
          >
            <Piece id="levier_bras" />
          </Mobile>
        </Virage>
      )}
      {S.posts
        .filter((p) => p.treuil)
        .map((p) => (
          <Virage key={p.x} x={p.x}>
            <Mobile
              at={(g) => {
                // Il pompe d'autant plus que la corde file
                const k = mine() && sim.lock && sim.players[sim.lock.holder].post?.treuil ? sim.lock.len : 0
                const d = k && file.current ? Math.abs(k - file.current) : 0
                file.current = k
                fx.treuil = k ? (fx.treuil + d / 0.62) % 1 : fx.treuil * 0.93
                g.position.set(p.x + TREUIL.dx, hauteur(p.x) + TREUIL.y, TREUIL.z)
                g.rotation.z = -treuilAngle(fx)
              }}
            >
              <Piece id="treuil_bras" />
            </Mobile>
          </Virage>
        ))}
      {(S.plates ?? []).map((x) => (
        <Virage key={x} x={x}>
          <Mobile at={(g, _, dt) => g.position.set(x, hauteur(x) + ease(g.position.y - hauteur(x), mine() && sim.pressed(x) ? -0.045 : 0.02, dt, 16), 0)}>
            <Piece id="dalle_plaque" />
          </Mobile>
        </Virage>
      ))}
      {pulleys.map(([x, y]) => (
        <Virage key={x} x={x}>
          <Mobile
            at={(g) => {
              g.position.set(x, y, 0)
              const l = sim.lock
              const p = l?.pulley && l.pivot[0] === x ? sim.players[l.hung] : null
              g.rotation.z = p ? Math.atan2(p.x - x, y - p.y) * 0.35 : g.rotation.z * 0.96
            }}
          >
            <Piece id="poulie" />
          </Mobile>
        </Virage>
      ))}
      {S.gong && (
        <>
          <Virage x={S.gong}>
            <Mobile
              at={(g, _, dt) => {
                // Le gong oscille autour de sa traverse
                if (fx.gongT >= 0) fx.gongT += dt
                g.position.set(S.gong!, 3.4 + 2.72, 0)
                g.rotation.z = fx.gongT >= 0 ? 0.42 * Math.exp(-fx.gongT * 1.1) * Math.sin(fx.gongT * 5.2) : 0
              }}
            >
              <group position-y={-1.27}>
                <Piece id="gong" />
              </group>
            </Mobile>
          </Virage>
          <Maillet fx={fx} at={[S.gong - 0.12, 3.95, 1.05]} />
        </>
      )}
      {S.orbs.map(([x, y], i) => (
          <Virage key={i} x={x}>
          <Mobile
            at={(g, t, dt) => {
              const on = !mine() || sim.orbs[i]
              const v = ease(g.scale.x, on ? 1.25 : 0.001, dt, on ? 6 : 14)
              g.scale.setScalar(v)
              g.position.set(x, y + Math.sin(t * 2 + i) * 0.08 + (on ? 0 : (1.25 - v) * 0.8), 0)
              g.rotation.set(0.35, t * 0.9 + i, 0)
            }}
          >
            <Piece id="orbe" shadow={false} />
          </Mobile>
          </Virage>
      ))}
    </>
  )
}

const blanc = (g: THREE.BufferGeometry) => g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count * 3).fill(1), 3))
const PIQUET = blanc(new THREE.CylinderGeometry(0.09, 0.1, 1.3, 9))
const ANNEAU = blanc(new THREE.TorusGeometry(0.52, 0.05, 10, 40))
const SOCLE = blanc(new THREE.TorusGeometry(0.72, 0.035, 8, 40).rotateX(Math.PI / 2))

/** Anneau d'or au bout de la section : là où le duo doit arriver, juste derrière le passage. */
function Arrivee({ sim, fx, k }: { sim: RelaisSim; fx: RelaisFx; k: number }) {
  const x = SECTIONS[k].end
  const ref = useRef<THREE.Group>(null)
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#ffd070', transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide }), [])
  useFrame(({ clock }) => {
    const g = ref.current
    if (!g) return
    const near = sim.section === k && sim.joue ? Math.max(0, 1 - Math.abs(Math.max(sim.duo[0].x, sim.duo[1].x) - x) / 8) : 0
    g.children[0].position.y = 1.35 + 0.08 * Math.sin(clock.elapsedTime * 1.8)
    g.children[0].rotation.y = clock.elapsedTime * (0.7 + 2 * near)
    // De profil, en vue plate, la colonne de lumière ne serait qu'un rectangle
    mat.opacity = (0.12 + 0.16 * near) * (1 - fx.plat)
  })
  return (
    <group ref={ref} position={monde(x, hauteur(x), -1)} rotation-y={cap(x)}>
      <mesh geometry={ANNEAU} material={matiere('or_vif')} />
      <mesh geometry={SOCLE} material={matiere('or_vif')} position-y={0.05} />
      <mesh material={mat} position-y={0.95} renderOrder={3}>
        <cylinderGeometry args={[0.7, 0.7, 1.8, 28, 1, true]} />
      </mesh>
    </group>
  )
}

/** Pont de corde : lattes et mains courantes suivent le pli du pont, image par image. */
function PontDeCorde({ d, of }: { d: SolidDef; of: (id: string) => Solid }) {
  const w = d.x1 - d.x0
  const n = Math.round(w / 0.47)
  const m = Math.round(w / 0.9)
  const ropes = useRef<THREE.InstancedMesh>(null)
  const tmp = useMemo(() => ({ o: new THREE.Object3D(), a: new THREE.Vector3(), b: new THREE.Vector3(), x: new THREE.Vector3(1, 0, 0) }), [])
  const geo = useMemo(() => {
    return blanc(new THREE.CylinderGeometry(0.028, 0.028, 1, 6).rotateZ(Math.PI / 2))
  }, [])
  useFrame(() => {
    const r = ropes.current
    if (!r) return
    const q = of(d.id)
    let i = 0
    const brin = (xa: number, ya: number, xb: number, yb: number, z: number) => {
      monde(xa, ya, z, tmp.a)
      monde(xb, yb, z, tmp.b)
      tmp.o.position.lerpVectors(tmp.a, tmp.b, 0.5)
      const l = tmp.a.distanceTo(tmp.b)
      tmp.o.quaternion.setFromUnitVectors(tmp.x, tmp.b.sub(tmp.a).divideScalar(l || 1))
      tmp.o.scale.set(l, 1, 1)
      tmp.o.updateMatrix()
      r.setMatrixAt(i++, tmp.o.matrix)
    }
    // La main courante de devant est plus basse : elle ne barre pas les persos
    for (const [z, up] of [[-0.92, 0.95], [0.92, 0.34]])
      for (let k = 0; k < m; k++) {
        const [xa, xb] = [d.x0 + (k * w) / m, d.x0 + ((k + 1) * w) / m]
        const [ya, yb] = [dessus(q, xa), dessus(q, xb)]
        brin(xa, ya + up, xb, yb + up, z)
        brin(xb, yb, xb, yb + up, z)
        brin(xa, ya - 0.04, xb, yb - 0.04, z * 0.9)
      }
    r.instanceMatrix.needsUpdate = true
  })
  return (
    <>
      <Essaim
        id="lame"
        n={n}
        at={(i, o) => {
          const q = of(d.id)
          const x = d.x0 + ((i + 0.5) * w) / n
          monde(x, dessus(q, x), 0, o.position)
          o.rotation.set(0, cap(x), Math.atan2(dessus(q, x + 0.2) - dessus(q, x - 0.2), 0.4), 'YXZ')
        }}
      />
      <instancedMesh ref={ropes} args={[geo, matiere('rope'), m * 6]} castShadow frustumCulled={false} />
      {[d.x0 - 0.12, d.x1 + 0.12].flatMap((x) =>
        [-0.95, 0.95].map((z) => (
          <group key={`${x}${z}`} position={monde(x, d.top, z)}>
            <mesh geometry={PIQUET} material={matiere('wood')} position-y={z < 0 ? 0.4 : 0.05} castShadow />
          </group>
        )),
      )}
    </>
  )
}

/** Maillet : posé contre le cadre, puis dans la main de celui qui frappe. */
function Maillet({ fx, at }: { fx: RelaisFx; at: [number, number, number] }) {
  const ref = useRef<THREE.Group>(null)
  const tmp = useMemo(() => ({ q: new THREE.Quaternion(), e: new THREE.Vector3(), h: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0) }), [])
  // Après les persos : la main a sa place de l'image
  useFrame(() => {
    const g = ref.current
    if (!g) return
    const h = fx.gongHand
    if (!h) {
      monde(...at, g.position)
      g.rotation.set(0.25, cap(at[0]), 0, 'YXZ')
      return
    }
    h.getWorldPosition(tmp.h)
    h.parent!.getWorldPosition(tmp.e)
    tmp.e.subVectors(tmp.h, tmp.e).normalize()
    g.quaternion.setFromUnitVectors(tmp.up, tmp.e.addScaledVector(tmp.up, 0.55).normalize())
    g.position.copy(tmp.h).addScaledVector(tmp.e, 0.07)
  }, -0.1)
  return (
    <group ref={ref}>
      <Piece id="maillet" />
    </group>
  )
}
