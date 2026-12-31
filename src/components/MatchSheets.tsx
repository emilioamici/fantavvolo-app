import { ChevronDown, ClipboardList, LockOpen, Megaphone, Pencil, Shirt, Trash2 } from 'lucide-react'
import { useState } from 'react'
import type { Match } from '../types'
import { effectiveLineup, fmt, hasResult, isAdmin, isLocked, matchPoints, matchRanking, matchTitle, pairId, playerPoints, resultText, roleName, rulesFor, signed } from '../lib/game'
import { whenText } from '../lib/notifications'
import { fromLocalInput, toLocalInput } from '../lib/time'
import { useNow } from '../lib/useNow'
import { useApp } from '../store/AppContext'
import { useUi } from '../store/UiContext'
import { t } from '../i18n'
import { askConfirm } from './Confirm'
import { MascotImg } from './Mascots'
import { CaptainMark, PlayerLine, Rank, breakdown, matchMascot, matchState } from './parts'
import { Avatar, Segmented, Sheet, SheetSave, Stepper, TextField, Toggle } from './ui'

export interface SheetProps { open: boolean; id?: string; onClose: () => void }

/* ------------------------------------------------------------------ dettaglio di una partita */

export function MatchSheet({ open, id, onClose }: SheetProps) {
  const { db } = useApp()
  const m = db.matches.find((x) => x.id === id)
  return <Sheet open={open && !!m} onClose={onClose} title={m ? matchTitle(db, m) : ''}>{m && <MatchDetail m={m} />}</Sheet>
}

function MatchDetail({ m }: { m: Match }) {
  const { db, me, deleteMatch, reopenMatch } = useApp()
  const { openSheet, goLineup } = useUi()
  const now = useNow(30_000)
  const locked = isLocked(m, now)
  const admin = isAdmin(me)
  const points = matchPoints(db, m)
  const ranking = matchRanking(db, m)
  const [who, setWho] = useState<string | null>(null)
  const player = (pid: string) => db.players.find((p) => p.id === pid)
  const best = [...points].sort((a, b) => b[1].total - a[1].total)

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          {hasResult(m) && <p className="text-display-small font-semibold tabular-nums">{resultText(m)}</p>}
          <p className="text-body-medium">{whenText(m.at)}{m.place ? ` · ${m.place}` : ''}</p>
          <p className="text-body-medium text-on-surface-variant">{matchState(m, now)}</p>
        </div>
        <MascotImg kind={hasResult(m) ? matchMascot(m) : locked ? 'whistle' : 'dig'} className="h-24 w-auto shrink-0" />
      </div>

      {(admin || !locked) && (
        <div className="flex flex-wrap gap-2">
          {!locked && me && <button type="button" className="btn btn-filled" onClick={() => goLineup(m.id)}><Shirt size={18} />{t('Formazione')}</button>}
          {admin && locked && !m.publishedAt && <button type="button" className="btn btn-filled" onClick={() => openSheet({ kind: 'scores', id: m.id })}><ClipboardList size={18} />{t('Inserisci i punteggi')}</button>}
          {admin && m.publishedAt && <button type="button" className="btn btn-tonal" onClick={() => void askConfirm({ title: t('Riaprire la giornata?'), text: t('Esce dalla classifica finché non la pubblichi di nuovo. I punteggi inseriti restano.'), confirm: t('Riapri') }).then((yes) => { if (yes) { reopenMatch(m.id); openSheet({ kind: 'scores', id: m.id }) } })}><LockOpen size={18} />{t('Riapri e correggi')}</button>}
          {admin && !m.publishedAt && <button type="button" className="btn btn-tonal" onClick={() => openSheet({ kind: 'matchEdit', id: m.id })}><Pencil size={18} />{t('Modifica')}</button>}
          {admin && <button type="button" className="btn btn-text btn-danger" onClick={() => void askConfirm({ title: t('Eliminare la partita?'), text: t('Si cancellano anche formazioni e punteggi.'), confirm: t('Elimina'), danger: true }).then((yes) => { if (yes) { openSheet(null); deleteMatch(m.id) } })}><Trash2 size={18} />{t('Elimina')}</button>}
        </div>
      )}

      {!locked ? (
        <section>
          <h3 className="section-label">{t('Chi ha schierato')}</h3>
          <ul className="divide-y divide-outline-variant">
            {db.members.map((x) => {
              const eff = effectiveLineup(db, x.id, m)
              return <li key={x.id} className="flex items-center gap-3 py-2"><Avatar member={x} size={32} /><span className="min-w-0 flex-1 truncate text-body-large">{x.squad}</span><span className="text-body-small text-on-surface-variant">{!eff ? t('manca') : eff.inherited ? t('vale l’ultima') : t('schierata')}</span></li>
            })}
          </ul>
          <p className="mt-2 text-body-small text-on-surface-variant">{t('Le formazioni degli altri si vedono dopo la chiusura.')}</p>
        </section>
      ) : (
        <>
          <section>
            <h3 className="section-label">{m.publishedAt ? t('Classifica della giornata') : points.size ? t('Punti provvisori') : t('Formazioni')}</h3>
            <ol className="space-y-2">
              {ranking.map(({ member, result, rank }) => (
                <li key={member.id} className={`rounded-md ${member.id === me?.id ? 'bg-secondary-container text-on-secondary-container' : 'bg-surface-container'}`}>
                  <button type="button" aria-expanded={who === member.id} onClick={() => setWho(who === member.id ? null : member.id)} className="flex w-full items-center gap-3 rounded-md p-3 text-left">
                    {points.size > 0 && <Rank n={rank} />}<Avatar member={member} size={32} />
                    <span className="min-w-0 flex-1 truncate text-title-medium">{member.squad}</span>
                    {points.size > 0 && <span className="text-title-large font-semibold tabular-nums">{fmt(result.total)}</span>}
                    <ChevronDown size={20} aria-hidden className={`transition-transform ${who === member.id ? 'rotate-180' : ''}`} />
                  </button>
                  {who === member.id && (
                    <ul className="space-y-1 border-t border-outline-variant px-3 py-2 text-body-medium">
                      {result.slots.map((s) => (
                        <li key={s.playerId} className="flex items-center gap-2 py-1">
                          <span className="min-w-0 flex-1">
                            <span className={s.points || !points.size ? '' : 'line-through opacity-70'}>{player(s.playerId)?.name ?? t('Giocatore eliminato')}</span> {s.captain && <CaptainMark />}
                            {s.sub && <span className="block">↳ {player(s.sub.playerId)?.name} ({t('riserva')})</span>}
                          </span>
                          {points.size > 0 && <span className="tabular-nums">{fmt(s.counted)}</span>}
                        </li>
                      ))}
                      {result.reserveId && !result.reserveUsed && <li className="py-1 text-on-surface-variant">{t('In panchina')}: {player(result.reserveId)?.name}</li>}
                      {result.inherited && <li className="py-1 text-body-small text-on-surface-variant">{t('Formazione della giornata precedente')}</li>}
                    </ul>
                  )}
                </li>
              ))}
            </ol>
            {!ranking.length && <p className="text-body-medium text-on-surface-variant">{t('Nessuno aveva schierato una formazione.')}</p>}
          </section>
          {best.length > 0 && (
            <section>
              <h3 className="section-label">{t('Punti dei giocatori')}</h3>
              <ul className="space-y-2">
                {best.map(([pid, p]) => <li key={pid} className="card p-3"><PlayerLine player={player(pid)} detail={breakdown(p)}><span className="text-title-large font-semibold tabular-nums">{fmt(p.total)}</span></PlayerLine></li>)}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ crea o modifica */

export function MatchEditSheet({ open, id, onClose }: SheetProps) {
  const { db } = useApp()
  const m = db.matches.find((x) => x.id === id)
  return <Sheet form open={open} onClose={onClose} title={m ? t('Modifica partita') : t('Nuova partita')}>{open && <MatchForm m={m} onClose={onClose} />}</Sheet>
}

function nextEvening(): number { const d = new Date(Date.now() + 7 * 86_400_000); d.setHours(20, 0, 0, 0); return d.getTime() }

function MatchForm({ m, onClose }: { m?: Match; onClose: () => void }) {
  const { saveMatch } = useApp()
  const [opponent, setOpponent] = useState(m?.opponent ?? '')
  const [home, setHome] = useState(m?.home ?? true)
  const [place, setPlace] = useState(m?.place ?? '')
  const [at, setAt] = useState(toLocalInput(m?.at ?? nextEvening()))
  const [sameLock, setSameLock] = useState(!m || m.lockAt === m.at)
  const [lock, setLock] = useState(toLocalInput(m?.lockAt ?? nextEvening()))
  const start = fromLocalInput(at)
  const lockAt = sameLock ? start : fromLocalInput(lock)
  const late = start !== null && lockAt !== null && lockAt > start
  return (
    <div className="space-y-4">
      <SheetSave label={t('Salva la partita')} disabled={!opponent.trim() || start === null || lockAt === null || late} onClick={() => { saveMatch({ ...(m ? { id: m.id } : {}), opponent: opponent.trim(), home, place: place.trim() || undefined, at: start!, lockAt: lockAt! }); onClose() }} />
      <TextField label={t('Avversari')} value={opponent} onChange={(e) => setOpponent(e.target.value)} />
      <Segmented value={home ? 'home' : 'away'} options={[{ id: 'home', label: t('In casa') }, { id: 'away', label: t('Fuori casa') }]} onChange={(v) => setHome(v === 'home')} />
      <TextField type="datetime-local" label={t('Inizio')} value={at} onChange={(e) => setAt(e.target.value)} />
      <TextField label={t('Dove (facoltativo)')} value={place} onChange={(e) => setPlace(e.target.value)} />
      <Toggle checked={sameLock} onChange={setSameLock} label={t('Formazioni aperte fino all’inizio')} />
      {!sameLock && <TextField type="datetime-local" label={t('Le formazioni chiudono')} value={lock} onChange={(e) => setLock(e.target.value)} error={late ? t('Deve essere prima dell’inizio') : undefined} />}
      {start !== null && start < Date.now() && !m && <p className="notice">{t('La partita è già iniziata: varranno le ultime formazioni schierate.')}</p>}
    </div>
  )
}

/* ------------------------------------------------------------------ punteggi */

export function ScoresSheet({ open, id, onClose }: SheetProps) {
  const { db } = useApp()
  const m = db.matches.find((x) => x.id === id)
  return <Sheet open={open && !!m} onClose={onClose} title={t('Punteggi')}>{open && m && <ScoreEditor m={m} />}</Sheet>
}

/** Ogni tocco si salva da solo: si può segnare anche dal vivo, in più persone, e pubblicare alla fine. */
function ScoreEditor({ m }: { m: Match }) {
  const { db, saveMatch, saveScore, publishMatch } = useApp()
  const { openSheet } = useUi()
  const [who, setWho] = useState<string | null>(null)
  const rules = rulesFor(db, m)
  const manual = rules.filter((r) => !r.auto).sort((a, b) => b.points - a.points)
  const score = (pid: string) => db.scores.find((s) => s.id === pairId(m.id, pid))
  const players = db.players.filter((p) => !p.inactive || score(p.id)?.played).sort((a, b) => (a.number ?? 999) - (b.number ?? 999) || a.name.localeCompare(b.name))
  const played = players.filter((p) => score(p.id)?.played).length
  const setResult = (us: number, them: number) => saveMatch({ ...m, us, them })
  const validResult = hasResult(m) && m.us !== m.them

  const publish = async () => {
    if (await askConfirm({ title: t('Pubblicare i punteggi?'), text: t('Entrano in classifica e i partecipanti ricevono la notifica.'), confirm: t('Pubblica') })) { publishMatch(m.id); openSheet({ kind: 'match', id: m.id }) }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <p className="min-w-0 flex-1 text-body-medium text-on-surface-variant">{matchTitle(db, m)}</p>
        <MascotImg kind="whistle" className="h-14 w-auto shrink-0" />
      </div>
      <section className="form-group space-y-2 p-4">
        <h3 className="text-title-small">{t('Set vinti')}</h3>
        {[{ name: db.settings.teamName, value: m.us ?? 0, set: (n: number) => setResult(n, m.them ?? 0) }, { name: m.opponent, value: m.them ?? 0, set: (n: number) => setResult(m.us ?? 0, n) }].map((x) => (
          <div key={x.name} className="flex items-center justify-between gap-3"><span className="min-w-0 truncate text-body-large">{x.name}</span><Stepper label={x.name} value={x.value} max={5} onChange={x.set} /></div>
        ))}
      </section>

      <section>
        <div className="flex items-center justify-between"><h3 className="section-label">{t('Chi ha giocato')}</h3>
          {played < players.length && <button type="button" className="btn btn-text" onClick={() => players.forEach((p) => { if (!score(p.id)?.played) saveScore(m.id, p.id, { played: true }) })}>{t('Tutti')}</button>}
        </div>
        <ul className="space-y-2">
          {players.map((p) => {
            const s = score(p.id)
            const pts = playerPoints(s, m, rules)
            const expanded = who === p.id && !!pts
            return (
              <li key={p.id} className="card">
                <div className="flex items-center gap-1 pr-2">
                  <button type="button" data-inset-focus className="min-w-0 flex-1 rounded-md p-3" aria-expanded={expanded} onClick={() => { if (!pts) saveScore(m.id, p.id, { played: true }); setWho(expanded ? null : p.id) }}>
                    <PlayerLine player={p} detail={pts ? breakdown(pts) : `${roleName(p.role)} · ${t('non ha giocato')}`}>{pts && <span className="text-title-large font-semibold tabular-nums">{fmt(pts.total)}</span>}</PlayerLine>
                  </button>
                  <input type="checkbox" className="h-5 w-5 shrink-0 accent-[var(--md-sys-color-primary)]" checked={!!pts} aria-label={t('{name} ha giocato', { name: p.name })} onChange={(e) => { saveScore(m.id, p.id, { played: e.target.checked }); if (!e.target.checked) setWho(null) }} />
                </div>
                {expanded && s && (
                  <div className="space-y-1 border-t border-outline-variant p-3">
                    <div className="flex items-center justify-between gap-2 pb-2"><span className="text-title-small">{t('Punti base')}</span><Stepper label={t('Punti base')} value={s.base} text={fmt(s.base)} step={0.5} max={20} onChange={(base) => saveScore(m.id, p.id, { base })} /></div>
                    {manual.map((r) => (
                      <div key={r.id} className="flex items-center justify-between gap-2">
                        <span className="min-w-0 text-body-medium"><span aria-hidden>{r.icon}</span> {r.name} <span className={r.points < 0 ? 'text-error' : 'text-success'}>{signed(r.points)}</span></span>
                        <Stepper label={r.name} value={s.events[r.id] ?? 0} max={99} onChange={(n) => saveScore(m.id, p.id, { events: { ...s.events, [r.id]: n } })} />
                      </div>
                    ))}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      </section>

      <p className="text-body-small text-on-surface-variant">{t('Si salva da solo a ogni tocco. Finché non pubblichi, i punti sono provvisori.')}</p>
      <button type="button" className="btn btn-filled btn-large w-full" disabled={!played || !validResult} onClick={() => void publish()}><Megaphone size={20} />{t('Pubblica la giornata')}</button>
      {(!played || !validResult) && <p className="text-center text-body-small text-on-surface-variant">{!validResult ? t('Prima inserisci il risultato.') : t('Prima indica chi ha giocato.')}</p>}
    </div>
  )
}
