import { useState } from 'react'
import { Check, Gamepad2, LogIn } from 'lucide-react'
import { MAX_PLAYERS, PLAYER_PRESETS } from '../../game/config'
import { send, type RoomView } from '../../net/bus'
import { vibrate } from './useController'
import { FullscreenTip } from './fullscreen'
import styles from './Pad.module.css'

const NAME_KEY = 'arcade-name'

const storedName = () => {
  try {
    return localStorage.getItem(NAME_KEY) ?? ''
  } catch {
    return ''
  }
}

/** Saisie du code de salle (si le QR code n'a pas été scanné). */
export function MobileCode({ initial, error, onSubmit }: { initial: string; error?: string; onSubmit: (code: string) => void }) {
  const [code, setCode] = useState(initial)
  const ok = /^\d{4}$/.test(code)
  return (
    <div className={styles.root}>
      <form
        className={styles.center}
        onSubmit={(e) => {
          e.preventDefault()
          if (ok) onSubmit(code)
        }}
      >
        <div className={styles.halo}>
          <Gamepad2 size={40} />
        </div>
        <h1 className={styles.h1}>Rejoindre la partie</h1>
        <p className={styles.lead}>Entrez le code à 4 chiffres affiché sur la TV.</p>
        <input
          className={styles.codeInput}
          inputMode="numeric"
          autoComplete="off"
          maxLength={4}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
          placeholder="0000"
          autoFocus
        />
        {error && <p className={styles.error}>{error}</p>}
        <button type="submit" className={styles.cta} disabled={!ok}>
          <LogIn size={22} /> Rejoindre
        </button>
        <FullscreenTip />
      </form>
    </div>
  )
}

/** Pseudo et couleur parmi les places libres (la couleur est la place du joueur). */
export function MobileJoin({ view, slot, error, onDone }: { view: RoomView; slot: number | null; error?: string; onDone: () => void }) {
  const current = slot !== null ? view.slots[slot] : null
  const [name, setName] = useState(() => current?.name ?? storedName())
  const reserved = new Set(view.stage === 'salon' ? [] : view.roster.map((r) => r.slot))
  const isFree = (i: number) => (view.slots[i] === null || i === slot) && !reserved.has(i)
  const [color, setColor] = useState<number | null>(() => slot ?? null)
  const chosen = color !== null && isFree(color) ? color : null
  const ok = name.trim().length > 0 && chosen !== null

  const submit = () => {
    if (!ok) return
    try {
      localStorage.setItem(NAME_KEY, name.trim())
    } catch {
      /* sans conséquence */
    }
    vibrate(20)
    send({ t: 'join', name: name.trim(), slot: chosen })
    onDone()
  }

  return (
    <div className={styles.root} style={{ ['--c' as string]: chosen !== null ? PLAYER_PRESETS[chosen].color : 'var(--violet)' }}>
      <form
        className={styles.join}
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <div className={styles.joinHead}>
          <span className={styles.roomChip}>Salle {view.code}</span>
          <h1 className={styles.h1}>{current ? 'Modifier' : 'Votre joueur'}</h1>
        </div>
        <label className={styles.label} htmlFor="pseudo">
          Pseudo
        </label>
        <input
          id="pseudo"
          className={styles.nameInput}
          value={name}
          maxLength={14}
          autoComplete="nickname"
          placeholder="Votre pseudo"
          onChange={(e) => setName(e.target.value)}
        />
        <div className={styles.label}>Couleur</div>
        <div className={styles.colors}>
          {Array.from({ length: MAX_PLAYERS }, (_, i) => {
            const free = isFree(i)
            const taker = view.slots[i]
            return (
              <button
                key={i}
                type="button"
                className={`${styles.color} ${chosen === i ? styles.colorOn : ''}`}
                style={{ ['--c' as string]: PLAYER_PRESETS[i].color }}
                disabled={!free}
                onClick={() => {
                  setColor(i)
                  vibrate(8)
                }}
                aria-label={free ? `Couleur ${i + 1}` : `Prise par ${taker?.name ?? 'un bot'}`}
              >
                {chosen === i ? <Check size={22} /> : !free ? <span>{taker?.name[0]?.toUpperCase() ?? '×'}</span> : null}
              </button>
            )
          })}
        </div>
        {error && <p className={styles.error}>{error}</p>}
        <button type="submit" className={styles.cta} disabled={!ok}>
          <Check size={22} /> {current ? 'Valider' : 'Entrer dans la salle'}
        </button>
        <FullscreenTip />
      </form>
    </div>
  )
}
