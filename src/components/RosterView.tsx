import { useState } from 'react'
import type { AutoRule, Rule } from '../types'
import { ROLES, fmt, isAdmin, roleName, signed } from '../lib/game'
import { useApp } from '../store/AppContext'
import { useUi } from '../store/UiContext'
import { t } from '../i18n'
import { Fab, HeaderActions } from './Chrome'
import { MascotImg } from './Mascots'
import { PlayerLine } from './parts'
import { EmptyState, PageHeader, Segmented } from './ui'

export const autoLabel = (a?: AutoRule): string => (a === 'win' ? t('Da solo, a chi gioca se si vince') : a === 'cleanWin' ? t('Da solo, a chi gioca se si vince 3–0') : a === 'loss' ? t('Da solo, a chi gioca se si perde') : t('A mano, ogni volta che succede'))

export function RosterView() {
  const { db, me } = useApp()
  const { openSheet } = useUi()
  const [view, setView] = useState<'players' | 'rules'>('players')
  const admin = isAdmin(me)
  const players = [...db.players].sort((a, b) => Number(!!a.inactive) - Number(!!b.inactive) || ROLES.indexOf(a.role) - ROLES.indexOf(b.role) || a.name.localeCompare(b.name))
  const groups = [{ title: t('Bonus'), list: db.rules.filter((r) => r.points >= 0).sort((a, b) => b.points - a.points) }, { title: t('Malus'), list: db.rules.filter((r) => r.points < 0).sort((a, b) => a.points - b.points) }]
  return (
    <div>
      <PageHeader title={t('Rosa e regole')} subtitle={db.settings.teamName} right={<HeaderActions />} />
      <Segmented value={view} options={[{ id: 'players', label: t('Giocatori') }, { id: 'rules', label: t('Bonus e malus') }]} onChange={setView} />
      {view === 'players' ? (
        players.length ? (
          <ul className="mt-4 space-y-2">
            {players.map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => openSheet({ kind: 'player', id: p.id })} className={`card w-full p-3 ${p.inactive ? 'opacity-60' : ''}`}>
                  <PlayerLine player={p} detail={`${roleName(p.role)}${p.inactive ? ` · ${t('fuori rosa')}` : ''}`}>
                    <span className="text-right text-body-small text-on-surface-variant"><span className="block text-title-medium tabular-nums text-on-surface">{fmt(p.base)}</span>{t('punti base')}</span>
                    <span className="ml-2 text-right text-body-small text-on-surface-variant"><span className="block text-title-medium tabular-nums text-on-surface">{fmt(p.price)}</span>{t('crediti')}</span>
                  </PlayerLine>
                </button>
              </li>
            ))}
          </ul>
        ) : <EmptyState className="card mt-4" mascot="coach" title={t('La rosa è ancora vuota.')} text={admin ? t('Aggiungi i giocatori con i loro punti base e quanto costano.') : t('Chi organizza deve prima aggiungere i giocatori.')} />
      ) : (
        <>
          <div className="mt-4 flex items-center gap-3">
            <MascotImg kind="coach" className="h-16 w-auto shrink-0" />
            <p className="text-body-medium text-on-surface-variant">{t('Chi scende in campo prende i suoi punti base, poi si sommano bonus e malus.')}</p>
          </div>
          {groups.map(({ title, list }) => (
            <section key={title}>
              <h2 className="section-label">{title}</h2>
              <ul className="card divide-y divide-outline-variant">{list.map((r) => <li key={r.id}><RuleRow rule={r} onClick={admin ? () => openSheet({ kind: 'ruleEdit', id: r.id }) : undefined} /></li>)}</ul>
            </section>
          ))}
        </>
      )}
      {admin && (view === 'players'
        ? <Fab label={t('Giocatore')} onClick={() => openSheet({ kind: 'playerEdit' })} />
        : <Fab label={t('Bonus o malus')} onClick={() => openSheet({ kind: 'ruleEdit' })} />)}
    </div>
  )
}

function RuleRow({ rule, onClick }: { rule: Rule; onClick?: () => void }) {
  const body = (
    <>
      <span aria-hidden className="w-8 text-center text-headline-small">{rule.icon}</span>
      <span className="min-w-0 flex-1"><span className="block text-body-large">{rule.name}</span>{rule.auto && <span className="block text-body-small text-on-surface-variant">{autoLabel(rule.auto)}</span>}</span>
      <span className={`text-title-medium tabular-nums ${rule.points < 0 ? 'text-error' : 'text-success'}`}>{signed(rule.points)}</span>
    </>
  )
  const cls = 'flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left'
  return onClick ? <button type="button" data-inset-focus className={cls} onClick={onClick}>{body}</button> : <div className={cls}>{body}</div>
}
