import { describe, expect, it } from 'vitest'
import type { AppDatabase, Lineup, Match, Player, Score } from '../types'
import { createDemoDb, createEmptyDb } from './demo'
import { draftProblems, effectiveLineup, matchPoints, openMatches, pairId, playerPoints, playerStats, squadResult, standings } from './game'
import { mergeDb, parseDb, sameContent } from './merge'
import { buildReminders, changeEvents, diffNotifications, pushTargets } from './notifications'

const H = 3_600_000
const T = 1_800_000_000_000

/** Lega minima: 4 giocatori, 2 partecipanti, 2 titolari, capitano ×2. */
function league(): AppDatabase {
  const d = createEmptyDb('Lega', 'Noi')
  d.settings = { ...d.settings, size: 2, budget: 30, captain: 2 }
  d.rules = [
    { id: 'ace', name: 'Ace', icon: 'A', points: 3, updatedAt: 1 }, { id: 'err', name: 'Errore', icon: 'E', points: -0.5, updatedAt: 1 },
    { id: 'win', name: 'Vittoria', icon: 'V', points: 1, auto: 'win', updatedAt: 1 }, { id: 'clean', name: '3-0', icon: '3', points: 1, auto: 'cleanWin', updatedAt: 1 },
  ]
  d.players = ['a', 'b', 'c', 'd'].map((id, i): Player => ({ id, name: id, role: 'S', base: 6, price: 10 + i, updatedAt: 1 }))
  d.members = [{ id: 'm1', name: 'Ada', squad: 'Uno', color: '#000000', admin: true, email: 'ada@example.com', updatedAt: 1 }, { id: 'm2', name: 'Bea', squad: 'Due', color: '#000000', email: 'bea@example.com', updatedAt: 1 }]
  return d
}
const match = (id: string, at: number, o: Partial<Match> = {}): Match => ({ id, opponent: 'Loro', home: true, at, lockAt: at, updatedAt: 1, ...o })
const score = (m: string, p: string, o: Partial<Score> = {}): Score => ({ id: pairId(m, p), matchId: m, playerId: p, played: true, base: 6, events: {}, updatedAt: 1, ...o })
const lineup = (m: string, who: string, playerIds: string[], captainId: string, reserveId: string | null = null, updatedAt = 1): Lineup => ({ id: pairId(m, who), matchId: m, memberId: who, playerIds, captainId, reserveId, updatedAt })

describe('punti di un giocatore', () => {
  const d = league()
  it('base + bonus − malus, ognuno per quante volte', () => {
    expect(playerPoints(score('g', 'a', { events: { ace: 2, err: 3 } }), match('g', T), d.rules)?.total).toBe(10.5)
  })
  it('i bonus automatici seguono il risultato', () => {
    const total = (us?: number, them?: number) => playerPoints(score('g', 'a'), match('g', T, { us, them }), d.rules)?.total
    expect([total(3, 0), total(3, 1), total(1, 3), total()]).toEqual([8, 7, 6, 6])
  })
  it('chi non gioca non prende punti', () => { expect(playerPoints(score('g', 'a', { played: false }), match('g', T), d.rules)).toBeNull() })
})

describe('punti della fantasquadra', () => {
  it('il capitano si moltiplica', () => {
    const d = league(); d.matches = [match('g', T)]; d.scores = [score('g', 'a', { events: { ace: 1 } }), score('g', 'b')]; d.lineups = [lineup('g', 'm1', ['a', 'b'], 'a')]
    expect(squadResult(d, 'm1', d.matches[0])?.total).toBe(9 * 2 + 6)
  })
  it('la riserva entra una volta sola, senza il bonus del capitano', () => {
    const d = league(); d.matches = [match('g', T)]; d.scores = [score('g', 'c', { base: 7 })]; d.lineups = [lineup('g', 'm1', ['a', 'b'], 'a', 'c')]
    const r = squadResult(d, 'm1', d.matches[0])!
    expect(r.total).toBe(7); expect(r.slots.map((s) => s.sub?.playerId)).toEqual(['c', undefined])
  })
  it('senza formazione nuova vale l’ultima; quella salvata dopo la chiusura no', () => {
    const d = league(); d.matches = [match('g1', T), match('g2', T + 100 * H)]
    d.lineups = [lineup('g1', 'm1', ['a', 'b'], 'a', null, T - H)]
    expect(effectiveLineup(d, 'm1', d.matches[1])).toMatchObject({ inherited: true })
    d.lineups.push(lineup('g2', 'm1', ['c', 'd'], 'c', null, T + 101 * H))
    expect(effectiveLineup(d, 'm1', d.matches[1])?.lineup.matchId).toBe('g1')
    d.lineups[1].updatedAt = T + 99 * H
    expect(effectiveLineup(d, 'm1', d.matches[1])).toMatchObject({ inherited: false })
    expect(effectiveLineup(d, 'm2', d.matches[0])).toBeNull()
  })
  it('una giornata pubblicata tiene le sue regole anche se poi cambiano', () => {
    const d = league(); d.matches = [match('g', T, { publishedAt: T + 1, frozen: { rules: d.rules, captain: 2 } })]; d.scores = [score('g', 'a', { events: { ace: 1 } })]; d.lineups = [lineup('g', 'm1', ['a', 'b'], 'a')]
    d.rules = d.rules.map((r) => ({ ...r, points: 100 })); d.settings.captain = 3
    expect(matchPoints(d, d.matches[0]).get('a')?.total).toBe(9)
    expect(standings(d)[0]).toMatchObject({ total: 18, rank: 1, wins: 1 })
  })
})

describe('formazione', () => {
  it('controlla numero, budget e capitano', () => {
    const d = league()
    expect(draftProblems(d, { playerIds: ['a', 'b'], captainId: 'a', reserveId: null })).toEqual([])
    expect(draftProblems(d, { playerIds: ['a'], captainId: null, reserveId: null })).toHaveLength(2)
    expect(draftProblems(d, { playerIds: ['c', 'd'], captainId: 'c', reserveId: 'a' })).toEqual(['Superi il budget di 5 crediti'])
  })
  it('per ruoli servono 7 titolari e non più del previsto per ruolo', () => {
    const d = league(); d.settings.byRole = true
    const p = draftProblems(d, { playerIds: ['a', 'b', 'c'], captainId: 'a', reserveId: null })
    expect(p).toContain('Mancano 4 titolari'); expect(p.some((x) => x.includes('Schiacciatore'))).toBe(true)
  })
})

describe('classifica', () => {
  it('conta solo le giornate pubblicate e dà lo stesso posto a pari merito', () => {
    const d = league(); d.matches = [match('g', T)]; d.scores = [score('g', 'a')]; d.lineups = [lineup('g', 'm1', ['a'], 'a')]
    expect(standings(d).map((s) => [s.total, s.rank])).toEqual([[0, 1], [0, 1]])
  })
  it('la demo è completa: 4 giornate, formazioni valide, tutti con punti', () => {
    const d = createDemoDb()
    expect(openMatches(d)).toHaveLength(2)
    expect(standings(d).every((s) => s.games === 4 && s.total > 0)).toBe(true)
    expect(playerStats(d)[0].games).toBeGreaterThan(0)
    for (const l of d.lineups) expect(draftProblems(d, l)).toEqual([])
    expect(sameContent(d, parseDb(JSON.parse(JSON.stringify(d))))).toBe(true)
  })
})

describe('unione dei dati', () => {
  it('formazioni di due persone e punteggi di due segnapunti si sommano', () => {
    const base = league(); base.matches = [match('g', T)]
    const a = { ...base, lineups: [lineup('g', 'm1', ['a', 'b'], 'a')], scores: [score('g', 'a')] }
    const b = { ...base, lineups: [lineup('g', 'm2', ['c', 'd'], 'c')], scores: [score('g', 'b')] }
    const m = mergeDb(a, b)
    expect(m.lineups).toHaveLength(2); expect(m.scores).toHaveLength(2)
    expect(sameContent(m, mergeDb(b, a))).toBe(true)
  })
  it('vince la modifica più recente; una partita eliminata porta via i suoi dati', () => {
    const a = league(); a.matches = [match('g', T, { opponent: 'Vecchi', updatedAt: 5 })]; a.scores = [score('g', 'a')]
    const b = { ...a, matches: [match('g', T, { opponent: 'Nuovi', updatedAt: 6 })] }
    expect(mergeDb(a, b).matches[0].opponent).toBe('Nuovi')
    const gone = mergeDb(a, { ...a, matches: [], scores: [], tombstones: { g: 7 } })
    expect(gone.matches).toEqual([]); expect(gone.scores).toEqual([])
  })
  it('rifiuta un file che non è della lega', () => { expect(() => parseDb({ members: [], rooms: [] })).toThrow() })
})

describe('notifiche', () => {
  const now = T - 48 * H
  it('partita nuova, orario cambiato e punteggi; chi li ha fatti non si autonotifica', () => {
    const a = league(); const b = { ...a, matches: [match('g', T, { by: 'm1' })] }
    expect(diffNotifications(a, b, 'm2', now).map((n) => n.kind)).toEqual(['match'])
    expect(diffNotifications(a, b, 'm1', now)).toEqual([])
    const moved = { ...b, matches: [match('g', T + H, { by: 'm1' })] }
    expect(diffNotifications(b, moved, 'm2', now)[0].title).toContain('Orario cambiato')
    const done = { ...b, scores: [score('g', 'a')], lineups: [lineup('g', 'm2', ['a', 'b'], 'a')], matches: [match('g', T, { by: 'm1', publishedAt: T + 1 })] }
    expect(changeEvents(b, done, now)[0].body(done.members[1])).toBe('Hai fatto 12 punti (1º).')
  })
  it('il push va solo a chi ha l’email e vuole quell’avviso', () => {
    const a = league(); const b = { ...a, matches: [match('g', Date.now() + 48 * H, { by: 'm1' })] }
    expect(pushTargets(a, b, 'm1').map((x) => x.email)).toEqual(['bea@example.com'])
    b.members = b.members.map((m) => ({ ...m, notify: { match: false } }))
    expect(pushTargets(a, b, 'm1')).toEqual([])
  })
  it('promemoria: formazione prima della chiusura (se manca) e punteggi per chi organizza', () => {
    const d = league(); d.matches = [match('g', T)]
    expect(buildReminders(d, d.members[1], 3, now)).toMatchObject([{ kind: 'lineup', at: T - 3 * H }])
    expect(buildReminders(d, d.members[0], 3, now).map((r) => r.kind)).toEqual(['lineup', 'todo'])
    d.lineups = [lineup('g', 'm2', ['a', 'b'], 'a')]
    expect(buildReminders(d, d.members[1], 3, now)).toEqual([])
  })
})
