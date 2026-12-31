import { ArrowRight, CalendarPlus, Check, Shirt, UserPlus, Users } from 'lucide-react'
import { byDate, canScore, effectiveLineup, fmt, isAdmin, isLive, isLocked, matchRanking, matchTitle, openMatches, publishedMatches, resultText, standings } from '../lib/game'
import { whenText } from '../lib/notifications'
import { openSettingsAt } from '../lib/settingsSections'
import { countdown } from '../lib/time'
import { useNow } from '../lib/useNow'
import { useApp } from '../store/AppContext'
import { useUi } from '../store/UiContext'
import { t } from '../i18n'
import { HeaderActions } from './Chrome'
import { MascotImg } from './Mascots'
import { ScoreButtons } from './MatchSheets'
import { Rank, matchMascot, matchState } from './parts'
import { Avatar, EmptyState, PageHeader } from './ui'

export function HomeView() {
  const { db, me } = useApp()
  const { setTab, openSheet, goLineup } = useUi()
  const now = useNow(30_000)
  const admin = isAdmin(me)
  const next = openMatches(db, now)[0]
  const waiting = db.matches.filter((m) => isLocked(m, now) && !m.publishedAt).sort(byDate)
  const last = publishedMatches(db).at(-1)
  const table = standings(db)
  const eff = next && me ? effectiveLineup(db, me.id, next) : null
  const top = table.filter((s, i) => i < 3 || s.member.id === me?.id)

  return (
    <div>
      <PageHeader title={me ? t('Ciao {name}!', { name: me.name }) : t('Ciao!')} subtitle={db.leagueName} right={<HeaderActions />} />
      <div className="space-y-4">
        {admin && <Setup />}

        {next ? (
          <section className="relative overflow-hidden rounded-xl bg-primary-container p-5 text-on-primary-container" aria-label={t('Prossima partita')}>
            <MascotImg kind="spike" className="absolute right-2 top-3 h-28 w-auto opacity-95 sm:h-36" />
            <div className="relative pr-20 sm:pr-28">
              <p className="text-label-large">{t('Prossima partita')}</p>
              <h2 className="mt-1 text-headline-small font-semibold">{matchTitle(db, next)}</h2>
              <p className="text-body-medium">{whenText(next.at)}{next.place ? ` · ${next.place}` : ''}</p>
              <p className="mt-4 text-display-small font-semibold tabular-nums">{countdown(next.lockAt - now)}</p>
              <p className="text-body-medium">{t('alla chiusura delle formazioni')}</p>
              <p className="mt-4 flex items-center gap-2 text-body-medium">
                {eff && !eff.inherited ? <><Check size={18} aria-hidden />{t('Formazione schierata')}</> : eff ? t('Se non la cambi, vale l’ultima formazione.') : t('Non hai ancora una formazione.')}
              </p>
            </div>
            {me && <button type="button" className="btn btn-large relative mt-3 w-full bg-on-primary-container text-primary-container" onClick={() => goLineup(next.id)}><Shirt size={20} />{eff && !eff.inherited ? t('Modifica la formazione') : t('Schiera la formazione')}</button>}
          </section>
        ) : !waiting.length && (
          <EmptyState mascot="spike" title={t('Nessuna partita in programma')} text={admin ? t('Aggiungi la prossima partita per aprire le formazioni.') : t('Appena chi organizza ne aggiunge una, la trovi qui.')}
            action={admin && <button type="button" className="btn btn-filled" onClick={() => openSheet({ kind: 'matchEdit' })}><CalendarPlus size={18} />{t('Nuova partita')}</button>} />
        )}

        {waiting.map((m) => (
          <section key={m.id} className="card p-4">
            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-label-large text-on-surface-variant">{matchState(m, now)}</p>
                <h2 className="text-title-large">{matchTitle(db, m)}</h2>
              </div>
              <MascotImg kind={isLive(m, now) ? 'spike' : 'whistle'} className="h-16 w-auto shrink-0" />
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {canScore(me) && <ScoreButtons id={m.id} live={isLive(m, now)} />}
              <button type="button" className={`btn ${canScore(me) ? 'btn-text order-2' : 'btn-tonal'}`} onClick={() => openSheet({ kind: 'match', id: m.id })}>{isLive(m, now) ? t('Segui la partita') : t('Vedi le formazioni')}</button>
            </div>
          </section>
        ))}

        {last && <LastRound id={last.id} />}

        {last && (
          <section className="card p-4">
            <div className="mb-2 flex items-center justify-between"><h2 className="text-title-medium">{t('Classifica')}</h2><button type="button" className="btn btn-text -mr-3" onClick={() => setTab('ranking')}>{t('Vedi tutta')}</button></div>
            <ol className="space-y-1">
              {top.map((s) => (
                <li key={s.member.id} className={`flex items-center gap-3 rounded-md px-2 py-2 ${s.member.id === me?.id ? 'bg-secondary-container text-on-secondary-container' : ''}`}>
                  <Rank n={s.rank} /><Avatar member={s.member} size={32} />
                  <span className="min-w-0 flex-1 truncate text-title-small">{s.member.squad}</span>
                  <span className="text-title-medium tabular-nums">{fmt(s.total)}</span>
                </li>
              ))}
            </ol>
          </section>
        )}
      </div>
    </div>
  )
}

/** L'ultima giornata: i miei punti, il mio posto e chi ha vinto. */
function LastRound({ id }: { id: string }) {
  const { db, me } = useApp()
  const { openSheet } = useUi()
  const m = db.matches.find((x) => x.id === id)!
  const ranking = matchRanking(db, m)
  const mine = ranking.find((r) => r.member.id === me?.id)
  return (
    <button type="button" className="card flex w-full items-center gap-3 p-4 text-left" onClick={() => openSheet({ kind: 'match', id })}>
      <span className="min-w-0 flex-1">
        <span className="flex items-center justify-between text-label-large text-on-surface-variant">{t('Ultima giornata')}<ArrowRight size={18} aria-hidden /></span>
        <span className="block text-title-large">{matchTitle(db, m)} {resultText(m)}</span>
        <span className="mt-2 flex items-end gap-3">
          {mine && <span className="text-display-small font-semibold tabular-nums text-primary">{fmt(mine.result.total)}</span>}
          <span className="pb-1 text-body-medium text-on-surface-variant">
            {mine && <span className="block">{t('i tuoi punti, {pos}º posto', { pos: mine.rank })}</span>}
            {ranking[0] && mine?.rank !== 1 && <span className="block">{t('Vince {squad} con {n}', { squad: ranking[0].member.squad, n: fmt(ranking[0].result.total) })}</span>}
          </span>
        </span>
      </span>
      <MascotImg kind={matchMascot(m)} className="h-24 w-auto shrink-0" />
    </button>
  )
}

/** Primi passi di chi organizza: sparisce quando la lega è pronta. */
function Setup() {
  const { db } = useApp()
  const { setTab, openSheet } = useUi()
  const steps = [
    { done: db.players.length > 0, label: t('Aggiungi i giocatori della squadra'), icon: Users, go: () => { setTab('roster'); openSheet({ kind: 'playerEdit' }) } },
    { done: db.matches.length > 0, label: t('Metti in calendario la prima partita'), icon: CalendarPlus, go: () => openSheet({ kind: 'matchEdit' }) },
    { done: db.members.length > 1, label: t('Invita chi gioca'), icon: UserPlus, go: () => { openSettingsAt('league'); setTab('settings') } },
  ]
  if (steps.every((s) => s.done)) return null
  return (
    <section className="card p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-title-medium">{t('Prepara la lega')}</h2>
        <MascotImg kind="coach" className="h-14 w-auto shrink-0" />
      </div>
      <ul className="mt-2">
        {steps.map((s) => (
          <li key={s.label}>
            <button type="button" disabled={s.done} onClick={s.go} className="flex min-h-12 w-full items-center gap-3 rounded-md px-1 text-left text-body-large">
              <span className={`icon-tile ${s.done ? '!bg-success-container !text-on-success-container' : ''}`}>{s.done ? <Check size={20} /> : <s.icon size={20} />}</span>
              <span className={s.done ? 'text-on-surface-variant line-through' : ''}>{s.label}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
