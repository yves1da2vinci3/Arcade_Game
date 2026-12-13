/**
 * Enregistre les répliques des boxeurs via ElevenLabs Text-to-Speech.
 * La clé est lue dans .env (ELEVENLABS_API_KEY). Elle n'est jamais écrite ailleurs.
 *
 * La clé du projet n'a pas le droit « voice_generation » : on utilise des voix
 * prédéfinies (IDs dans scripts/voice-ids.json), pas Voice Design.
 *
 * Usage : npm run build:voices
 * Relancer n'appelle l'API que pour les fichiers manquants.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

const ROOT = new URL('..', import.meta.url).pathname
const OUT = join(ROOT, 'public/voices')
const IDS = join(ROOT, 'scripts/voice-ids.json')
const API = 'https://api.elevenlabs.io/v1'

/** Voix prédéfinies ElevenLabs accessibles avec la clé du projet (une par boxeur). */
const DEFAULT_IDS = {
  titan: 'TxGEqnHWrfWFTfGW9XjX', // Josh — grave
  nova: 'EXAVITQu4vr4xnSDxMaL', // Bella — claire, jeune
  flash: 'yoZ06aMxZJJ28mfd3POQ', // Sam — rapide, un peu rauque
  kobra: 'AZnzlk1XvdvUeBnXmlld', // Domi — basse, affirmée
  ken: 'ErXwobaYiN019PkySvjV', // Antoni — plus léger, rythmé
}

/** Répliques jouées dans le jeu. `rasteira` n'existe que pour Ken. */
const LINES = {
  titan: {
    entrance: "Un seul coup. C'est tout ce qu'il me faut.",
    special: 'Tonnerre !',
    win: "Il n'en fallait pas plus.",
    ko: 'Pas cette fois.',
  },
  nova: {
    entrance: 'Tu me vois ? Plus maintenant.',
    special: 'Comète !',
    win: 'Trop lente.',
    ko: "Je l'ai pas vue.",
  },
  flash: {
    entrance: "Cligne des yeux. C'est déjà fini.",
    special: 'Éclair !',
    win: 'Déjà fini.',
    ko: 'Trop tard.',
  },
  kobra: {
    entrance: "Le cobra ne prévient qu'une fois.",
    special: 'Sssnap !',
    win: "Je t'avais prévenu.",
    ko: 'Le venin…',
  },
  ken: {
    entrance: 'Tu frappes dans le vide. Moi, je danse.',
    special: 'Compasso !',
    rasteira: 'Au tapis.',
    win: 'La roda est à moi.',
    ko: "La danse s'arrête.",
  },
}

function key() {
  const raw = readFileSync(join(ROOT, '.env'), 'utf8')
  const line = raw.split('\n').find((l) => l.startsWith('ELEVENLABS_API_KEY='))
  const value = line?.slice('ELEVENLABS_API_KEY='.length).trim().replace(/^["']|["']$/g, '')
  if (!value) throw new Error('ELEVENLABS_API_KEY manquante dans .env')
  return value
}

async function speak(apiKey, voiceId, text) {
  const res = await fetch(`${API}/text-to-speech/${voiceId}`, {
    method: 'POST',
    headers: {
      'xi-api-key': apiKey,
      'Content-Type': 'application/json',
      Accept: 'audio/mpeg',
    },
    body: JSON.stringify({
      text,
      model_id: 'eleven_multilingual_v2',
      voice_settings: { stability: 0.45, similarity_boost: 0.8, style: 0.35, use_speaker_boost: true },
    }),
  })
  if (!res.ok) {
    const detail = await res.text()
    throw new Error(`TTS ${voiceId} ${res.status} ${detail.slice(0, 400)}`)
  }
  return Buffer.from(await res.arrayBuffer())
}

async function ensureLine(apiKey, voiceId, id, line, text) {
  const dir = join(OUT, id)
  mkdirSync(dir, { recursive: true })
  const file = join(dir, `${line}.mp3`)
  if (existsSync(file)) return
  console.log(id, line, '…')
  const mp3 = await speak(apiKey, voiceId, text)
  writeFileSync(file, mp3)
  console.log(id, line, mp3.length)
}

const apiKey = key()
mkdirSync(dirname(IDS), { recursive: true })
const saved = existsSync(IDS) ? JSON.parse(readFileSync(IDS, 'utf8')) : {}
const ids = { ...DEFAULT_IDS, ...saved }
writeFileSync(IDS, JSON.stringify(ids, null, 2) + '\n')

for (const id of Object.keys(LINES)) {
  const voiceId = ids[id]
  if (!voiceId) throw new Error(`pas de voice_id pour ${id}`)
  for (const [line, text] of Object.entries(LINES[id])) {
    await ensureLine(apiKey, voiceId, id, line, text)
  }
}
console.log('voix prêtes')
