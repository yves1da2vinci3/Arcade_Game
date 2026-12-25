import { useEffect, useState } from 'react'
import { LampCeiling, Smartphone, Timer } from 'lucide-react'
import type { RosterEntry } from '../../../net/bus'
import { RELAIS_TUTO, RELAIS_TUTO_TIME } from '../../../components/relaisTuto'
import { ScaledStage, useCountdown } from '../../../components/ScaledStage'
import { SoundToggle } from '../../../components/SoundToggle'
import { music } from '../../../audio/music'
import { sfx } from '../../../audio/sfx'
import base from '../dodge/TvDodgeScreens.module.css'
import styles from './RelaisScreens.module.css'

/** Tutoriel express : 6 cartes, pendant que les manettes passent en paysage. */
export function TvRelaisTutorial({ roster, onDone }: { roster: RosterEntry[]; onDone: () => void }) {
  const count = useCountdown(RELAIS_TUTO_TIME, () => {
    sfx.gong()
    onDone()
  })
  const [focus, setFocus] = useState(0)

  useEffect(() => {
    music.play('select')
    const id = window.setInterval(() => setFocus((f) => (f + 1) % RELAIS_TUTO.length), (RELAIS_TUTO_TIME * 1000) / RELAIS_TUTO.length)
    return () => window.clearInterval(id)
  }, [])
  useEffect(() => {
    if (count > 0 && count <= 5) sfx.beep(count === 1 ? 2 : 1)
  }, [count])

  return (
    <div className={`${base.root} ${styles.root}`}>
      <ScaledStage>
        <header className={base.header}>
          <div className={base.brand}>
            <div className={base.logo}>
              <LampCeiling size={36} />
            </div>
            <div>
              <div className={base.kicker}>Tutoriel express • Deux équipes, chacune son tour</div>
              <h1 className={base.title}>Relais des Lanternes</h1>
            </div>
          </div>
          <div className={base.headerRight}>
            <SoundToggle inline />
            <div className={`${base.timer} ${base.kickoff}`}>
              <Timer size={28} />
              <span>Départ</span>
              <b key={count}>{String(count).padStart(2, '0')}</b>
            </div>
          </div>
        </header>
        <main className={`${base.tutoCards} ${styles.tuto}`}>
          {RELAIS_TUTO.map((c, i) => (
            <article key={c.title} className={`${base.tutoCard} ${focus === i ? base.tutoFocus : ''}`} style={{ ['--k' as string]: c.color, animationDelay: `${i * 90}ms` }}>
              <div className={base.tutoIcon}>
                <c.Icon size={48} />
              </div>
              <h2>{c.title}</h2>
              <p>{c.text}</p>
            </article>
          ))}
        </main>
        <footer className={base.tutoFoot}>
          <span>
            <Smartphone size={24} /> Téléphones à l’horizontale
          </span>
          <span className={base.pills}>
            {roster.map((r) => (
              <i key={r.slot} className={base.pillOk} style={{ ['--c' as string]: r.color }}>
                {r.name}
              </i>
            ))}
          </span>
        </footer>
      </ScaledStage>
    </div>
  )
}
