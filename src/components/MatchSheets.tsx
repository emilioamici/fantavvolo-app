import { ChevronDown, ListPlus, ClipboardList, LockOpen, Pencil, Radio, Shirt, Trash2 } from 'lucide-react'
import { useState } from 'react'
import type { Match } from '../types'
import { canScore, effectiveLineup, fmt, hasOldPoints, hasResult, isAdmin, isLive, isLocked, matchPoints, matchRanking, matchTitle, resultText } from '../lib/game'
import { whenText } from '../lib/notifications'
import { fromLocalInput, toLocalInput } from '../lib/time'
import { useNow } from '../lib/useNow'
import { useLiveSync } from '../lib/useLiveSync'
import { useApp } from '../store/AppContext'
import { useUi } from '../store/UiContext'
import { t } from '../i18n'
import { askConfirm } from './Confirm'
import { MascotImg } from './Mascots'
import { CaptainMark, PlayerLine, Rank, breakdown, matchMascot, matchState } from './parts'
import { Avatar, Segmented, Sheet, SheetSave, TextField, Toggle } from './ui'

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
  const live = isLive(m, now)
  useLiveSync(live)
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
        <MascotImg kind={hasResult(m) ? matchMascot(m) : live ? 'spike' : locked ? 'whistle' : 'dig'} className="h-24 w-auto shrink-0" />
      </div>

      {(canScore(me) || !locked) && (
        <div className="flex flex-wrap gap-2">
          {!locked && me && <button type="button" className="btn btn-filled" onClick={() => goLineup(m.id)}><Shirt size={18} />{t('Formazione')}</button>}
          {canScore(me) && locked && !m.publishedAt && <ScoreButtons id={m.id} live={live} />}
          {canScore(me) && !locked && <button type="button" className="btn btn-tonal" onClick={() => openSheet({ kind: 'live', id: m.id })}><ListPlus size={18} />{t('Bonus e malus')}</button>}
          {admin && m.publishedAt && <button type="button" className="btn btn-tonal" onClick={() => void askConfirm({ title: t('Riaprire la partita?'), text: `${t('Esce dalla classifica finché non la chiudi di nuovo.')} ${hasOldPoints(m) ? t('È stata chiusa con le regole di prima: i punti si ricalcolano solo con bonus e malus.') : t('I punteggi inseriti restano.')}`, confirm: t('Riapri') }).then((yes) => { if (yes) { reopenMatch(m.id); openSheet({ kind: 'scores', id: m.id }) } })}><LockOpen size={18} />{t('Riapri e correggi')}</button>}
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
            {!ranking.length && (
              <div className="flex items-center gap-3 rounded-md bg-surface-container p-3">
                <MascotImg kind="sadF" className="h-16 w-auto shrink-0" />
                <p className="text-body-medium text-on-surface-variant">{t('Nessuno aveva schierato una formazione.')}</p>
              </div>
            )}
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

/** Per admin e gestori: segnare dal vivo o compilare tutto insieme. Durante la partita viene prima il vivo. */
export function ScoreButtons({ id, live }: { id: string; live: boolean }) {
  const { me } = useApp()
  const { openSheet } = useUi()
  return (
    <>
      <button type="button" className={`btn ${live ? 'btn-filled' : 'btn-tonal order-1'}`} onClick={() => openSheet({ kind: 'live', id })}><Radio size={18} />{t('Partita live')}</button>
      <button type="button" className={`btn ${live ? 'btn-tonal' : 'btn-filled'}`} onClick={() => openSheet({ kind: 'scores', id })}><ClipboardList size={18} />{isAdmin(me) ? t('Punteggi e chiusura') : t('Punteggi')}</button>
    </>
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
