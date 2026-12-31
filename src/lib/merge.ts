import { t } from '../i18n'
import type { AppDatabase } from '../types'
import { defaultSettings } from './game'

interface Versioned { id: string; updatedAt: number }

/** Unisce due elenchi: per ogni elemento vince la modifica più recente; gli eliminati restano eliminati. */
function mergeList<T extends Versioned>(a: T[], b: T[], tombstones: Record<string, number>): T[] {
  const map = new Map<string, T>()
  for (const item of [...a, ...b]) {
    const cur = map.get(item.id)
    if (!cur || item.updatedAt > cur.updatedAt) map.set(item.id, item)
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
  const matches = mergeList(local.matches, remote.matches, tombstones)
  const alive = new Set(matches.map((m) => m.id))
  return {
    schema: 1,
    leagueName: base.leagueName,
    settings: base.settings,
    settingsUpdatedAt: base.settingsUpdatedAt,
    members: mergeList(local.members, remote.members, tombstones),
    players: mergeList(local.players, remote.players, tombstones),
    rules: mergeList(local.rules, remote.rules, tombstones),
    matches,
    // punteggi e formazioni di una partita eliminata se ne vanno con lei
    scores: mergeList(local.scores, remote.scores, tombstones).filter((s) => alive.has(s.matchId)),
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
