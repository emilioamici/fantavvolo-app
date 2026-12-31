import { t } from '../i18n'
import type { AppDatabase, Match, Member, Score, ScoreEvent, Stamps } from '../types'
import { defaultSettings } from './game'

interface Versioned { id: string; updatedAt: number }
interface Stamped extends Versioned { stamps?: Stamps }
type Groups<T> = Record<string, readonly (keyof T)[]>

/** Campi che più persone cambiano nello stesso momento: ogni gruppo si unisce per conto suo, gli altri seguono l'elemento più recente. */
export const MEMBER_GROUPS: Groups<Member> = { role: ['admin', 'manager'] }
export const MATCH_GROUPS: Groups<Match> = { result: ['us', 'them'], closed: ['publishedAt', 'frozen'] }
export const SCORE_GROUPS: Groups<Score> = { played: ['played'], base: ['base'], vote: ['vote'], events: ['events'] }

const stampOf = (x: Stamped, group: string): number => x.stamps?.[group] ?? x.updatedAt

/** Applica una modifica e segna quali gruppi sono cambiati davvero: una copia vecchia salvata per altro non riporta indietro il resto. */
export function touch<T extends Stamped>(cur: T, patch: Partial<T>, groups: Groups<T>, now = Date.now()): T {
  const next: T = { ...cur, ...patch, updatedAt: now }
  next.stamps = Object.fromEntries(Object.entries(groups).map(([g, keys]) => [g, keys.some((k) => stable(cur[k]) !== stable(next[k])) ? now : stampOf(cur, g)]))
  return next
}

/** Unisce due copie dello stesso elemento, gruppo per gruppo. */
const byGroups = <T extends Stamped>(groups: Groups<T>) => (a: T, b: T): T => {
  const [win, lose] = b.updatedAt > a.updatedAt ? [b, a] : [a, b]
  if (!win.stamps && !lose.stamps) return win
  const out: T = { ...win, stamps: {} }
  for (const [g, keys] of Object.entries(groups)) {
    if (stampOf(lose, g) > stampOf(win, g)) for (const k of keys) out[k] = lose[k]
    out.stamps![g] = Math.max(stampOf(lose, g), stampOf(win, g))
  }
  return out
}

/** Punteggi: oltre ai gruppi, si sommano i tocchi registrati dai due dispositivi (un tocco annullato resta annullato). */
const mergeScore = (a: Score, b: Score): Score => {
  const out = byGroups(SCORE_GROUPS)(a, b)
  if (!a.log && !b.log) return out
  const log: Record<string, ScoreEvent> = { ...a.log }
  for (const [id, e] of Object.entries(b.log ?? {})) if (!log[id]?.off) log[id] = e
  return { ...out, log }
}

/** Unisce due elenchi: per ogni elemento vince la modifica più recente (o `join`, se c'è); gli eliminati restano eliminati. */
function mergeList<T extends Versioned>(a: T[], b: T[], tombstones: Record<string, number>, join = (x: T, y: T): T => (y.updatedAt > x.updatedAt ? y : x)): T[] {
  const map = new Map<string, T>()
  for (const item of [...a, ...b]) {
    const cur = map.get(item.id)
    map.set(item.id, cur ? join(cur, item) : item)
  }
  return [...map.values()]
    .filter((x) => !(tombstones[x.id] !== undefined && tombstones[x.id] >= x.updatedAt))
    .sort((x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0))
}

/** Merge elemento per elemento: due persone possono cambiare cose diverse nello stesso momento senza perdere nulla. */
export function mergeDb(local: AppDatabase, remote: AppDatabase): AppDatabase {
  const tombstones: Record<string, number> = { ...remote.tombstones }
  for (const [k, v] of Object.entries(local.tombstones)) tombstones[k] = Math.max(tombstones[k] ?? 0, v)
  const base = local.settingsUpdatedAt > remote.settingsUpdatedAt ? local : remote
  const matches = mergeList(local.matches, remote.matches, tombstones, byGroups(MATCH_GROUPS))
  const alive = new Set(matches.map((m) => m.id))
  return {
    schema: 1,
    leagueName: base.leagueName,
    settings: base.settings,
    settingsUpdatedAt: base.settingsUpdatedAt,
    members: mergeList(local.members, remote.members, tombstones, byGroups(MEMBER_GROUPS)),
    players: mergeList(local.players, remote.players, tombstones),
    rules: mergeList(local.rules, remote.rules, tombstones),
    matches,
    // punteggi e formazioni di una partita eliminata se ne vanno con lei
    scores: mergeList(local.scores, remote.scores, tombstones, mergeScore).filter((s) => alive.has(s.matchId)),
    lineups: mergeList(local.lineups, remote.lineups, tombstones).filter((l) => alive.has(l.matchId)),
    tombstones,
    lastUpdated: Math.max(local.lastUpdated, remote.lastUpdated),
  }
}

/** JSON con le chiavi in ordine: due database uguali danno lo stesso testo. */
const stable = (v: unknown): string => JSON.stringify(v, (_k, x: unknown) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x))

/** Confronto del contenuto ignorando `lastUpdated` e l'ordine. */
export function sameContent(a: AppDatabase, b: AppDatabase): boolean {
  const norm = (d: AppDatabase) => stable({ ...mergeDb(d, d), lastUpdated: 0 })
  return norm(a) === norm(b)
}

/** Validazione minima di un file scaricato da Drive. */
export function parseDb(raw: unknown): AppDatabase {
  const d = raw as Partial<AppDatabase> | null
  if (!d || typeof d !== 'object' || !Array.isArray(d.members) || !Array.isArray(d.players) || !Array.isArray(d.matches)) {
    throw new Error(t('Il file non è un database Fantavvolo valido.'))
  }
  return {
    schema: 1,
    leagueName: d.leagueName ?? 'Fantavvolo',
    members: d.members,
    players: d.players,
    rules: d.rules ?? [],
    matches: d.matches,
    scores: d.scores ?? [],
    lineups: d.lineups ?? [],
    settings: { ...defaultSettings(''), ...d.settings },
    settingsUpdatedAt: d.settingsUpdatedAt ?? 0,
    tombstones: d.tombstones ?? {},
    lastUpdated: d.lastUpdated ?? 0,
  }
}
