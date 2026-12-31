import type { AppDatabase, AutoRule, Lineup, Match, Member, Player, Role, Rule, Score } from '../types'
import { lang } from '../i18n'
import { defaultSettings, pairId } from './game'

export const MEMBER_COLORS = ['#1f5fbf', '#c0506a', '#2f7d5b', '#7a55b5', '#e0a93e', '#b0520f', '#2b7f8c', '#8a5a44']

/** Bonus e malus di partenza: chi organizza li cambia come vuole. */
const RULES: Array<[id: string, it: string, en: string, icon: string, points: number, auto?: AutoRule]> = [
  ['r-ace', 'Ace', 'Ace', '🎯', 3],
  ['r-block', 'Muro punto', 'Block point', '🧱', 2],
  ['r-attack', 'Attacco vincente', 'Attack point', '💥', 1],
  ['r-dig', 'Difesa spettacolare', 'Spectacular dig', '🤸', 1],
  ['r-setpoint', 'Punto che chiude il set', 'Set-winning point', '🔑', 2],
  ['r-mvp', 'Migliore in campo', 'Player of the match', '⭐', 5],
  ['r-win', 'Vittoria', 'Win', '🏆', 2, 'win'],
  ['r-clean', 'Vittoria 3–0', '3–0 win', '🧹', 1, 'cleanWin'],
  ['r-snack', 'Porta da bere per il terzo tempo', 'Brings post-match drinks', '🍻', 2],
  ['r-serve', 'Battuta sbagliata', 'Service error', '🥅', -1],
  ['r-out', 'Attacco fuori o a rete', 'Attack error', '📏', -0.5],
  ['r-receive', 'Errore in ricezione', 'Reception error', '🫣', -1],
  ['r-net', 'Invasione', 'Net or line fault', '🚧', -1],
  ['r-yellow', 'Cartellino giallo', 'Yellow card', '🟨', -2],
  ['r-red', 'Cartellino rosso', 'Red card', '🟥', -4],
  ['r-late', 'In ritardo al riscaldamento', 'Late for warm-up', '⏰', -1],
  ['r-kit', 'Dimentica la divisa', 'Forgets the kit', '👕', -3],
]

export const defaultRules = (now = Date.now()): Rule[] => RULES.map(([id, it, en, icon, points, auto]) => ({ id, name: lang() === 'en' ? en : it, icon, points, ...(auto ? { auto } : {}), updatedAt: now }))

export function createEmptyDb(leagueName: string, teamName: string): AppDatabase {
  const now = Date.now()
  return { schema: 1, leagueName, members: [], players: [], rules: defaultRules(now), matches: [], scores: [], lineups: [], settings: defaultSettings(teamName), settingsUpdatedAt: now, tombstones: {}, lastUpdated: now }
}

const DAY = 86_400_000
/** Numeri «a caso» ma sempre uguali: la demo è identica a ogni ripristino. */
function dice(seed: number): () => number {
  let s = seed
  return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296 }
}

/** Lega d'esempio con nomi inventati: quattro giornate giocate e due in calendario. */
export function createDemoDb(now = Date.now()): AppDatabase {
  const db = createEmptyDb('Lega del Terzo Tempo', 'Avvolo Volley')
  const at = (days: number, hour: number) => { const d = new Date(now + days * DAY); d.setHours(hour, 0, 0, 0); return d.getTime() }
  const old = now - 60 * DAY

  const members: Array<[string, string]> = [['Giulia', 'Le Bombe a Mano'], ['Marco', 'Muro di Gomma'], ['Sara', 'Palla Avvelenata'], ['Luca', 'Bagher e Birra'], ['Elena', 'Schiaccia Sassi']]
  db.members = members.map(([name, squad], i): Member => ({ id: `m-${i}`, name, squad, color: MEMBER_COLORS[i], ...(i === 0 ? { admin: true } : {}), updatedAt: old }))

  const players: Array<[string, number, Role, number, number]> = [
    ['Tommaso Riva', 1, 'P', 6, 12], ['Davide Conti', 7, 'P', 5, 8], ['Andrea Fabbri', 9, 'O', 6.5, 16], ['Pietro Gallo', 14, 'O', 5.5, 9],
    ['Matteo Serra', 4, 'S', 6.5, 15], ['Nicola Ferri', 11, 'S', 6, 12], ['Simone Leone', 8, 'S', 5.5, 9], ['Fabio Neri', 13, 'S', 5, 6],
    ['Giorgio Testa', 5, 'C', 6, 11], ['Paolo Villa', 10, 'C', 6, 10], ['Enrico Sala', 17, 'C', 5, 6], ['Dario Longo', 3, 'L', 6.5, 11],
  ]
  db.players = players.map(([name, number, role, base, price], i): Player => ({ id: `p-${i}`, name, number, role, mascot: 'boy', base, price, updatedAt: old }))

  const games: Array<[string, boolean, number, number?, number?]> = [
    ['Pallavolo Ripalta', true, -28, 3, 1], ['Volley Montecchio', false, -21, 0, 3], ['Dopolavoro Volley', true, -14, 3, 0], ['Virtus Borgo', false, -7, 3, 2],
    ['Asd Lungofiume', true, 3], ['Pallavolo Ripalta', false, 10],
  ]
  db.matches = games.map(([opponent, home, days, us, them], i): Match => {
    const start = at(days, 20)
    return { id: `g-${i}`, opponent, home, place: home ? 'Palestra comunale' : undefined, at: start, lockAt: start, ...(us !== undefined ? { us, them, publishedAt: start + 3 * 3_600_000, frozen: { rules: db.rules, captain: db.settings.captain, votes: true } } : {}), by: 'm-0', updatedAt: old }
  })

  const roll = dice(42)
  const grade = dice(7)
  const upTo = (n: number) => Math.floor(roll() * (n + 1))
  for (const m of db.matches.filter((x) => x.publishedAt)) {
    const mvp = upTo(db.players.length - 1)
    db.players.forEach((p, i) => {
      const played = i === mvp || roll() > 0.18
      const ev: Record<string, number> = {
        'r-ace': upTo(p.role === 'L' ? 0 : 2), 'r-block': upTo(p.role === 'C' ? 3 : p.role === 'L' ? 0 : 1), 'r-attack': upTo({ P: 2, O: 9, S: 7, C: 5, L: 0 }[p.role]),
        'r-dig': upTo(p.role === 'L' ? 5 : 1), 'r-serve': upTo(p.role === 'L' ? 0 : 3), 'r-out': upTo(p.role === 'L' ? 0 : 3), 'r-receive': upTo(['L', 'S'].includes(p.role) ? 2 : 0),
        'r-mvp': i === mvp ? 1 : 0, 'r-late': roll() > 0.92 ? 1 : 0,
      }
      const vote = p.base + Math.floor(grade() * 5) * 0.5 - 1
      db.scores.push({ id: pairId(m.id, p.id), matchId: m.id, playerId: p.id, played, ...(played ? { vote } : {}), base: p.base, events: played ? Object.fromEntries(Object.entries(ev).filter(([, n]) => n > 0)) : {}, updatedAt: m.at } satisfies Score)
    })
  }

  const squads = [[0, 4, 6, 8, 10, 11, 7], [1, 2, 5, 7, 9, 11, 10], [0, 3, 4, 7, 8, 9, 10], [1, 2, 4, 9, 10, 6, 7], [0, 3, 5, 6, 8, 11, 7]]
  squads.forEach((ids, i) => {
    for (const g of [0, 2]) {
      const m = db.matches[g]
      const starters = ids.slice(0, 6).map((n) => `p-${n}`)
      db.lineups.push({ id: pairId(m.id, `m-${i}`), matchId: m.id, memberId: `m-${i}`, playerIds: starters, captainId: starters[(i + g) % 6], reserveId: `p-${ids[6]}`, updatedAt: m.lockAt - DAY } satisfies Lineup)
    }
  })
  return db
}
