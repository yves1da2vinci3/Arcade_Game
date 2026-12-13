import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Hand, Move, Shield, Swords } from 'lucide-react'
import { STRIKE_COLORS, type StrikeId } from '../game/config'
import styles from './PhoneMock.module.css'

export type MockZone = 'punch' | 'moves' | 'guard' | 'move' | 'bonus' | null

/** Mêmes boutons que la vraie manette (MobileController). */
const MOVES: { id: StrikeId; label: [string, string] }[] = [
  { id: 'frontKick', label: ['FRONT', 'KICK'] },
  { id: 'highKick', label: ['HIGH', 'KICK'] },
  { id: 'elbow', label: ['COUDE', ''] },
  { id: 'superman', label: ['SUPER', 'MAN'] },
]

/**
 * Téléphone tenu à l'horizontale avec une réplique miniature de la manette de combat ;
 * la zone expliquée par l'étape du tutoriel s'illumine et un doigt tape dessus.
 */
export function PhoneMock({ zone }: { zone: MockZone }) {
  const on = (z: MockZone) => (zone === z ? styles.active : '')
  return (
    <div className={styles.phone}>
      <div className={styles.notch} />
      <div className={styles.screen}>
        <div className={`${styles.head} ${on('bonus')}`}>
          <span className={styles.avatar}>L</span>
          <span className={styles.who}>J1 • Lucas</span>
          <div className={styles.bars}>
            <div className={styles.barRow}>
              <span>VIE</span>
              <div className={styles.life}>
                <i />
              </div>
            </div>
            <div className={styles.barRow}>
              <span>END.</span>
              <div className={styles.stamina}>
                <i />
              </div>
            </div>
          </div>
          <span className={styles.pct}>84%</span>
        </div>
        <div className={styles.body}>
          <div className={`${styles.stick} ${on('move')}`}>
            <div className={styles.stickRing}>
              <ChevronUp size={12} className={styles.arrowU} />
              <ChevronDown size={12} className={styles.arrowD} />
              <ChevronLeft size={12} className={styles.arrowL} />
              <ChevronRight size={12} className={styles.arrowR} />
              <div className={styles.stickKnob}>
                <Move size={16} />
              </div>
            </div>
            <span>DÉPLACER · pichenette = ESQUIVE</span>
          </div>
          <div className={styles.right}>
            <div className={styles.pads}>
              <div className={`${styles.pad} ${styles.padL} ${on('punch')}`}>
                <Hand size={16} />
                <b>COUP GAUCHE</b>
                <small>Tap = Jab · Maintenir = Uppercut</small>
              </div>
              <div className={`${styles.pad} ${styles.padR} ${on('punch')}`}>
                <Swords size={16} />
                <b>COUP DROIT</b>
                <small>Tap = Jab · Maintenir = Uppercut</small>
              </div>
            </div>
            <div className={`${styles.moves} ${on('moves')}`}>
              {MOVES.map((m) => (
                <div key={m.id} className={styles.move} style={{ ['--mc' as string]: STRIKE_COLORS[m.id] }}>
                  {m.label[0]}
                  {m.label[1] && (
                    <>
                      <br />
                      {m.label[1]}
                    </>
                  )}
                </div>
              ))}
            </div>
            <div className={`${styles.guard} ${on('guard')}`}>
              <Shield size={14} /> GARDE <small>Maintenir</small>
            </div>
          </div>
        </div>
      </div>
      {zone && <div className={`${styles.finger} ${styles[`finger_${zone}`]}`} />}
    </div>
  )
}
