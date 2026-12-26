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
  ken: 'ErXwobaYiN019PkySvjV', // Antoni — net, posé ; crie bien les kiai
  mantis: 'N2lVS1w4EtoT3dr4eOWO', // Callum — sourd, intense (derrière le masque)
  lotus: 'MF3mGyEYCl7XYWbV9V6O', // Elli — claire, précise (Wing Chun)
  jinsoo: 'pNInz6obpgDQGcFmaJgB', // Adam — masculin, un peu grave (ivresse)
  zumbi: 'VR6AewLTigWG4xSOukaG', // Arnold — masculin, posé, chaleureux (capoeira)
  cartes: 'IKne3meq5aSn9XLyUdCD', // Charlie — annonceur des jeux de cartes
}

/**
 * Répliques jouées dans le jeu. `sweep` (balayage qui fait tomber) et `kiai1..n` (cris d'effort sur les
 * techniques et les fins de combo, cf. KIAI dans src/audio/voices.ts) n'existent que pour Ken.
 */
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
  // Karaté full contact (Kyokushin)
  ken: {
    entrance: 'Un coup. Une victoire. Osu !',
    special: 'Ichigeki !',
    sweep: 'Au sol !',
    win: 'Osu. Merci pour le combat.',
    ko: 'Je me relèverai.',
    kiai1: 'Kiaï !',
    kiai2: 'Osu !',
    kiai3: 'Haaa !',
    kiai4: 'Seiya !',
  },
  // Wing Chun aux couteaux papillon (Koffi)
  mantis: {
    entrance: 'Deux lames, une seule ligne : la mienne.',
    special: 'Rafale !',
    win: 'Ligne centrale. Fin de l’histoire.',
    ko: 'Je… reviendrai.',
  },
  // Wing Chun & Aïkido
  lotus: {
    entrance: 'Ta force sera ta chute.',
    special: 'Dragon !',
    win: 'Dévié. Terminé.',
    ko: 'J’ai… mal lu.',
  },
  // Zui Quan (homme ivre)
  jinsoo: {
    entrance: 'Je ne tombe jamais… je change de place.',
    special: 'Immortels !',
    win: 'Santé. À la prochaine.',
    ko: 'Encore… une gorgée.',
  },
  // Capoeira (répliques du capoeiriste, autrefois en réserve)
  zumbi: {
    entrance: 'Tu frappes dans le vide. Moi, je danse.',
    special: 'Roda de Fogo !',
    sweep: 'Au tapis.',
    win: 'La roda est à moi.',
    ko: "La danse s'arrête.",
  },
  // Annonceur des jeux de cartes (src/audio/cartes.ts) ; « Kemss » : le s se prononce
  cartes: {
    derniere: 'Dernière carte !',
    oubli: 'Oubli !',
    kems: 'Kemss !',
    double: 'Double Kemss !',
    contre: 'Contre Kemss !',
    rate: 'Raté !',
    grille: 'Grillé !',
    renvoi: 'Renvoyé !',
    encaisse: 'Aïe, aïe, aïe !',
    manche: 'Manche gagnée !',
  },
}

/** Réglages de voix : répliques (lecture posée) et cris (kiai : plus instables, plus expressifs). */
const SPOKEN = { stability: 0.45, similarity_boost: 0.8, style: 0.35, use_speaker_boost: true }
const SHOUT = { stability: 0.25, similarity_boost: 0.75, style: 0.85, use_speaker_boost: true }

function key() {
  const raw = readFileSync(join(ROOT, '.env'), 'utf8')
  const line = raw.split('\n').find((l) => l.startsWith('ELEVENLABS_API_KEY='))
  const value = line?.slice('ELEVENLABS_API_KEY='.length).trim().replace(/^["']|["']$/g, '')
  if (!value) throw new Error('ELEVENLABS_API_KEY manquante dans .env')
  return value
}

async function speak(apiKey, voiceId, text, settings) {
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
      voice_settings: settings,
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
  const mp3 = await speak(apiKey, voiceId, text, line.startsWith('kiai') || id === 'cartes' ? SHOUT : SPOKEN)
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
