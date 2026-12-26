import { useEffect } from 'react'
import { Bot, Crown } from 'lucide-react'
import { CHARACTERS } from '../../../game/boxe/characters'
import { RULES } from '../../../game/boxe/config'
import type { ResultEntry, RoomView } from '../../../net/bus'
import { Portrait } from '../../../three/boxe/Portrait'
import { music } from '../../../audio/music'
import { TvPodiumClassement } from '../commun/TvPodiumCadre'
import styles from './TvPodium.module.css'
import { PortraitCanvas } from '../../../three/commun/PortraitCanvas'

function Step({ e }: { e: ResultEntry }) {
  const c = CHARACTERS[e.char]
  return (
    <div className={`${styles.step} ${styles[`step${e.rank}`]}`} style={{ ['--c' as string]: e.color, ['--a' as string]: c.accent }}>
      <div className={styles.portraitWrap}>
        <Portrait className={styles.portrait} charId={e.char} framing="full" seed={e.slot} mood={e.rank === 1 ? 'win' : 'defeat'} />
        {e.rank === 1 && <Crown className={styles.crown} size={64} fill="currentColor" />}
      </div>
      <div className={styles.who}>
        {e.bot && <Bot size={22} />} {e.name}
      </div>
      <div className={styles.char}>{c.name}</div>
      <div className={styles.block}>
        <span className={styles.rank}>{e.rank}</span>
        <span className={styles.wins}>
          {Array.from({ length: RULES.roundsToWin }, (_, k) => (
            <i key={k} className={k < e.wins ? styles.winOn : undefined} />
          ))}
        </span>
      </div>
    </div>
  )
}

/** Podium de Boxe Royale : même structure que les autres jeux, avec ses propres marches et ses styles dorés. */
export function TvPodium({ view }: { view: RoomView }) {
  useEffect(() => {
    music.play('victory')
  }, [])
  return (
    <TvPodiumClassement
      view={view}
      result={view.result}
      css={styles}
      className={styles.root}
      canvas={<PortraitCanvas />}
      kicker="Boxe Royale • Fin de partie"
      wins="gagne la partie !"
      color="#b18cff"
      step={(e) => <Step key={e.slot} e={e} />}
      note={(e) => e.bot && <small> BOT</small>}
      columns={[
        ['Manches', (e) => e.wins],
        ['Dégâts', (e) => e.dealt],
        ['K.O.', (e) => e.kos],
        ['Bloqués', (e) => e.blocked],
      ]}
    />
  )
}
