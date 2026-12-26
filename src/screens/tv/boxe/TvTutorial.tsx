import { useEffect, useState } from 'react'
import { Flame, Hand, Move, Shield, Smartphone, Timer, Zap } from 'lucide-react'
import { BONUS_INFO, type BonusType } from '../../game/config'
import type { RosterEntry } from '../../net/bus'
import { BonusIcon } from '../../components/BonusIcon'
import { PhoneMock, type MockZone } from '../../components/PhoneMock'
import { ScaledStage, useCountdown } from '../../components/ScaledStage'
import { SoundToggle } from '../../components/SoundToggle'
import { music } from '../../audio/music'
import { sfx } from '../../audio/sfx'
import styles from './TvTutorial.module.css'

const STEPS: { zone: MockZone; title: string; text: string; color: string; Icon: typeof Hand }[] = [
  { zone: 'punch', title: 'Enchaînez gauche et droite', text: 'Chaque boxeur a ses coups. 3 appuis à la suite (G G D, G D G…) = combo : le dernier coup fait très mal.', color: '#F4A6A6', Icon: Hand },
  { zone: 'moves', title: 'Techniques et Spéciale', text: 'Trois boutons qui se rechargent : deux techniques, et la Spéciale de votre boxeur (8 s).', color: '#B79BFF', Icon: Flame },
  { zone: 'guard', title: 'Garde et Saisie', text: 'Le coup bat la saisie, la saisie bat la garde, la garde bat le coup. Garde levée au dernier moment = garde parfaite.', color: '#6CCFF0', Icon: Shield },
  { zone: 'move', title: 'Joystick pour bouger', text: 'Balayez d’un coup sec pour esquiver (invulnérable 0,25 s).', color: '#B79BFF', Icon: Move },
  { zone: 'bonus', title: 'Attrapez les bonus sur le ring', text: 'Dernier boxeur debout remporte la manche !', color: '#F7C548', Icon: Zap },
]

export function TvTutorial({ roster, onDone }: { roster: RosterEntry[]; onDone: () => void }) {
  const n = roster.length
  const count = useCountdown(5, () => {
    sfx.gong()
    onDone()
  })
  const [step, setStep] = useState(0)
  const [ready, setReady] = useState(0)

  useEffect(() => {
    music.play('select')
  }, [])
  useEffect(() => {
    if (count > 0 && count <= 5) sfx.beep(count === 1 ? 2 : 1)
  }, [count])
  useEffect(() => {
    const id = window.setInterval(() => setStep((s) => (s + 1) % STEPS.length), 1250)
    return () => window.clearInterval(id)
  }, [])
  useEffect(() => {
    if (ready >= n) return
    const id = window.setTimeout(() => setReady((r) => r + 1), 500 + Math.random() * 900)
    return () => window.clearTimeout(id)
  }, [ready, n])

  return (
    <div className={styles.root}>
      <div className={styles.bgGrid} />
      <ScaledStage>
        <header className={styles.header}>
          <div className={styles.brand}>
            <div className={styles.logo}>
              <Hand size={34} />
            </div>
            <div>
              <div className={styles.kicker}>Tutoriel express • Mêlée générale</div>
              <h1 className={styles.title}>Boxe Royale</h1>
            </div>
          </div>
          <div className={styles.headerRight}>
            <SoundToggle inline />
            <div className={`${styles.gong} ${count <= 3 ? styles.gongHot : ''}`}>
              <Timer size={30} />
              Gong dans <span key={count}>{String(Math.min(count, 99)).padStart(2, '0')}</span>
            </div>
          </div>
        </header>

        <main className={styles.main}>
          <section className={styles.demo}>
            <div className={styles.chip}>
              <Smartphone size={20} className={styles.chipIcon} />
              Tenez votre téléphone à l’horizontale (Paysage), à deux mains
            </div>
            <PhoneMock zone={STEPS[step].zone} />
            <div className={styles.dotsRow}>
              {STEPS.map((_, i) => (
                <i key={i} className={i === step ? styles.dotOn : undefined} />
              ))}
            </div>
          </section>

          <section className={styles.steps}>
            {STEPS.map((s, i) => (
              <div key={s.title} className={`${styles.step} ${i === step ? styles.stepOn : ''}`} style={{ ['--c' as string]: s.color }}>
                <div className={styles.stepIcon}>
                  <s.Icon size={30} />
                </div>
                <div>
                  <div className={styles.stepTitle}>
                    {i + 1}. {s.title}
                  </div>
                  <div className={styles.stepText}>{s.text}</div>
                  {s.zone === 'bonus' && (
                    <div className={styles.bonusRow}>
                      {(Object.keys(BONUS_INFO) as BonusType[]).map((b) => (
                        <div key={b} className={styles.bonusItem} style={{ ['--b' as string]: BONUS_INFO[b].color }}>
                          <BonusIcon type={b} size={64} color={BONUS_INFO[b].color} />
                          <span>
                            <b>{BONUS_INFO[b].label}</b>
                            {BONUS_INFO[b].effect}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </section>
        </main>

        <footer className={styles.footer}>
          <span>Boxeurs prêts sur le ring :</span>
          <div className={styles.pills}>
            {roster.map((p, i) => (
              <span key={p.slot} className={`${styles.pill} ${i < ready ? styles.pillReady : ''}`} style={{ ['--c' as string]: p.color }}>
                {p.name} • {i < ready ? 'Prêt' : '…'}
              </span>
            ))}
          </div>
        </footer>
      </ScaledStage>
    </div>
  )
}
