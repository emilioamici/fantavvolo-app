import type { AppDatabase, Match, Member, NotifyPrefs } from '../types'
import { locale, t } from '../i18n'
import { canScore, effectiveLineup, fmt, isAdmin, matchRanking, matchTitle } from './game'

export type NotifKind = 'match' | 'scores' | 'member' | 'lineup' | 'todo'

export interface Notif {
  id: string
  kind: NotifKind
  title: string
  body: string
  at: number
  read: boolean
  /** per aprire la partita dalla notifica */
  matchId?: string
}

/** Un fatto avvenuto nella lega, ricavato confrontando il database prima e dopo. */
export interface ChangeEvent { kind: 'match' | 'scores' | 'member'; key: string; /** chi l'ha fatto o a chi si riferisce: non lo si avvisa */ skip?: string; matchId?: string; title: string; /** testo per ogni destinatario */ body: (m: Member) => string }

export const DEFAULT_NOTIFY: NotifyPrefs = { match: true, scores: true, member: true }
export const notifyPrefs = (m?: Member | null): NotifyPrefs => ({ ...DEFAULT_NOTIFY, ...(m?.notify ?? {}) })

export const whenText = (at: number): string => new Date(at).toLocaleString(locale(), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
export const timeText = (at: number): string => new Date(at).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })

const MASS_LIMIT = 5 // oltre, si sta caricando un calendario: un solo avviso

/** Eventi nuovi tra `prev` e `next`: partite in calendario o spostate, partite chiuse, nuovi partecipanti. */
export function changeEvents(prev: AppDatabase, next: AppDatabase, now = Date.now()): ChangeEvent[] {
  const out: ChangeEvent[] = []
  const before = new Map(prev.matches.map((m) => [m.id, m]))

  const added = next.matches.filter((m) => !before.has(m.id) && !m.publishedAt && m.lockAt > now)
  if (added.length > MASS_LIMIT) {
    out.push({ kind: 'match', key: `matches:${added[0].id}:${added.length}`, skip: added[0].by, title: t('Nuovo calendario'), body: () => t('{n} partite aggiunte: schiera la formazione.', { n: added.length }) })
  } else for (const m of added) {
    out.push({ kind: 'match', key: `match:${m.id}`, matchId: m.id, skip: m.by, title: t('Nuova partita: {match}', { match: matchTitle(next, m) }), body: () => t('{when}. Schiera la formazione!', { when: whenText(m.at) }) })
  }

  for (const m of next.matches) {
    const old = before.get(m.id)
    if (!old) continue
    if (m.publishedAt && m.publishedAt !== old.publishedAt) {
      const ranking = matchRanking(next, m)
      const best = ranking[0]
      out.push({
        kind: 'scores', key: `scores:${m.id}:${m.publishedAt}`, matchId: m.id, skip: m.by, title: t('Punteggi: {match}', { match: matchTitle(next, m) }),
        body: (who) => {
          const r = ranking.find((x) => x.member.id === who.id)
          const mine = r ? t('Hai fatto {n} punti ({pos}º).', { n: fmt(r.result.total), pos: r.rank }) : ''
          return [mine, best && r?.rank !== 1 ? t('Vince {squad}.', { squad: best.member.squad }) : ''].filter(Boolean).join(' ') || t('Guarda com’è andata.')
        },
      })
    } else if (!m.publishedAt && (m.at !== old.at || m.lockAt !== old.lockAt) && m.lockAt > now) {
      out.push({ kind: 'match', key: `moved:${m.id}:${m.at}:${m.lockAt}`, matchId: m.id, skip: m.by, title: t('Orario cambiato: {match}', { match: matchTitle(next, m) }), body: () => t('Si gioca {when}, formazioni fino alle {lock}.', { when: whenText(m.at), lock: whenText(m.lockAt) }) })
    }
  }

  const known = new Set(prev.members.map((m) => m.id))
  for (const m of next.members) if (!known.has(m.id)) out.push({ kind: 'member', key: `member:${m.id}`, skip: m.id, title: t('{name} è nella lega', { name: m.name }), body: () => m.squad })
  return out
}

/** Le notifiche per me quando arrivano modifiche da altri. */
export function diffNotifications(prev: AppDatabase, next: AppDatabase, meId: string, now = Date.now()): Notif[] {
  const me = next.members.find((m) => m.id === meId)
  if (!me) return []
  const prefs = notifyPrefs(me)
  return changeEvents(prev, next, now).filter((e) => e.skip !== meId && prefs[e.kind]).map((e) => ({ id: e.key, kind: e.kind, title: e.title, body: e.body(me), at: now, read: false, matchId: e.matchId }))
}

/** A chi mandare il push per una modifica fatta da me (membri con email che vogliono quel tipo di avviso). */
export function pushTargets(prev: AppDatabase, next: AppDatabase, meId: string): { event: ChangeEvent; email: string; body: string }[] {
  return changeEvents(prev, next).flatMap((event) => next.members
    .filter((m) => m.id !== meId && m.id !== event.skip && m.email && notifyPrefs(m)[event.kind])
    .map((m) => ({ event, email: m.email!, body: event.body(m) })))
}

export function mergeNotifications(cur: Notif[], fresh: Notif[], max = 60): Notif[] {
  const seen = new Set(cur.map((n) => n.id))
  return [...fresh.filter((n) => !seen.has(n.id)), ...cur].sort((a, b) => b.at - a.at).slice(0, max)
}

/* ---------- promemoria ---------- */
export const LEAD_HOURS = [1, 3, 24] as const
export const DEFAULT_LEAD = 3
const HOUR = 3_600_000
const AFTER_MATCH = 3 * HOUR

export interface Reminder { key: string; at: number; /** dopo quest'ora non ha più senso */ until: number; kind: 'lineup' | 'todo'; matchId: string; title: string; body: string }

/**
 * Promemoria di un partecipante: la formazione non ancora schierata, `lead` ore prima della chiusura;
 * per gli organizzatori, i punteggi da inserire dopo la partita.
 */
export function buildReminders(db: AppDatabase, me: Member | null, lead: number, now = Date.now()): Reminder[] {
  if (!me) return []
  const out: Reminder[] = []
  const vs = (m: Match) => matchTitle(db, m)
  for (const m of db.matches) {
    if (m.publishedAt) continue
    if (m.lockAt > now) {
      const eff = effectiveLineup(db, me.id, m)
      if (!eff || eff.inherited) {
        out.push({
          key: `lineup:${m.id}:${m.lockAt}`, at: m.lockAt - lead * HOUR, until: m.lockAt, kind: 'lineup', matchId: m.id, title: t('Schiera la formazione'),
          body: eff ? t('{match}: si chiude alle {time}. Se non cambi nulla vale l’ultima.', { match: vs(m), time: timeText(m.lockAt) }) : t('{match}: si chiude alle {time}.', { match: vs(m), time: timeText(m.lockAt) }),
        })
      }
    }
    if (canScore(me)) out.push({ key: `todo:${m.id}:${m.at}`, at: m.at + AFTER_MATCH, until: m.at + 7 * 24 * HOUR, kind: 'todo', matchId: m.id, title: t('Com’è andata?'), body: isAdmin(me) ? t('Inserisci voti e punteggi di {match} e chiudi la partita.', { match: vs(m) }) : t('Inserisci voti e punteggi di {match}.', { match: vs(m) }) })
  }
  return out.sort((a, b) => a.at - b.at)
}
