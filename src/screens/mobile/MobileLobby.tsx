import { Bot, Check, Crown, Minus, Pencil, Play, Plus } from 'lucide-react'
import { BOT_LEVELS, MAX_PLAYERS, type BotLevel } from '../../game/config'
import { send, type RoomView } from '../../net/bus'
import { vibrate, type PadPlayer } from './useController'
import styles from './Pad.module.css'

const LEVELS = Object.keys(BOT_LEVELS) as BotLevel[]

/** Salon sur le téléphone : Prêt ; pour l'hôte, les bots et le bouton Lancer. */
export function MobileLobby({ view, player, onEdit }: { view: RoomView; player: PadPlayer; onEdit: () => void }) {
  const me = view.slots[player.slot]!
  const players = view.slots.filter((s) => s !== null)
  const ready = players.filter((s) => s.ready && s.connected).length
  const maxBots = MAX_PLAYERS - players.length
  const bots = Math.min(view.bots.count, maxBots)
  const canLaunch = ready >= 1 && ready + bots >= 2
  const host = players.find((s) => s.host)

  const setBots = (count: number, level = view.bots.level) => {
    vibrate(10)
    send({ t: 'bots', count: Math.max(0, Math.min(maxBots, count)), level })
  }

  return (
    <div className={styles.root} style={{ ['--c' as string]: player.color }}>
      <div className={styles.lobby}>
        <header className={styles.lobbyHead}>
          <span className={styles.meChip}>
            <i />
            {me.name}
            {me.host && <Crown size={16} />}
          </span>
          <button type="button" className={styles.ghost} onClick={onEdit}>
            <Pencil size={16} /> Modifier
          </button>
          <span className={styles.roomChip}>Salle {view.code}</span>
        </header>

        <section className={styles.lobbyMain}>
          <button
            type="button"
            className={`${styles.readyBtn} ${me.ready ? styles.readyOn : ''}`}
            onClick={() => {
              vibrate(me.ready ? 10 : [20, 30, 40])
              send({ t: 'ready', ready: !me.ready })
            }}
          >
            {me.ready ? (
              <>
                <Check size={44} />
                PRÊT !<small>Touchez pour annuler</small>
              </>
            ) : (
              <>
                PRÊT ?<small>Touchez quand vous êtes prêt</small>
              </>
            )}
          </button>

          <div className={styles.lobbySide}>
            <div className={styles.roster}>
              {players.map((s) => (
                <span key={s.slot} className={`${styles.mini} ${s.ready ? styles.miniOn : ''}`} style={{ ['--c' as string]: s.color }}>
                  <i />
                  {s.name}
                  {s.host && <Crown size={12} />}
                </span>
              ))}
            </div>

            {me.host ? (
              <div className={styles.hostBox}>
                <div className={styles.botRow}>
                  <Bot size={20} />
                  <span>Bots</span>
                  <button type="button" className={styles.step} onClick={() => setBots(bots - 1)} disabled={bots <= 0} aria-label="Retirer un bot">
                    <Minus size={18} />
                  </button>
                  <b>{bots}</b>
                  <button type="button" className={styles.step} onClick={() => setBots(bots + 1)} disabled={bots >= maxBots} aria-label="Ajouter un bot">
                    <Plus size={18} />
                  </button>
                </div>
                {bots > 0 && (
                  <div className={styles.levels}>
                    {LEVELS.map((l) => (
                      <button key={l} type="button" className={view.bots.level === l ? styles.levelOn : undefined} onClick={() => setBots(bots, l)}>
                        {BOT_LEVELS[l].label}
                      </button>
                    ))}
                  </div>
                )}
                <button
                  type="button"
                  className={styles.cta}
                  disabled={!canLaunch}
                  onClick={() => {
                    vibrate([30, 40, 80])
                    send({ t: 'host', cmd: 'lancer' })
                  }}
                >
                  <Play size={22} fill="currentColor" /> Lancer ({ready + bots})
                </button>
                {!canLaunch && (
                  <p className={styles.note}>{ready === 0 ? 'Appuyez sur Prêt pour pouvoir lancer.' : 'Seul ? Ajoutez un bot, ou attendez un ami.'}</p>
                )}
              </div>
            ) : (
              <p className={styles.note}>
                <Crown size={14} /> {host ? `${host.name} lance la partie.` : 'En attente de l’hôte.'} Regardez la TV !
              </p>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}
