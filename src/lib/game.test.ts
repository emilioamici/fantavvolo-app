import { describe, expect, it } from 'vitest'
import type { AppDatabase, Lineup, Match, Player, Score } from '../types'
import { createDemoDb, createEmptyDb } from './demo'
import { addEvent, canScore, closeProblem, draftProblems, missingVotes, reopenedScore, effectiveLineup, eventCount, isAdmin, isLive, matchFeed, matchPoints, openMatches, pairId, playerPoints, playerStats, removeEvent, roleOf, rolePatch, squadResult, standings } from './game'
import { MATCH_GROUPS, MEMBER_GROUPS, SCORE_GROUPS, mergeDb, parseDb, sameContent, touch } from './merge'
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
const score = (m: string, p: string, o: Partial<Score> = {}): Score => ({ id: pairId(m, p), matchId: m, playerId: p, played: true, vote: 6, base: 1, events: {}, updatedAt: 1, ...o })
const lineup = (m: string, who: string, playerIds: string[], captainId: string, reserveId: string | null = null, updatedAt = 1): Lineup => ({ id: pairId(m, who), matchId: m, memberId: who, playerIds, captainId, reserveId, updatedAt })

describe('punti di un giocatore', () => {
  const d = league()
  it('voto + bonus − malus, ognuno per quante volte', () => {
    expect(playerPoints(score('g', 'a', { events: { ace: 2, err: 3 } }), match('g', T), d.rules)?.total).toBe(10.5)
  })
  it('i bonus automatici seguono il risultato', () => {
    const total = (us?: number, them?: number) => playerPoints(score('g', 'a'), match('g', T, { us, them }), d.rules)?.total
    expect([total(3, 0), total(3, 1), total(1, 3), total()]).toEqual([8, 7, 6, 6])
  })
  it('chi non gioca non prende punti', () => { expect(playerPoints(score('g', 'a', { played: false }), match('g', T), d.rules)).toBeNull() })
  it('i punti base non contano; senza voto valgono solo bonus e malus', () => {
    expect(playerPoints(score('g', 'a', { vote: undefined, base: 9, events: { ace: 1 } }), match('g', T), d.rules)).toMatchObject({ vote: undefined, total: 3 })
  })
  it('una partita chiusa prima dei voti tiene i punti base, e riaperta li usa come voto', () => {
    const old = match('g', T, { publishedAt: T + 1, frozen: { rules: d.rules, captain: 2 } })
    const s = score('g', 'a', { vote: undefined, base: 6.5, events: { ace: 1 } })
    expect(playerPoints(s, old, d.rules)).toMatchObject({ base: 6.5, total: 9.5 })
    expect(playerPoints({ ...s, ...reopenedScore(old, s) }, match('g', T), d.rules)).toMatchObject({ vote: 6.5, total: 9.5 })
    expect(reopenedScore({ ...old, frozen: { ...old.frozen!, votes: true } }, s)).toEqual({})
  })
})

describe('punti della fantasquadra', () => {
  it('il capitano si moltiplica', () => {
    const d = league(); d.matches = [match('g', T)]; d.scores = [score('g', 'a', { events: { ace: 1 } }), score('g', 'b')]; d.lineups = [lineup('g', 'm1', ['a', 'b'], 'a')]
    expect(squadResult(d, 'm1', d.matches[0])?.total).toBe(9 * 2 + 6)
  })
  it('la riserva entra una volta sola, senza il bonus del capitano', () => {
    const d = league(); d.matches = [match('g', T)]; d.scores = [score('g', 'c', { vote: 7 })]; d.lineups = [lineup('g', 'm1', ['a', 'b'], 'a', 'c')]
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
  it('una partita chiusa tiene le sue regole anche se poi cambiano', () => {
    const d = league(); d.matches = [match('g', T, { publishedAt: T + 1, frozen: { rules: d.rules, captain: 2, votes: true } })]; d.scores = [score('g', 'a', { events: { ace: 1 } })]; d.lineups = [lineup('g', 'm1', ['a', 'b'], 'a')]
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
  it('conta solo le partite chiuse e dà lo stesso posto a pari merito', () => {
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

describe('partita live', () => {
  const live = () => { const d = league(); d.matches = [match('g', T)]; d.scores = [score('g', 'a', { events: { ace: 1 } })]; return d }
  const edit = (d: AppDatabase, change: (s: Score) => Partial<Score>, now: number): AppDatabase => ({ ...d, scores: d.scores.map((s) => touch(s, change(s), SCORE_GROUPS, now)) })
  const editMatch = (d: AppDatabase, patch: Partial<Match>, now: number): AppDatabase => ({ ...d, matches: d.matches.map((m) => touch(m, patch, MATCH_GROUPS, now)) })

  it('due admin segnano lo stesso giocatore nello stesso momento: contano entrambi, in qualunque ordine', () => {
    const d = live()
    const a = edit(d, (s) => addEvent(s, 'ace', 'm1', 10), 10), b = edit(d, (s) => addEvent(s, 'ace', 'm2', 10), 11)
    const m = mergeDb(a, b)
    expect(eventCount(m.scores[0], 'ace')).toBe(3)
    expect(sameContent(m, mergeDb(b, a))).toBe(true)
    expect(sameContent(m, mergeDb(m, a))).toBe(true)
    expect(playerPoints(m.scores[0], m.matches[0], m.rules)?.total).toBe(15)
  })
  it('un tocco tolto non torna dal dispositivo che non lo sa ancora', () => {
    const a = edit(live(), (s) => addEvent(s, 'err', 'm1', 10), 10)
    const b = edit(a, (s) => removeEvent(s, 'err'), 20)
    const late = edit(a, (s) => addEvent(s, 'ace', 'm2', 30), 30)
    const m = mergeDb(late, b)
    expect([eventCount(m.scores[0], 'err'), eventCount(m.scores[0], 'ace')]).toEqual([0, 2])
    expect(matchFeed(m, m.matches[0]).map((x) => [x.rule.id, x.by])).toEqual([['ace', 'm2']])
  })
  it('si tolgono anche i bonus segnati prima del registro, mai sotto zero', () => {
    let s = live().scores[0]
    for (let i = 0; i < 2; i++) s = { ...s, ...removeEvent(s, 'ace') }
    expect(eventCount(s, 'ace')).toBe(0)
  })
  it('voto dato da uno e bonus segnato dall’altro restano entrambi', () => {
    const d = live()
    const m = mergeDb(edit(d, () => ({ vote: 7 }), 10), edit(d, (s) => addEvent(s, 'ace', 'm2', 11), 11))
    expect(m.scores[0].vote).toBe(7); expect(eventCount(m.scores[0], 'ace')).toBe(2)
  })
  it('chi segna il risultato con dati vecchi non riapre la partita chiusa da un altro', () => {
    const d = editMatch(live(), { us: 3, them: 0 }, 5)
    const closed = editMatch(d, { publishedAt: 10, frozen: { rules: d.rules, captain: 2 } }, 10)
    const m = mergeDb(editMatch(d, { us: 3, them: 1 }, 20), closed).matches[0]
    expect(m).toMatchObject({ publishedAt: 10, them: 1 })
    expect(mergeDb({ ...d, matches: [m] }, editMatch({ ...d, matches: [m] }, { publishedAt: null, frozen: null }, 30)).matches[0].publishedAt).toBeNull()
  })
  it('la nomina ad admin resta anche se intanto la persona cambia il suo nome', () => {
    const d = league()
    const member = (patch: Partial<AppDatabase['members'][0]>, now: number) => ({ ...d, members: d.members.map((x) => (x.id === 'm2' ? touch(x, patch, MEMBER_GROUPS, now) : x)) })
    expect(mergeDb(member({ admin: true }, 10), member({ name: 'Bea B.', admin: undefined }, 20)).members[1]).toMatchObject({ admin: true, name: 'Bea B.' })
  })
  it('il gestore segna ma non è admin; cambiare ruolo toglie quello di prima, anche unendo una copia vecchia', () => {
    const d = league()
    const as = (r: 'admin' | 'manager' | 'player', now: number) => ({ ...d, members: d.members.map((x) => (x.id === 'm2' ? touch(x, rolePatch(r), MEMBER_GROUPS, now) : x)) })
    const m = as('manager', 10).members[1]
    expect([canScore(m), isAdmin(m), canScore(d.members[1]), canScore(d.members[0])]).toEqual([true, false, false, true])
    expect(roleOf(mergeDb(as('admin', 10), as('manager', 20)).members[1])).toBe('manager')
    expect(buildReminders({ ...d, matches: [match('g', T)] }, m, 3, T - 48 * H).find((r) => r.kind === 'todo')?.body).toBe('Inserisci voti e punteggi di Noi – Loro.')
  })
  it('un malus segnato prima della partita non dice che ha giocato, e conta quando gioca', () => {
    const d = league(); d.matches = [match('g', T)]; d.scores = [score('g', 'a', { played: false, vote: undefined, updatedAt: 0 })]
    const early = edit(d, (s) => addEvent(s, 'err', 'm1', T - H, false), T - H)
    expect(early.scores[0].played).toBe(false)
    expect(matchPoints(early, early.matches[0]).size).toBe(0)
    expect(matchFeed(early, early.matches[0])).toHaveLength(1)
    const done = edit(early, () => ({ played: true, vote: 7 }), T + H)
    expect(matchPoints(done, done.matches[0]).get('a')?.total).toBe(6.5)
  })
  it('non si chiude finché chi ha giocato non ha il voto', () => {
    const d = live(); const m = { ...d.matches[0], us: 3, them: 1 }
    d.scores = [score('g', 'a'), score('g', 'b', { vote: undefined }), score('g', 'c', { played: false, vote: undefined }), score('g', 'eliminato', { vote: undefined })]
    expect(missingVotes(d, m)).toBe(1)
    expect(closeProblem(d, m)).toBe('Manca il voto di 1 giocatore.')
  })
  it('è in corso dall’inizio finché non si chiude; si chiude solo con risultato e giocatori', () => {
    const d = live(); const m = d.matches[0]
    expect([isLive(m, T - 1), isLive(m, T), isLive(m, T + 4 * H), isLive({ ...m, publishedAt: T }, T)]).toEqual([false, true, false, false])
    expect(closeProblem(d, m)).toBe('Prima inserisci il risultato.')
    expect(closeProblem(d, { ...m, us: 3, them: 1 })).toBeNull()
    expect(closeProblem({ ...d, scores: [] }, { ...m, us: 3, them: 1 })).toBe('Prima indica chi ha giocato.')
  })
})

describe('notifiche', () => {
  const now = T - 48 * H
  it('partita nuova, orario cambiato e punteggi; chi li ha fatti non si autonotifica', () => {
    const a = league(); const b = { ...a, matches: [match('g', T, { by: 'm1' })] }
    expect(diffNotifications(a, b, 'm2', now).map((n) => n.kind)).toEqual(['match'])
    expect(diffNotifications(a, b, 'm1', now)).toEqual([])
    const moved = { ...b, matches: [match('g', T + H, { by: 'm1' })] }
    expect(diffNotifications(b, moved, 'm2', now)[0].title).toContain('Orario cambiato')
    const done = { ...b, scores: [score('g', 'a')], lineups: [lineup('g', 'm2', ['a', 'b'], 'a')], matches: [match('g', T, { by: 'm1', publishedAt: T + 1, frozen: { rules: [], captain: 2, votes: true } })] }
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
