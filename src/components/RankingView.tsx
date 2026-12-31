import { ArrowDown, ArrowUp } from 'lucide-react'
import { useState } from 'react'
import { fmt, playerStats, publishedMatches, roleName, standings } from '../lib/game'
import { useApp } from '../store/AppContext'
import { useUi } from '../store/UiContext'
import { t } from '../i18n'
import { HeaderActions } from './Chrome'
import { MascotImg } from './Mascots'
import { PlayerLine, Rank } from './parts'
import { Avatar, EmptyState, PageHeader, Segmented } from './ui'

export function RankingView() {
  const { db, me } = useApp()
  const { openSheet } = useUi()
  const [view, setView] = useState<'squads' | 'players'>('squads')
  const rounds = publishedMatches(db).length
  const table = standings(db)
  const leader = table[0]
  return (
    <div>
      <PageHeader title={t('Classifica')} subtitle={rounds === 1 ? t('Dopo 1 giornata') : t('Dopo {n} giornate', { n: rounds })} right={<HeaderActions />} />
      <Segmented value={view} options={[{ id: 'squads', label: t('Fantasquadre') }, { id: 'players', label: t('Giocatori') }]} onChange={setView} />
      {rounds === 0 ? <EmptyState className="card mt-4" mascot="trophyF" title={t('Si parte da zero')} text={t('La classifica compare dopo la prima giornata pubblicata.')} />
        : view === 'squads' ? (
          <>
            {leader && (
              <div className="mt-4 flex items-center gap-3 rounded-xl bg-tertiary-container p-4 text-on-tertiary-container">
                <MascotImg kind="trophyF" className="h-20 w-auto shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="text-label-medium">{t('In testa')}</p>
                  <p className="truncate text-title-large font-semibold">{leader.member.squad}</p>
                  <p className="text-body-medium tabular-nums">{t('{n} punti', { n: fmt(leader.total) })}</p>
                </div>
              </div>
            )}
            <ol className="mt-3 space-y-2">
              {table.map((s) => (
              <li key={s.member.id}>
                <button type="button" onClick={() => openSheet({ kind: 'member', id: s.member.id })} className={`flex w-full items-center gap-3 rounded-md p-3 text-left ${s.member.id === me?.id ? 'bg-secondary-container text-on-secondary-container' : 'bg-surface-container'}`}>
                  <Rank n={s.rank} /><Avatar member={s.member} size={40} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-title-medium">{s.member.squad}</span>
                    <span className="flex items-center gap-1 text-body-small text-on-surface-variant">{s.member.name}{s.wins > 0 && ` · ${s.wins === 1 ? t('1 giornata vinta') : t('{n} giornate vinte', { n: s.wins })}`}
                      {s.move !== 0 && <span className={`inline-flex items-center ${s.move > 0 ? 'text-success' : 'text-error'}`} aria-label={s.move > 0 ? t('sale di {n}', { n: s.move }) : t('scende di {n}', { n: -s.move })}>{s.move > 0 ? <ArrowUp size={14} /> : <ArrowDown size={14} />}{Math.abs(s.move)}</span>}
                    </span>
                  </span>
                  <span className="text-right"><span className="block text-title-large font-semibold tabular-nums">{fmt(s.total)}</span>{s.last !== null && <span className="block text-body-small text-on-surface-variant">{t('ultima {n}', { n: fmt(s.last) })}</span>}</span>
                </button>
              </li>
            ))}
          </ol>
          </>
        ) : (
          <ol className="mt-4 space-y-2">
            {playerStats(db).map((s) => (
              <li key={s.player.id}>
                <button type="button" onClick={() => openSheet({ kind: 'player', id: s.player.id })} className="card w-full p-3">
                  <PlayerLine player={s.player} detail={`${roleName(s.player.role)} · ${s.games === 1 ? t('1 partita') : t('{n} partite', { n: s.games })} · ${t('totale {n}', { n: fmt(s.total) })}`}>
                    <span className="text-right"><span className="block text-title-large font-semibold tabular-nums">{s.games ? fmt(s.avg) : '–'}</span><span className="block text-body-small text-on-surface-variant">{t('media')}</span></span>
                  </PlayerLine>
                </button>
              </li>
            ))}
          </ol>
        )}
    </div>
  )
}
