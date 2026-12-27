/**
 * Test de fumée du serveur de salle (server/room.ts) : pairing, hôte, étapes, relais, reconnexion, mode solo.
 * Lancer : npm run check:room
 */
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { Db } from '../server/db'
import { adminPage } from '../server/admin'
import { Hub, type Peer } from '../server/room'
import { Inbox, STALE } from '../src/net/inbox'
import type { BusMsg, RoomView } from '../src/net/protocol'
import { BoxingSim } from '../src/game/boxe/sim'
import { ACTION_IDS, KITS, buttonMove } from '../src/game/boxe/kits'

function assert(cond: unknown, msg: string) {
  if (!cond) throw new Error(`ÉCHEC : ${msg}`)
}

let clock = 0
const dossier = mkdtempSync(path.join(tmpdir(), 'arcade-db-'))
process.on('exit', () => rmSync(dossier, { recursive: true, force: true }))
const db = new Db(dossier)
const hub = new Hub({ baseUrl: () => 'http://192.168.1.20:5173', now: () => clock * 1000, db })

class FakePeer implements Peer {
  inbox: BusMsg[] = []
  constructor(public id: string) {}
  send(m: BusMsg) {
    this.inbox.push(m)
  }
  last<T extends BusMsg['t']>(t: T) {
    return [...this.inbox].reverse().find((m) => m.t === t) as Extract<BusMsg, { t: T }> | undefined
  }
  view(): RoomView {
    return this.last('room')!.v
  }
  say(m: BusMsg) {
    hub.message(this, m)
  }
}

// ── Console : création de la salle ──
const tv = new FakePeer('tv')
tv.say({ t: 'hello-console' })
const code = tv.last('welcome')!.code
assert(/^\d{4}$/.test(code), 'code à 4 chiffres')
assert(tv.view().joinUrl === `http://192.168.1.20:5173/play?room=${code}`, 'adresse LAN dans le QR code')

// ── Mauvais code ──
const lost = new FakePeer('lost')
lost.say({ t: 'hello-pad', room: '0000' === code ? '1111' : '0000' })
assert(lost.last('error')?.code === 'no-room', 'code inconnu refusé')

// ── Mode solo : un seul téléphone ──
const a = new FakePeer('a')
a.say({ t: 'hello-pad', room: code })
const tokenA = a.last('welcome')!.token
a.say({ t: 'join', name: 'Lucas', slot: 2 })
assert(a.last('welcome')!.slot === 2, 'place choisie attribuée')
assert(tv.view().slots[2]?.host, 'premier téléphone = hôte')
assert(tv.view().bots.count === 1, 'un joueur seul : 1 bot proposé par défaut')
a.say({ t: 'host', cmd: 'lancer' })
assert(tv.view().stage === 'salon', 'pas de lancement sans joueur prêt')
a.say({ t: 'ready', ready: true })
a.say({ t: 'host', cmd: 'lancer' })
let v = tv.view()
assert(v.stage === 'choix', 'solo + 1 bot : lancement autorisé')
assert(v.roster.length === 2 && v.roster.filter((r) => r.bot).length === 1, 'roster : le joueur et son bot')
assert(v.roster.find((r) => r.bot)!.slot !== 2, 'le bot prend une couleur libre')

// Relais : les ordres de la manette arrivent à la console avec la vraie place
a.say({ t: 'pick', p: 5, char: 'nova', locked: true })
assert(tv.last('pick')?.p === 2, 'le serveur impose la place réelle')
tv.say({ t: 'select', picks: [], timeLeft: 12, done: false })
assert(a.last('select')?.timeLeft === 12, 'diffusion de la console vers les manettes')

tv.say({ t: 'advance', from: 'choix' })
assert(tv.view().stage === 'tutoriel', 'choix → tutoriel')
tv.say({ t: 'advance', from: 'choix' })
assert(tv.view().stage === 'tutoriel', 'advance périmé ignoré')
tv.say({ t: 'advance', from: 'tutoriel' })
assert(tv.view().stage === 'combat', 'tutoriel → combat')
// Coupure réseau de la console (même page) : la partie continue
tv.say({ t: 'hello-console', token: tv.last('welcome')!.token, resume: true })
assert(tv.view().stage === 'combat', 'console reconnectée après une coupure : le combat continue')
// « Passer » les entrées : relayé à la console pour l'hôte (seul joueur ici)
a.say({ t: 'skip', p: 5 })
assert(tv.last('skip')?.p === 2, 'passer : relayé par le serveur avec la place réelle')
// Boutons d'attaque de la manette : relayés tels quels, avec la place réelle du joueur
for (const id of ACTION_IDS) {
  a.say({ t: 'action', p: 5, a: id })
  const got = tv.last('action')
  assert(got?.p === 2 && got.a === id, `bouton ${id} relayé à la console`)
}
// Saisie : relayée elle aussi avec la place réelle
a.say({ t: 'grab', p: 5 })
assert(tv.last('grab')?.p === 2, 'saisie relayée à la console')
{
  // Le message relayé lance bien le coup du kit côté console
  const fight = new BoxingSim(tv.view().roster.map((r) => ({ ...r, char: 'ken' as const })))
  fight.phase = 'fight'
  for (const id of ACTION_IDS) {
    const f = fight.fighters[0]
    f.state = 'idle'
    f.stamina = 100
    f.cds = [0, 0, 0]
    f.basicCd = 0
    f.buf = []
    a.say({ t: 'action', p: 0, a: id })
    fight.action(0, tv.last('action')!.a)
    assert(f.state === 'move' && f.move?.id === buttonMove(KITS.ken, id).id, `bouton ${id} : le coup du kit part`)
  }
}
{
  const roster = tv.view().roster.map((r, i) => ({ ...r, char: i ? ('titan' as const) : ('kobra' as const) }))
  const intro = new BoxingSim(roster, { entrance: true })
  assert(intro.phase === 'entrance' && intro.entranceTime === 6, 'entrées de 6 s à 2 combattants')
  intro.skipEntrance()
  assert(intro.phase === 'intro', 'passer : fin des entrées')
  const full = new BoxingSim(roster, { entrance: true })
  let seen = 0
  full.on((e) => void (e.type === 'entrance' && (seen = e.who)))
  for (let i = 0; i < 30 * 20 && full.phase === 'entrance'; i++) full.step(1 / 30)
  assert(seen === 2 && full.phase !== 'entrance', 'entrées puis écran VS (who = nombre de combattants)')
}

// La simulation tourne sur la console : un combat solo contre un bot se termine
const sim = new BoxingSim(
  tv.view().roster.map((r, i) => ({ ...r, char: i ? 'titan' : 'kobra' })),
  { entrance: false },
)
let over = false
sim.on((e) => {
  if (e.type === 'over') over = true
})
for (let i = 0; i < 30 * 60 * 6 && !over; i++) sim.step(1 / 30)
assert(over, 'le match contre le bot se termine (le joueur immobile perd)')
assert(sim.phase === 'matchEnd', 'pas de relance automatique après la victoire')
const result = sim.result()
assert(result.ranking[0].bot, 'le bot gagne contre un joueur immobile')
tv.say({ t: 'result', r: result })
tv.say({ t: 'advance', from: 'combat' })
assert(a.view().stage === 'podium' && a.view().result?.winner === result.winner, 'podium et résultat sur le téléphone')

// Rejouer : mêmes joueurs, sans tutoriel
a.say({ t: 'host', cmd: 'rejouer' })
v = a.view()
assert(v.stage === 'choix' && v.quick && v.game === 2, 'rejouer → choix, mode rapide')
tv.say({ t: 'advance', from: 'choix' })
assert(tv.view().stage === 'combat', 'rejouer : tutoriel sauté')
a.say({ t: 'host', cmd: 'salon' })
assert(tv.view().stage === 'salon' && tv.view().roster.length === 0, 'retour au salon')

// ── Deuxième joueur, hôte, reconnexion ──
const b = new FakePeer('b')
b.say({ t: 'hello-pad', room: code })
b.say({ t: 'join', name: 'Léa', slot: 2 })
assert(b.last('error')?.code === 'slot-taken', 'couleur déjà prise refusée')
b.say({ t: 'join', name: 'Léa', slot: 0 })
b.say({ t: 'ready', ready: true })
assert(tv.view().bots.count === 0, 'à deux joueurs : plus de bot par défaut')
b.say({ t: 'host', cmd: 'lancer' })
assert(tv.view().stage === 'salon', 'seul l’hôte lance')
// Balle du dodgeball : réglage de l'hôte, au salon seulement
assert(tv.view().dodge.ball === 'classic', 'balle classique par défaut')
b.say({ t: 'dodge:settings', s: { ball: 'lightning' } })
assert(tv.view().dodge.ball === 'classic', 'seul l’hôte choisit la balle')
a.say({ t: 'dodge:settings', s: { ball: 'nope' as never } })
assert(tv.view().dodge.ball === 'classic', 'balle inconnue refusée')
a.say({ t: 'dodge:settings', s: { ball: 'lightning' } })
assert(tv.view().dodge.ball === 'lightning', 'l’hôte choisit la balle Éclair')
// Arène de Boxe Royale : réglage de l'hôte, au salon seulement
assert(tv.view().boxe.arena === 'random', 'boxe : arène aléatoire par défaut')
b.say({ t: 'boxe:settings', s: { arena: 'temple' } })
assert(tv.view().boxe.arena === 'random', 'boxe : seul l’hôte choisit l’arène')
a.say({ t: 'boxe:settings', s: { arena: 'nope' as never } })
assert(tv.view().boxe.arena === 'random', 'boxe : arène inconnue refusée')
a.say({ t: 'boxe:settings', s: { arena: 'metro' } })
assert(tv.view().boxe.arena === 'metro', 'boxe : l’hôte choisit la Station fantôme')
// Écran de choix de l'arène : l'hôte l'ouvre (jeux à arènes seulement), la TV le voit, il se ferme tout seul
assert(!tv.view().arenaPick, 'écran d’arène fermé par défaut')
b.say({ t: 'arena:screen', open: true })
assert(!tv.view().arenaPick, 'écran d’arène : seul l’hôte l’ouvre')
a.say({ t: 'arena:screen', open: true })
assert(tv.view().arenaPick, 'écran d’arène : l’hôte l’ouvre')
a.say({ t: 'boxe:settings', s: { arena: 'tokyo' } })
assert(tv.view().arenaPick && tv.view().boxe.arena === 'tokyo', 'écran d’arène : le choix se fait écran ouvert')
a.say({ t: 'mode', mode: 'quiz' })
assert(!tv.view().arenaPick, 'écran d’arène : fermé au changement de jeu')
a.say({ t: 'arena:screen', open: true })
assert(!tv.view().arenaPick, 'écran d’arène : refusé pour le quiz (pas d’arène)')
a.say({ t: 'mode', mode: 'boxe' })
a.say({ t: 'arena:screen', open: true })
a.say({ t: 'arena:screen', open: false })
assert(!tv.view().arenaPick, 'écran d’arène : l’hôte le ferme')
a.say({ t: 'boxe:settings', s: { arena: 'metro' } })
// Arène du dodgeball : même règle, sans toucher à la balle
assert(tv.view().dodge.arena === 'random', 'dodgeball : arène aléatoire par défaut')
b.say({ t: 'dodge:settings', s: { arena: 'plage' } })
assert(tv.view().dodge.arena === 'random', 'dodgeball : seul l’hôte choisit l’arène')
a.say({ t: 'dodge:settings', s: { arena: 'nope' as never } })
assert(tv.view().dodge.arena === 'random', 'dodgeball : arène inconnue refusée')
a.say({ t: 'dodge:settings', s: { arena: 'toit' } })
assert(tv.view().dodge.arena === 'toit' && tv.view().dodge.ball === 'lightning', 'l’hôte choisit le toit, la balle ne change pas')
// Arène de Chat & Souris : réglage de l'hôte, au salon seulement
assert(tv.view().chase.arena === 'random', 'arène aléatoire par défaut')
b.say({ t: 'chase:settings', s: { arena: 'dojo' } })
assert(tv.view().chase.arena === 'random', 'seul l’hôte choisit l’arène')
a.say({ t: 'chase:settings', s: { arena: 'nope' as never } })
assert(tv.view().chase.arena === 'random', 'arène inconnue refusée')
a.say({ t: 'chase:settings', s: { arena: 'cargo' } })
assert(tv.view().chase.arena === 'cargo', 'l’hôte choisit le Cargo Dock')
a.say({ t: 'host', cmd: 'lancer' })
assert(tv.view().stage === 'choix' && tv.view().roster.length === 2, 'deux humains, sans bot')
tv.say({ t: 'advance', from: 'choix' })
tv.say({ t: 'advance', from: 'tutoriel' })

// Chat & Souris : pronostics et encouragements relayés à la console, avec la place réelle de l'expéditeur
b.say({ t: 'chase:vote', p: 5, for: 2 })
assert(tv.last('chase:vote')?.p === 0 && tv.last('chase:vote')?.for === 2, 'pronostic relayé, expéditeur vérifié')
a.say({ t: 'chase:cheer', p: 2, for: 0 })
assert(tv.last('chase:cheer')?.p === 2 && tv.last('chase:cheer')?.for === 0, 'encouragement relayé')
// Dodgeball : actions d'un éliminé relayées à la console, avec la place réelle de l'expéditeur
b.say({ t: 'dodge:ghost', p: 4, act: 'jam', target: 2 })
assert(tv.last('dodge:ghost')?.p === 0 && tv.last('dodge:ghost')?.target === 2, 'action d’éliminé relayée, expéditeur vérifié')
b.say({ t: 'dodge:kick', p: 3, act: 'press' })
assert(tv.last('dodge:kick')?.p === 0 && tv.last('dodge:kick')?.act === 'press', 'tir au pied relayé, expéditeur vérifié')

// Veille de 10 s : même navigateur, même place
hub.disconnect(a)
clock += 10
hub.tick()
assert(tv.view().slots[2]?.connected === false && tv.view().slots[2]?.graceLeft === 20, 'place gardée, compte à rebours')
assert(tv.view().slots[0]?.host, 'l’hôte suivant prend la main pendant la coupure')
const a2 = new FakePeer('a2')
a2.say({ t: 'hello-pad', room: code, token: tokenA })
assert(a2.last('welcome')!.slot === 2 && tv.view().slots[2]?.connected, 'reprise de la place en moins de 30 s')
assert(tv.view().slots[2]?.host, 'le premier arrivé redevient l’hôte')

// Deuxième onglet avec le même jeton : nouveau joueur, pas de vol de place
const a3 = new FakePeer('a3')
a3.say({ t: 'hello-pad', room: code, token: tokenA })
assert(a3.last('welcome')!.slot === null && a3.last('welcome')!.token !== tokenA, 'jeton déjà utilisé : nouvelle identité')

// Retour rapide : le serveur croit encore l'ancienne connexion vivante. Même onglet : la place est reprise
{
  const c = new FakePeer('c1') as FakePeer & Peer
  let dropped = false
  c.drop = () => void (dropped = true)
  c.say({ t: 'hello-pad', room: code, tab: 'onglet-1' })
  const tok = c.last('welcome')!.token
  c.say({ t: 'join', name: 'Zoé', slot: 4 })
  const c2 = new FakePeer('c2')
  c2.say({ t: 'hello-pad', room: code, token: tok, tab: 'onglet-1' })
  assert(c2.last('welcome')!.slot === 4 && c2.last('welcome')!.token === tok, 'retour rapide, même onglet : même place')
  assert(dropped, 'ancienne connexion fermée')
  hub.disconnect(c)
  assert(tv.view().slots[4]?.connected, 'la fin tardive de l’ancienne connexion ne touche pas la place')
  const other = new FakePeer('c3')
  other.say({ t: 'hello-pad', room: code, token: tok, tab: 'onglet-2' })
  assert(other.last('welcome')!.slot === null && other.last('welcome')!.token !== tok, 'autre onglet : nouveau joueur')
  // Mise en relation directe et mesure de l'aller-retour, avec la place réelle
  c2.say({ t: 'rtc', p: 0, id: 'x', d: { type: 'offer', sdp: 'v=0' } })
  assert(tv.last('rtc')?.p === 4, 'offre relayée à la console, place vérifiée')
  tv.say({ t: 'rtc', p: 4, id: 'x', d: { type: 'answer', sdp: 'v=0' } })
  assert(c2.last('rtc')?.d.type === 'answer' && !b.last('rtc'), 'réponse remise à la bonne manette seulement')
  c2.say({ t: 'ping', p: 0, at: 12 })
  tv.say({ t: 'pong', p: tv.last('ping')!.p, at: 12 })
  assert(c2.last('pong')?.at === 12, 'aller-retour mesurable hors combat')
  hub.disconnect(c2)
  hub.disconnect(other)
}

// Même appui par les deux chemins : joué une fois ; direction en retard ignorée ; coup resté bloqué ignoré
{
  const inbox = new Inbox()
  const at = (t: 'action' | 'input' | 'pick', n: number, sent: number, sid = 's') => ({ t, k: [sid, n, sent] }) as unknown as BusMsg
  assert(inbox.accept(0, at('action', 1, 0), 1000), 'premier arrivé : joué')
  assert(!inbox.accept(0, at('action', 1, 0), 1060), 'deuxième chemin : ignoré')
  assert(inbox.accept(1, at('action', 1, 0), 1060), 'autre manette, même numéro : joué')
  assert(inbox.accept(0, at('input', 3, 100), 1100) && !inbox.accept(0, at('input', 2, 50), 1110), 'direction plus ancienne ignorée')
  assert(!inbox.accept(0, at('action', 4, 200), 1200 + STALE + 100), 'coup resté bloqué : ignoré')
  assert(inbox.accept(0, at('pick', 5, 200), 1200 + STALE + 100), 'un choix en retard compte toujours')
  assert(inbox.accept(0, at('action', 1, 0, 's2'), 5000), 'page rechargée : la numérotation repart')
}

// Coupure de plus de 30 s : place libérée, la console est prévenue
hub.disconnect(b)
clock += 31
hub.tick()
assert(tv.view().slots[0] === null, 'place libérée après 30 s')
assert(tv.last('gone')?.p === 0, 'console prévenue du départ')

// Console rechargée : même salle, retour au salon, places gardées
const tv2 = new FakePeer('tv2')
tv2.say({ t: 'hello-console', token: tv.last('welcome')!.token })
assert(tv2.last('welcome')!.code === code && tv2.view().stage === 'salon' && tv2.view().slots[2], 'console reprise sur la même salle')

// ── Relais des Lanternes : équipes complétées par des bots, réglage du niveau, ordres relayés ──
{
  const con = new FakePeer('con')
  con.say({ t: 'hello-console' })
  const room = con.last('welcome')!.code
  const pads = Array.from({ length: 6 }, (_, i) => {
    const p = new FakePeer(`relais-${i}`)
    p.say({ t: 'hello-pad', room })
    p.say({ t: 'join', name: `R${i}`, slot: i })
    return p
  })
  const [host, second] = pads
  second.say({ t: 'mode', mode: 'relais' })
  assert(con.view().mode === 'boxe', 'seul l’hôte choisit le jeu')
  host.say({ t: 'mode', mode: 'relais' })
  host.say({ t: 'relais:settings', s: { niveau: 6 as never } })
  assert(con.view().relais.niveau === 5, 'nombre de sections pair refusé')
  host.say({ t: 'relais:settings', s: { niveau: 9 } })
  assert(con.view().relais.niveau === 9, 'niveau choisi par l’hôte')
  host.say({ t: 'relais:settings', s: { map: 'lune' as never, jouee: 'neige' } })
  assert(con.view().relais.map === 'crepuscule' && con.view().relais.jouee === 'crepuscule', 'map inconnue refusée, map jouée réservée au serveur')
  host.say({ t: 'relais:settings', s: { map: 'surprise' } })
  assert(con.view().relais.map === 'surprise' && con.view().relais.niveau === 9, '« Surprise » choisie, sections gardées')
  // Salle pleine, un seul joueur prêt : les bots prennent les couleurs de ceux qui ne sont pas prêts
  for (let n = 1; n <= 6; n++) {
    pads[n - 1].say({ t: 'ready', ready: true })
    host.say({ t: 'host', cmd: 'lancer' })
    const r = con.view().roster
    assert(con.view().stage === 'choix' && r.length === (n <= 4 ? 4 : 6), `${n} prêts : équipes complètes`)
    assert(r.filter((x) => !x.bot).length === n && new Set(r.map((x) => x.slot)).size === r.length, `${n} prêts : une place par joueur`)
    if (n === 1) {
      second.say({ t: 'relais:btn', p: 1, jump: true, act: false })
      assert(!con.last('relais:btn'), 'joueur hors partie : ordre ignoré')
    }
    if (n < 6) host.say({ t: 'host', cmd: 'salon' })
  }
  second.say({ t: 'relais:btn', p: 4, jump: true, act: false })
  assert(con.last('relais:btn')?.p === 1, 'boutons relayés, place vérifiée')
  second.say({ t: 'relais:trap', p: 4, id: 'vent' })
  assert(con.last('relais:trap')?.p === 1, 'piège relayé')
  const first = con.view().relais.jouee
  con.say({ t: 'advance', from: 'choix' })
  assert(con.view().stage === 'combat' && !con.view().quick, 'pas de cartes : la salle d’essai se joue dans la partie')
  con.say({ t: 'advance', from: 'combat' })
  assert(con.view().stage === 'podium', 'podium après la partie')
  hub.disconnect(pads[5])
  clock += 31
  hub.tick()
  host.say({ t: 'host', cmd: 'rejouer' })
  assert(con.view().stage === 'choix' && con.view().roster.length === 6 && con.view().roster.filter((x) => x.bot).length === 1, '« Rejouer » : un bot remplace le joueur parti')
  assert(con.view().relais.map === 'surprise' && con.view().relais.jouee !== first, '« Surprise » : autre map à « Rejouer »')
}

// ── Jeux de cartes : main privée, Kem's toujours à 4, changement de jeu au podium ──
{
  const con = new FakePeer('cartes-tv')
  con.say({ t: 'hello-console' })
  const room = con.last('welcome')!.code
  const pads = Array.from({ length: 6 }, (_, i) => {
    const p = new FakePeer(`cartes-${i}`)
    p.say({ t: 'hello-pad', room })
    p.say({ t: 'join', name: `C${i}`, slot: i })
    p.say({ t: 'ready', ready: true })
    return p
  })
  const [host, second] = pads
  host.say({ t: 'mode', mode: 'cartes' })
  assert(con.view().mode === 'cartes', 'mode cartes accepté')
  second.say({ t: 'cartes:settings', s: { jeu: 'rush' } })
  assert(con.view().cartes.jeu === 'huit', 'réglages réservés à l’hôte')
  host.say({ t: 'cartes:settings', s: { jeu: 'poker', tour: 1, kemsScore: 5 } as never })
  assert(con.view().cartes.jeu === 'huit' && con.view().cartes.tour === 20 && con.view().cartes.kemsScore === 5, 'valeurs inconnues refusées, les bonnes gardées')
  host.say({ t: 'cartes:settings', s: { jeu: 'kems' } })
  host.say({ t: 'host', cmd: 'lancer' })
  assert(con.view().stage === 'choix' && con.view().roster.map((r) => r.slot).join() === '0,1,2,3', 'Kem’s à six téléphones : les quatre premiers arrivés jouent')
  con.say({ t: 'advance', from: 'choix' })
  assert(con.view().stage === 'combat', 'choix → partie, sans tutoriel')
  pads.forEach((p) => (p.inbox = []))
  con.say({ t: 'cartes:main', p: 1, m: { slot: 1 } as never })
  assert(second.last('cartes:main') && pads.every((p) => p === second || !p.last('cartes:main')), 'une main n’arrive que sur le téléphone de son joueur')
  second.say({ t: 'cartes:main', p: 0, m: { slot: 0 } as never })
  assert(!host.last('cartes:main') && !con.last('cartes:main'), 'un téléphone n’envoie pas de main')
  second.say({ t: 'cartes:act', p: 4, a: { k: 'renouveler' } })
  assert(con.last('cartes:act')?.p === 1, 'coup relayé, place vérifiée')
  con.say({ t: 'advance', from: 'combat' })
  hub.disconnect(pads[1])
  hub.disconnect(pads[4])
  hub.disconnect(pads[5])
  clock += 31
  hub.tick()
  host.say({ t: 'host', cmd: 'rejouer' })
  assert(con.view().stage === 'choix' && con.view().roster.length === 4 && con.view().roster.filter((r) => r.bot).length === 1, '« Rejouer » au Kem’s : toujours quatre')
  con.say({ t: 'advance', from: 'choix' })
  con.say({ t: 'advance', from: 'combat' })
  second.say({ t: 'cartes:settings', s: { jeu: 'huit' } })
  host.say({ t: 'cartes:settings', s: { jeu: 'rush', tour: 30 } })
  assert(con.view().stage === 'podium' && con.view().cartes.jeu === 'rush' && con.view().cartes.tour === 20, 'au podium, l’hôte change de jeu, et rien d’autre')
  host.say({ t: 'host', cmd: 'rejouer' })
  assert(con.view().stage === 'choix' && con.view().cartesResult === null && con.view().roster.length >= 3, 'autre jeu lancé sans repasser par le salon')
}

// ── Compteur de l'accueil : salles créées et salles en ligne ──
{
  const [made, live] = [db.total(), hub.online()]
  const one = new FakePeer('compte-1')
  one.say({ t: 'hello-console' })
  assert(db.total() === made + 1 && hub.online() === live + 1, 'nouvelle salle comptée')
  hub.disconnect(one)
  assert(hub.online() === live, 'TV coupée : plus en ligne')
  const again = new FakePeer('compte-2')
  again.say({ t: 'hello-console', token: one.last('welcome')!.token })
  assert(db.total() === made + 1 && hub.online() === live + 1, 'TV rechargée : même salle, pas recomptée')
}

// ── Historique : parties finies, abandonnées, redémarrage, total repris ──
{
  const tele = new FakePeer('histo-tv')
  tele.say({ t: 'hello-console' })
  const room = tele.last('welcome')!.code
  const tel = new FakePeer('histo-tel')
  tel.say({ t: 'hello-pad', room })
  tel.say({ t: 'join', name: 'SecretPseudo', slot: 0 })
  tel.say({ t: 'ready', ready: true })
  const derniere = () => db.stats().parties.at(-1)!
  const nombre = () => db.stats().parties.length

  clock += 1
  let avant = nombre()
  tel.say({ t: 'host', cmd: 'lancer' })
  assert(nombre() === avant + 1 && derniere().jeu === 'boxe' && derniere().joueurs === 1 && derniere().bots === 1 && derniere().issue === null, 'partie notée au lancement')
  tele.say({ t: 'advance', from: 'choix' })
  clock += 40
  const debut = derniere().debut
  tele.say({ t: 'result', r: { winner: 0, ranking: [], titles: [] } })
  assert(derniere().issue === 'finie' && derniere().gagnant === 'joueur' && derniere().fin! - debut === 40, 'partie finie, gagnant et durée')
  clock += 5
  tele.say({ t: 'result', r: { winner: 1, ranking: [], titles: [] } })
  assert(derniere().gagnant === 'joueur' && derniere().fin! - debut === 40, 'résultat reçu deux fois : compté une fois')

  tel.say({ t: 'host', cmd: 'salon' })
  avant = nombre()
  tel.say({ t: 'host', cmd: 'lancer' })
  tel.say({ t: 'host', cmd: 'salon' })
  assert(nombre() === avant + 1 && derniere().issue === 'abandonnee', 'retour au salon : partie abandonnée')

  tel.say({ t: 'host', cmd: 'lancer' })
  assert(derniere().issue === null, 'partie ouverte')
  db.reprise()
  assert(derniere().issue === 'abandonnee' && db.stats().salles[0].fin !== null, 'redémarrage : lignes ouvertes fermées')

  const total = db.total()
  db.importe(12)
  db.importe(12)
  assert(db.total() === total + 12, 'import lancé deux fois : compté une fois')

  const tables = JSON.stringify(db.stats())
  assert(!tables.includes('SecretPseudo') && !tables.includes(room + '"'), 'ni pseudo ni code de salle')
  assert(adminPage(db, 1).includes('Boxe Royale'), 'page admin')

  // Salle abandonnée : fermée à la coupure de la TV, pas à sa suppression
  const seule = new FakePeer('histo-seule')
  seule.say({ t: 'hello-console' })
  clock += 100
  hub.disconnect(seule)
  clock += 700
  hub.tick()
  const s = db.stats().salles[0]
  assert(s.fin! - s.creee === 100, 'durée de la salle')
}

console.log('check-room : tous les scénarios passent ✔')
