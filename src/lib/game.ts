import type { AppDatabase, Lineup, Match, Member, Player, Role, Rule, Score, ScoreEvent, Settings } from '../types'
import { locale, t } from '../i18n'

/** Regole del gioco: funzioni pure, senza rete né memoria del browser. */

export const uid = (prefix: string): string => `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`
export const pairId = (matchId: string, other: string): string => `${matchId}_${other}`

export const ROLES: Role[] = ['P', 'O', 'S', 'C', 'L']
export const roleName = (r: Role): string => ({ P: t('Palleggiatore'), O: t('Opposto'), S: t('Schiacciatore'), C: t('Centrale'), L: t('Libero') })[r]
/** Quanti titolari per ruolo quando la lega gioca «per ruoli». */
export const FORMATION: Record<Role, number> = { P: 1, O: 1, S: 2, C: 2, L: 1 }

const round = (n: number): number => Math.round(n * 100) / 100

/* ---------- partite ---------- */
export const byDate = (a: Match, b: Match): number => a.at - b.at || a.id.localeCompare(b.id)
export const isLocked = (m: Match, now = Date.now()): boolean => !!m.publishedAt || now >= m.lockAt
/** Le partite per cui si può ancora schierare, dalla più vicina. */
export const openMatches = (db: AppDatabase, now = Date.now()): Match[] => db.matches.filter((m) => !isLocked(m, now)).sort(byDate)
export const publishedMatches = (db: AppDatabase): Match[] => db.matches.filter((m) => m.publishedAt).sort(byDate)
export const matchTitle = (db: AppDatabase, m: Match): string => (m.home ? `${db.settings.teamName} – ${m.opponent}` : `${m.opponent} – ${db.settings.teamName}`)
export const hasResult = (m: Match): boolean => m.us !== undefined && m.them !== undefined
/** Risultato nell'ordine casa–ospiti, come il titolo. */
export const resultText = (m: Match): string => (hasResult(m) ? (m.home ? `${m.us}–${m.them}` : `${m.them}–${m.us}`) : '')

const LIVE_FOR = 3 * 3_600_000
/** Si sta giocando: dall'inizio, per tre ore, finché non viene chiusa. */
export const isLive = (m: Match, now = Date.now()): boolean => !m.publishedAt && now >= m.at && now < m.at + LIVE_FOR

/** Bonus e malus che valgono per la partita: quelli congelati se è chiusa, altrimenti gli attuali. */
export const rulesFor = (db: AppDatabase, m: Match): Rule[] => m.frozen?.rules ?? db.rules
export const captainFor = (db: AppDatabase, m: Match): number => m.frozen?.captain ?? db.settings.captain

/* ---------- bonus e malus segnati ---------- */
const marks = (s: Score | undefined, ruleId: string): [string, ScoreEvent][] => Object.entries(s?.log ?? {}).filter(([, e]) => e.rule === ruleId && !e.off).sort(([, a], [, b]) => b.at - a.at)
/** Quante volte un giocatore ha preso un bonus o malus. */
export const eventCount = (s: Score | undefined, ruleId: string): number => (s?.events[ruleId] ?? 0) + marks(s, ruleId).length

/** Segna un bonus o malus. A partita iniziata chi lo riceve è per forza sceso in campo; prima (`started` falso) non si sa ancora se giocherà. */
export const addEvent = (s: Score, ruleId: string, by?: string, now = Date.now(), started = true): Partial<Score> => ({ ...(started ? { played: true } : {}), log: { ...s.log, [uid('e')]: { rule: ruleId, at: now, ...(by ? { by } : {}) } } })

/** Toglie un bonus o malus: quel tocco preciso (`eventId`) o l'ultimo segnato. */
export function removeEvent(s: Score, ruleId: string, eventId?: string): Partial<Score> {
  const id = eventId ?? marks(s, ruleId)[0]?.[0]
  if (id) return s.log?.[id] ? { log: { ...s.log, [id]: { ...s.log[id], off: true } } } : {}
  const n = s.events[ruleId] ?? 0
  return n > 0 ? { events: { ...s.events, [ruleId]: n - 1 } } : {}
}

export interface FeedItem { id: string; playerId: string; rule: Rule; at: number; by?: string }
/** I tocchi di una partita, dal più recente. Di chi non gioca restano solo quelli segnati prima dell'inizio. */
export function matchFeed(db: AppDatabase, m: Match): FeedItem[] {
  const rules = new Map(rulesFor(db, m).map((r) => [r.id, r]))
  return db.scores.filter((s) => s.matchId === m.id)
    .flatMap((s) => Object.entries(s.log ?? {}).flatMap(([id, e]): FeedItem[] => { const rule = rules.get(e.rule); return rule && !e.off && (s.played || e.at < m.at) ? [{ id, playerId: s.playerId, rule, at: e.at, by: e.by }] : [] }))
    .sort((a, b) => b.at - a.at || b.id.localeCompare(a.id))
}

/* ---------- voti ---------- */
export const VOTE = { min: 1, max: 10, step: 0.5, start: 6 }
/** Quanti giocatori scesi in campo aspettano ancora il voto. */
export const missingVotes = (db: AppDatabase, m: Match): number => db.scores.filter((s) => s.matchId === m.id && s.played && s.vote === undefined && db.players.some((p) => p.id === s.playerId)).length
/** Chiusa prima che ci fossero i voti: resta com'era, con i punti base. */
const usesBase = (m: Match): boolean => !!m.publishedAt && !m.frozen?.votes
/** Riaprendo una partita di prima dei voti, i punti base diventano il voto: i totali non cambiano finché non si corregge. */
export const reopenedScore = (m: Match, s: Score): Partial<Score> => (usesBase(m) && s.played && s.vote === undefined ? { vote: s.base } : {})

/** Perché la partita non si può ancora chiudere (`null` = si può). */
export function closeProblem(db: AppDatabase, m: Match): string | null {
  if (!hasResult(m) || m.us === m.them) return t('Prima inserisci il risultato.')
  if (!db.scores.some((s) => s.matchId === m.id && s.played)) return t('Prima indica chi ha giocato.')
  const n = missingVotes(db, m)
  return n === 0 ? null : n === 1 ? t('Manca il voto di 1 giocatore.') : t('Mancano i voti di {n} giocatori.', { n })
}

/* ---------- punti di un giocatore ---------- */
export interface Part { rule: Rule; times: number; points: number }
export interface PlayerPoints { /** assente = voto ancora da dare */ vote?: number; /** solo nelle partite chiuse prima dei voti */ base?: number; parts: Part[]; total: number }

const autoApplies = (r: Rule, m: Match): boolean => {
  if (!r.auto || !hasResult(m)) return false
  const won = m.us! > m.them!
  return r.auto === 'win' ? won : r.auto === 'cleanWin' ? won && m.them === 0 : m.us! < m.them!
}

/** Bonus e malus presi, anche da chi non è (ancora) sceso in campo; quelli automatici solo a chi gioca. */
export function eventParts(score: Score | undefined, match: Match, rules: Rule[]): Part[] {
  const parts: Part[] = []
  for (const rule of rules) {
    const times = rule.auto ? (score?.played && autoApplies(rule, match) ? 1 : 0) : eventCount(score, rule.id)
    if (times > 0) parts.push({ rule, times, points: round(rule.points * times) })
  }
  return parts
}
export const sumParts = (parts: Part[]): number => round(parts.reduce((s, p) => s + p.points, 0))

/** Voto + bonus − malus; `null` se non è sceso in campo. Finché manca il voto contano solo bonus e malus. */
export function playerPoints(score: Score | undefined, match: Match, rules: Rule[]): PlayerPoints | null {
  if (!score?.played) return null
  const parts = eventParts(score, match, rules)
  const from = usesBase(match) ? { base: score.base } : { vote: score.vote }
  return { ...from, parts, total: round((from.base ?? from.vote ?? 0) + sumParts(parts)) }
}

/** Punti di tutti i giocatori scesi in campo in una partita. */
export function matchPoints(db: AppDatabase, m: Match): Map<string, PlayerPoints> {
  const rules = rulesFor(db, m)
  const out = new Map<string, PlayerPoints>()
  for (const s of db.scores) {
    if (s.matchId !== m.id) continue
    const p = playerPoints(s, m, rules)
    if (p) out.set(s.playerId, p)
  }
  return out
}

/* ---------- formazioni ---------- */
/**
 * La formazione che vale per una partita: quella schierata per lei, oppure l'ultima schierata prima («confermata» da sola).
 * Una formazione salvata dopo la chiusura non vale.
 */
export function effectiveLineup(db: AppDatabase, memberId: string, m: Match): { lineup: Lineup; inherited: boolean } | null {
  const matches = new Map(db.matches.map((x) => [x.id, x]))
  let best: { lineup: Lineup; match: Match } | null = null
  for (const lineup of db.lineups) {
    if (lineup.memberId !== memberId) continue
    const match = matches.get(lineup.matchId)
    if (!match || lineup.updatedAt > match.lockAt || byDate(match, m) > 0) continue
    if (!best || byDate(best.match, match) < 0) best = { lineup, match }
  }
  return best && { lineup: best.lineup, inherited: best.match.id !== m.id }
}

export interface Slot {
  playerId: string
  captain: boolean
  points: PlayerPoints | null
  /** punti portati alla squadra (con il moltiplicatore del capitano) */
  counted: number
  /** la riserva entrata al suo posto */
  sub?: { playerId: string; points: PlayerPoints }
}
export interface SquadResult { slots: Slot[]; reserveId: string | null; reserveUsed: boolean; total: number; inherited: boolean }

/** Punti di un fantallenatore in una partita; `null` se non ha mai schierato una formazione. */
export function squadResult(db: AppDatabase, memberId: string, m: Match, points = matchPoints(db, m)): SquadResult | null {
  const eff = effectiveLineup(db, memberId, m)
  if (!eff) return null
  const { lineup, inherited } = eff
  const reserve = lineup.reserveId ? points.get(lineup.reserveId) : undefined
  let reserveUsed = false
  const slots = lineup.playerIds.map((playerId): Slot => {
    const captain = lineup.captainId === playerId
    const p = points.get(playerId) ?? null
    if (p) return { playerId, captain, points: p, counted: round(p.total * (captain ? captainFor(db, m) : 1)) }
    if (reserve && !reserveUsed) {
      reserveUsed = true
      return { playerId, captain, points: null, counted: reserve.total, sub: { playerId: lineup.reserveId!, points: reserve } }
    }
    return { playerId, captain, points: null, counted: 0 }
  })
  return { slots, reserveId: lineup.reserveId, reserveUsed, total: round(slots.reduce((s, x) => s + x.counted, 0)), inherited }
}

/** Quanti titolari servono: mai più dei giocatori disponibili. */
export const lineupSize = (db: AppDatabase): number =>
  db.settings.byRole ? Object.values(FORMATION).reduce((a, b) => a + b, 0) : Math.min(db.settings.size, db.players.filter((p) => !p.inactive).length)

export type Draft = Pick<Lineup, 'playerIds' | 'captainId' | 'reserveId'>
export const EMPTY_DRAFT: Draft = { playerIds: [], captainId: null, reserveId: null }

export const draftCost = (db: AppDatabase, d: Draft): number => {
  const ids = [...d.playerIds, ...(d.reserveId ? [d.reserveId] : [])]
  return round(ids.reduce((s, id) => s + (db.players.find((p) => p.id === id)?.price ?? 0), 0))
}

/** Perché la formazione non si può ancora salvare (vuoto = va bene). */
export function draftProblems(db: AppDatabase, d: Draft): string[] {
  const out: string[] = []
  const size = lineupSize(db)
  const chosen = d.playerIds.map((id) => db.players.find((p) => p.id === id)).filter((p): p is Player => !!p && !p.inactive)
  if (size === 0) return [t('La rosa è ancora vuota.')]
  if (chosen.length < size) out.push(size - chosen.length === 1 ? t('Manca 1 titolare') : t('Mancano {n} titolari', { n: size - chosen.length }))
  if (chosen.length > size) out.push(t('Troppi titolari: al massimo {n}', { n: size }))
  if (db.settings.byRole) {
    for (const r of ROLES) if (chosen.filter((p) => p.role === r).length > FORMATION[r]) out.push(t('Troppi giocatori nel ruolo «{role}»', { role: roleName(r) }))
  }
  const cost = draftCost(db, d)
  if (cost > db.settings.budget) out.push(t('Superi il budget di {n} crediti', { n: fmt(round(cost - db.settings.budget)) }))
  if (chosen.length > 0 && !chosen.some((p) => p.id === d.captainId)) out.push(t('Scegli il capitano'))
  return out
}

/** Toglie dalla bozza chi non è più in rosa (la formazione può essere vecchia). */
export function cleanDraft(db: AppDatabase, d: Draft): Draft {
  const ok = (id: string | null) => !!id && db.players.some((p) => p.id === id && !p.inactive)
  return { playerIds: d.playerIds.filter(ok), captainId: ok(d.captainId) ? d.captainId : null, reserveId: ok(d.reserveId) ? d.reserveId : null }
}

/* ---------- classifiche ---------- */
export interface Standing { member: Member; total: number; games: number; wins: number; last: number | null; rank: number; /** posizioni guadagnate (+) o perse (−) con l'ultima giornata */ move: number }

/** Classifica di una sola giornata, dal punteggio più alto (a pari punti stesso posto); chi non ha formazione è escluso. */
export function matchRanking(db: AppDatabase, m: Match): { member: Member; result: SquadResult; rank: number }[] {
  const points = matchPoints(db, m)
  const list = db.members.flatMap((member) => { const result = squadResult(db, member.id, m, points); return result ? [{ member, result }] : [] })
    .sort((a, b) => b.result.total - a.result.total || a.member.name.localeCompare(b.member.name))
  return list.map((x) => ({ ...x, rank: list.findIndex((y) => y.result.total === x.result.total) + 1 }))
}

function rankOver(db: AppDatabase, rounds: Array<ReturnType<typeof matchRanking>>): Omit<Standing, 'move'>[] {
  const acc = new Map(db.members.map((m) => [m.id, { member: m, total: 0, games: 0, wins: 0, last: null as number | null, rank: 0 }]))
  rounds.forEach((r, i) => {
    const best = r[0]?.result.total
    for (const { member, result } of r) {
      const a = acc.get(member.id)!
      a.total = round(a.total + result.total); a.games++
      if (result.total === best) a.wins++
      if (i === rounds.length - 1) a.last = result.total
    }
  })
  const list = [...acc.values()].sort((a, b) => b.total - a.total || b.wins - a.wins || a.member.name.localeCompare(b.member.name))
  // a pari punti e giornate vinte, stessa posizione
  list.forEach((s, i) => { const p = list[i - 1]; s.rank = p && p.total === s.total && p.wins === s.wins ? p.rank : i + 1 })
  return list
}

/** Classifica generale: conta solo le partite chiuse. */
export function standings(db: AppDatabase): Standing[] {
  const rounds = publishedMatches(db).map((m) => matchRanking(db, m))
  const now = rankOver(db, rounds)
  const before = rounds.length > 1 ? new Map(rankOver(db, rounds.slice(0, -1)).map((s) => [s.member.id, s.rank])) : null
  return now.map((s) => ({ ...s, move: before ? before.get(s.member.id)! - s.rank : 0 }))
}

export interface PlayerStat { player: Player; total: number; games: number; avg: number; history: { match: Match; points: PlayerPoints }[] }

/** Statistiche dei giocatori veri, dalla media più alta (chi non ha giocato in fondo). */
export function playerStats(db: AppDatabase): PlayerStat[] {
  const rounds = publishedMatches(db).map((match) => ({ match, points: matchPoints(db, match) }))
  return db.players.map((player): PlayerStat => {
    const history = rounds.flatMap(({ match, points }) => { const p = points.get(player.id); return p ? [{ match, points: p }] : [] })
    const total = round(history.reduce((s, h) => s + h.points.total, 0))
    return { player, total, games: history.length, avg: history.length ? round(total / history.length) : 0, history }
  }).sort((a, b) => Number(b.games > 0) - Number(a.games > 0) || b.avg - a.avg || b.total - a.total || a.player.name.localeCompare(b.player.name))
}

/* ---------- permessi ---------- */
export type LeagueRole = 'admin' | 'manager' | 'player'
export const roleOf = (m?: Member | null): LeagueRole => (m?.admin ? 'admin' : m?.manager ? 'manager' : 'player')
/** I campi da salvare per dare un ruolo. */
export const rolePatch = (r: LeagueRole): Pick<Member, 'admin' | 'manager'> => ({ admin: r === 'admin' || undefined, manager: r === 'manager' || undefined })
/** Fa tutto: rosa, regole, partite, ruoli e chiusura delle partite. */
export const isAdmin = (m?: Member | null): boolean => roleOf(m) === 'admin'
/** Segna risultati, bonus e malus: admin e gestori della lega. */
export const canScore = (m?: Member | null): boolean => roleOf(m) !== 'player'
export const defaultSettings = (teamName: string): Settings => ({ teamName, budget: 70, size: 6, captain: 2, byRole: false })

/* ---------- numeri ---------- */
export const fmt = (n: number): string => n.toLocaleString(locale(), { maximumFractionDigits: 2 })
/** Con il segno: «+3», «−1,5». */
export const signed = (n: number): string => (n > 0 ? `+${fmt(n)}` : n < 0 ? `−${fmt(-n)}` : '0')
