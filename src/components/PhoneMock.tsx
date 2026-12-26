import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Grab, Hand, Move, Shield, Swords } from 'lucide-react'
import { TECH_COLORS } from '../game/boxe/kits'
import styles from './PhoneMock.module.css'

export type MockZone = 'punch' | 'moves' | 'guard' | 'move' | 'bonus' | null

/** Mêmes boutons que la vraie manette (MobileController) : deux techniques et la spéciale, à recharge. */
const MOVES: { id: string; label: [string, string]; color: string }[] = [
  { id: 't1', label: ['TECH.', '1'], color: TECH_COLORS[0] },
  { id: 't2', label: ['TECH.', '2'], color: TECH_COLORS[1] },
  { id: 'sp', label: ['SPÉCIALE', ''], color: '#f7c548' },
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
                <small>Enchaînez G / D = combo</small>
              </div>
              <div className={`${styles.pad} ${styles.padR} ${on('punch')}`}>
                <Swords size={16} />
                <b>COUP DROIT</b>
                <small>Enchaînez G / D = combo</small>
              </div>
            </div>
            <div className={`${styles.moves} ${on('moves')}`}>
              {MOVES.map((m) => (
                <div key={m.id} className={styles.move} style={{ ['--mc' as string]: m.color }}>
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
            <div className={styles.lower}>
              <div className={`${styles.guard} ${on('guard')}`}>
                <Shield size={14} /> GARDE <small>Maintenir</small>
              </div>
              <div className={`${styles.guard} ${styles.grab} ${on('guard')}`}>
                <Grab size={14} /> SAISIE
              </div>
            </div>
          </div>
        </div>
      </div>
      {zone && <div className={`${styles.finger} ${styles[`finger_${zone}`]}`} />}
    </div>
  )
}
