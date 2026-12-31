import { Flag, Radio, Star, Undo2 } from 'lucide-react'
import { useState } from 'react'
import type { Match, Player, Rule } from '../types'
import { VOTE, canScore, closeProblem, eventCount, eventParts, fmt, isAdmin, matchFeed, matchTitle, missingVotes, pairId, playerPoints, roleName, rulesFor, signed, sumParts } from '../lib/game'
import { timeText } from '../lib/notifications'
import { useLiveSync } from '../lib/useLiveSync'
import { useNow } from '../lib/useNow'
import { useApp } from '../store/AppContext'
import { useUi } from '../store/UiContext'
import { t } from '../i18n'
import { askConfirm } from './Confirm'
import { MascotImg } from './Mascots'
import type { SheetProps } from './MatchSheets'
import { PlayerLine, breakdown, matchMascot, withParts } from './parts'
import { Sheet, Stepper, Toggle } from './ui'

/** Ciò che serve a entrambi i fogli: giocatori in ordine di maglia, i loro punteggi e le regole da segnare a mano. */
function useScores(m: Match) {
  const { db } = useApp()
  const rules = rulesFor(db, m)
  const score = (pid: string) => db.scores.find((s) => s.id === pairId(m.id, pid))
  const points = (pid: string) => playerPoints(score(pid), m, rules)
  const parts = (pid: string) => eventParts(score(pid), m, rules)
  const players = db.players.filter((p) => !p.inactive || score(p.id)?.played).sort((a, b) => (a.number ?? 999) - (b.number ?? 999) || a.name.localeCompare(b.name))
  return { players, score, points, parts, manual: rules.filter((r) => !r.auto).sort((a, b) => b.points - a.points) }
}

/** Se un altro admin chiude la partita mentre si segna, qui non si tocca più nulla. */
function ClosedNotice({ m }: { m: Match }) {
  const { openSheet } = useUi()
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <MascotImg kind={matchMascot(m)} className="h-20 w-auto shrink-0" />
        <p className="notice flex-1">{t('La partita è stata chiusa: per correggerla va riaperta.')}</p>
      </div>
      <button type="button" className="btn btn-filled w-full" onClick={() => openSheet({ kind: 'match', id: m.id })}>{t('Vedi la giornata')}</button>
    </div>
  )
}

function SetsWon({ m }: { m: Match }) {
  const { db, setResult } = useApp()
  const us = m.us ?? 0, them = m.them ?? 0
  return (
    <section className="form-group space-y-2 p-4">
      <h3 className="text-title-small">{t('Set vinti')}</h3>
      {[{ name: db.settings.teamName, value: us, set: (n: number) => setResult(m.id, n, them) }, { name: m.opponent, value: them, set: (n: number) => setResult(m.id, us, n) }].map((x, i) => (
        <div key={i} className="flex items-center justify-between gap-3"><span className="min-w-0 truncate text-body-large">{x.name}</span><Stepper label={x.name} value={x.value} max={5} onChange={x.set} /></div>
      ))}
    </section>
  )
}

/** Chiude la partita, dopo aver raccolto quello che hanno segnato gli altri. La chiude solo un admin. */
function CloseMatch({ m }: { m: Match }) {
  const { db, me, syncNow, closeMatch, notify } = useApp()
  const { openSheet } = useUi()
  const { players, score } = useScores(m)
  const [busy, setBusy] = useState(false)
  const played = players.filter((p) => score(p.id)?.played).length
  const problem = closeProblem(db, m)
  const close = async () => {
    setBusy(true)
    await Promise.race([syncNow(), new Promise((r) => window.setTimeout(r, 5000))]) // senza rete si chiude lo stesso
    setBusy(false)
    const yes = await askConfirm({
      title: t('Chiudere la partita?'),
      text: `${t('Giocatori scesi in campo: {n} su {tot}. Gli altri non prendono punti.', { n: played, tot: players.length })} ${t('I punti vanno alle squadre in base a chi hanno schierato, entrano in classifica e i partecipanti ricevono la notifica.')}`,
      confirm: t('Chiudi la partita'),
    })
    if (!yes) return
    // un altro può aver cambiato qualcosa nel frattempo
    if (closeMatch(m.id)) openSheet({ kind: 'match', id: m.id })
    else notify(t('Manca ancora qualcosa: controlla risultato e voti.'))
  }
  if (!isAdmin(me)) return <p className="notice">{t('Quando avete finito, un admin chiude la partita. Fino ad allora i punti sono provvisori.')}</p>
  return (
    <div className="space-y-2">
      <button type="button" className="btn btn-filled btn-large w-full" disabled={!!problem || busy} onClick={() => void close()}><Flag size={20} />{t('Chiudi la partita')}</button>
      <p className="text-center text-body-small text-on-surface-variant">{problem ?? t('Finché non la chiudi, i punti sono provvisori.')}</p>
    </div>
  )
}

/* ------------------------------------------------------------------ punteggi */

export function ScoresSheet({ open, id, onClose }: SheetProps) {
  const { db, me } = useApp()
  const m = db.matches.find((x) => x.id === id)
  return <Sheet open={open && !!m && canScore(me)} onClose={onClose} title={t('Voti e punteggi')}>{open && m && (m.publishedAt ? <ClosedNotice m={m} /> : <ScoreEditor m={m} />)}</Sheet>
}

/** Tutta la partita in un elenco: ogni tocco si salva da solo. */
function ScoreEditor({ m }: { m: Match }) {
  const { db, saveScore, markEvent, unmarkEvent } = useApp()
  const { players, score, points, parts, manual } = useScores(m)
  const [who, setWho] = useState<string | null>(null)
  useLiveSync(true)
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <p className="min-w-0 flex-1 text-body-medium text-on-surface-variant">{matchTitle(db, m)}</p>
        <MascotImg kind="whistle" className="h-14 w-auto shrink-0" />
      </div>
      <SetsWon m={m} />
      <section>
        <div className="flex items-center justify-between"><h3 className="section-label">{t('Chi ha giocato e voti')}</h3>
          {players.some((p) => !score(p.id)?.played) && <button type="button" className="btn btn-text" onClick={() => players.forEach((p) => { if (!score(p.id)?.played) saveScore(m.id, p.id, { played: true }) })}>{t('Tutti')}</button>}
        </div>
        <ul className="space-y-2">
          {players.map((p) => {
            const s = score(p.id)
            const pts = points(p.id)
            const expanded = who === p.id && !!pts
            return (
              <li key={p.id} className="card">
                <div className="flex items-center gap-1 pr-2">
                  <button type="button" data-inset-focus className="min-w-0 flex-1 rounded-md p-3" aria-expanded={expanded} onClick={() => { if (!pts) saveScore(m.id, p.id, { played: true }); setWho(expanded ? null : p.id) }}>
                    <PlayerLine player={p} detail={pts ? breakdown(pts) : withParts(`${roleName(p.role)} · ${t('non ha giocato')}`, parts(p.id))}>{pts && <span className="text-title-large font-semibold tabular-nums">{fmt(pts.total)}</span>}</PlayerLine>
                  </button>
                  <input type="checkbox" className="h-5 w-5 shrink-0 accent-[var(--md-sys-color-primary)]" checked={!!pts} aria-label={t('{name} ha giocato', { name: p.name })} onChange={(e) => { saveScore(m.id, p.id, { played: e.target.checked }); if (!e.target.checked) setWho(null) }} />
                </div>
                {pts && s && (
                  <div className="flex items-center justify-between gap-2 px-3 pb-3">
                    <span className={`text-title-small ${s.vote === undefined ? 'text-error' : ''}`}>{s.vote === undefined ? t('Voto da dare') : t('Voto')}</span>
                    {/* il primo tocco, su più o meno, parte dalla sufficienza */}
                    <Stepper label={t('Voto di {name}', { name: p.name })} value={s.vote ?? VOTE.start} text={s.vote === undefined ? '–' : fmt(s.vote)} step={VOTE.step} min={VOTE.min} max={VOTE.max} onChange={(vote) => saveScore(m.id, p.id, { vote: s.vote === undefined ? VOTE.start : vote })} />
                  </div>
                )}
                {expanded && s && (
                  <div className="space-y-1 border-t border-outline-variant p-3">
                    {manual.map((r) => {
                      const n = eventCount(s, r.id)
                      return (
                        <div key={r.id} className="flex items-center justify-between gap-2">
                          <span className="min-w-0 text-body-medium"><span aria-hidden>{r.icon}</span> {r.name} <span className={r.points < 0 ? 'text-error' : 'text-success'}>{signed(r.points)}</span></span>
                          <Stepper label={r.name} value={n} max={99} onChange={(to) => (to > n ? markEvent : unmarkEvent)(m.id, p.id, r.id)} />
                        </div>
                      )
                    })}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      </section>
      <CloseMatch m={m} />
    </div>
  )
}

/* ------------------------------------------------------------------ partita live */

export function LiveSheet({ open, id, onClose }: SheetProps) {
  const { db, me } = useApp()
  const m = db.matches.find((x) => x.id === id)
  const now = useNow(30_000)
  return <Sheet open={open && !!m && canScore(me)} onClose={onClose} title={m && now < m.at ? t('Bonus e malus') : t('Partita live')}>{open && m && (m.publishedAt ? <ClosedNotice m={m} /> : <LiveBoard m={m} before={now < m.at} />)}</Sheet>
}

/** Prima dell'inizio si segnano solo bonus e malus. Due tocchi per ogni azione: il giocatore, poi il bonus o malus. Più persone segnano insieme e vedono i tocchi degli altri. */
function LiveBoard({ m, before }: { m: Match; before: boolean }) {
  const { db, mode, status, statusMessage, saveScore, markEvent, unmarkEvent } = useApp()
  const { openSheet } = useUi()
  const { players, score, points, parts, manual } = useScores(m)
  const [who, setWho] = useState<string | null>(null)
  useLiveSync(true)
  const feed = matchFeed(db, m)
  const last = feed[0]
  const sel = players.find((p) => p.id === who)
  const nameOf = (pid: string) => db.players.find((p) => p.id === pid)?.name ?? t('Giocatore eliminato')
  const by = (mid?: string) => db.members.find((x) => x.id === mid)?.name
  const undo = (x: (typeof feed)[number]) => unmarkEvent(m.id, x.playerId, x.rule.id, x.id)

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <p className="flex min-w-0 flex-1 items-center gap-2 text-body-medium text-on-surface-variant"><Radio size={18} aria-hidden className="shrink-0 text-error" />{matchTitle(db, m)}</p>
        <MascotImg kind="spike" className="h-14 w-auto shrink-0" />
      </div>
      {mode === 'drive' && ['offline', 'auth', 'error'].includes(status) && <p className="notice" role="status">{statusMessage}</p>}

      <section aria-label={t('Giocatori')}>
        <div className="grid grid-cols-6 gap-1.5">
          {players.map((p) => <PlayerTile key={p.id} player={p} total={points(p.id)?.total} extra={sumParts(parts(p.id))} selected={who === p.id} onClick={() => setWho(who === p.id ? null : p.id)} />)}
        </div>
      </section>

      <section aria-label={t('Bonus e malus')}>
        {sel ? (
          <>
            {before ? <h3 className="text-title-medium">{sel.name}</h3> : <Toggle checked={!!score(sel.id)?.played} onChange={(played) => saveScore(m.id, sel.id, { played })} label={sel.name} hint={t('In campo: dopo la partita prende il voto')} />}
            <div className="mt-1 grid grid-cols-3 gap-1.5">
              {manual.map((r) => <RuleButton key={r.id} rule={r} times={eventCount(score(sel.id), r.id)} onClick={() => markEvent(m.id, sel.id, r.id)} />)}
            </div>
          </>
        ) : <p className="notice">{t('Tocca un giocatore, poi il bonus o malus da assegnargli.')}</p>}
      </section>

      {/* sempre in vista: l'ultimo tocco si annulla senza cercarlo */}
      <div className="sticky bottom-0 -mx-4 border-t border-outline-variant bg-surface-container-low px-4 py-2 md:-mx-6 md:px-6">
        <div className="flex min-h-10 items-center gap-2">
          <p className="min-w-0 flex-1 truncate text-body-medium" aria-live="polite">{last ? `${last.rule.icon} ${last.rule.name} · ${nameOf(last.playerId)}` : t('Ancora nessun bonus o malus')}</p>
          {last && <button type="button" className="btn btn-text shrink-0" onClick={() => undo(last)}><Undo2 size={18} />{t('Togli l’ultimo')}</button>}
        </div>
      </div>

      {before ? <p className="notice">{t('Bonus e malus segnati prima della partita contano solo per chi poi gioca.')}</p> : <SetsWon m={m} />}

      {feed.length > 1 && (
        <section>
          <h3 className="section-label">{t('Ultimi inserimenti')}</h3>
          <ul className="divide-y divide-outline-variant">
            {feed.slice(0, 30).map((x) => (
              <li key={x.id} className="flex items-center gap-3 py-1.5">
                <span aria-hidden className="text-title-large">{x.rule.icon}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-body-large">{nameOf(x.playerId)} <span className={x.rule.points < 0 ? 'text-error' : 'text-success'}>{signed(x.rule.points)}</span></span>
                  <span className="block truncate text-body-small text-on-surface-variant">{[x.rule.name, timeText(x.at), by(x.by)].filter(Boolean).join(' · ')}</span>
                </span>
                <button type="button" className="icon-btn" aria-label={t('Togli {what}', { what: `${x.rule.name}, ${nameOf(x.playerId)}` })} onClick={() => undo(x)}><Undo2 size={18} /></button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!before && missingVotes(db, m) > 0 && <button type="button" className="btn btn-tonal btn-large w-full" onClick={() => openSheet({ kind: 'scores', id: m.id })}><Star size={20} />{t('Partita finita? Dai i voti')}</button>}
      {!before && <CloseMatch m={m} />}
    </div>
  )
}

/** `extra`: bonus e malus di chi non è (ancora) in campo. */
function PlayerTile({ player, total, extra, selected, onClick }: { player: Player; total?: number; extra: number; selected: boolean; onClick: () => void }) {
  const on = total !== undefined
  const value = on ? fmt(total) : extra ? signed(extra) : ''
  return (
    <button type="button" aria-pressed={selected} onClick={onClick} aria-label={`${player.name}${value && `, ${value}`}`}
      className={`flex min-h-16 min-w-0 flex-col items-center justify-center rounded-md px-0.5 py-1.5 ${selected ? 'bg-primary text-on-primary' : on ? 'bg-surface-container-highest' : 'border border-outline-variant text-on-surface-variant'}`}>
      <span className="text-title-large font-semibold tabular-nums">{player.number ?? player.role}</span>
      <span className="w-full truncate text-center text-label-small">{player.name.split(' ').at(-1)}</span>
      <span className="text-label-small tabular-nums">{value || '–'}</span>
    </button>
  )
}

function RuleButton({ rule, times, onClick }: { rule: Rule; times: number; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label={`${rule.name} ${signed(rule.points)}`}
      className={`flex min-h-16 min-w-0 flex-col justify-between gap-1 rounded-md px-2 py-1.5 text-left ${rule.points < 0 ? 'bg-error-container text-on-error-container' : 'bg-success-container text-on-success-container'}`}>
      <span className="flex w-full items-center justify-between gap-1 text-label-medium tabular-nums"><span aria-hidden className="text-title-medium">{rule.icon}</span>{times > 0 && <span className="font-bold">×{times}</span>}<span>{signed(rule.points)}</span></span>
      <span className="line-clamp-2 w-full text-label-small leading-tight">{rule.name}</span>
    </button>
  )
}
