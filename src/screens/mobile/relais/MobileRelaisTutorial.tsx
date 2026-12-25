import { RELAIS_TUTO, RELAIS_TUTO_TIME } from '../../../components/relaisTuto'
import { useCountdown } from '../../../components/ScaledStage'
import type { PadPlayer } from '../useController'
import { RotateHint } from '../RotateHint'
import d from '../dodge/MobileDodge.module.css'

/** Prise en main pendant le tutoriel de la TV (paysage obligatoire). */
export function MobileRelaisTutorial({ player }: { player: PadPlayer }) {
  const n = useCountdown(RELAIS_TUTO_TIME)
  return (
    <div className={d.tutoRoot} style={{ ['--c' as string]: player.color }}>
      <RotateHint />
      <header className={d.selHead}>
        <span className={d.who}>{player.name} • OK</span>
        <span className={d.selTime}>Départ {String(n).padStart(2, '0')}</span>
      </header>
      <main className={d.tutoRows}>
        {RELAIS_TUTO.map((r) => (
          <div key={r.title} className={d.tutoRow} style={{ ['--k' as string]: r.color }}>
            <span>
              <r.Icon size={24} />
            </span>
            <div>
              <b>{r.title}</b>
              <em>{r.short}</em>
            </div>
          </div>
        ))}
      </main>
      <footer className={d.tutoFoot}>Regardez la TV</footer>
    </div>
  )
}
