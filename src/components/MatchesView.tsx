import { byDate, isAdmin } from '../lib/game'
import { useNow } from '../lib/useNow'
import { useApp } from '../store/AppContext'
import { useUi } from '../store/UiContext'
import { t } from '../i18n'
import { Fab, HeaderActions } from './Chrome'
import { MascotImg } from './Mascots'
import { MatchCard } from './parts'
import { EmptyState, PageHeader } from './ui'

export function MatchesView() {
  const { db, me } = useApp()
  const { openSheet } = useUi()
  const now = useNow(30_000)
  const upcoming = db.matches.filter((m) => !m.publishedAt).sort(byDate)
  const played = db.matches.filter((m) => m.publishedAt).sort((a, b) => byDate(b, a))
  return (
    <div>
      <PageHeader title={t('Partite')} subtitle={db.settings.teamName} right={<HeaderActions />} />
      {!db.matches.length && <EmptyState mascot="dig" title={t('Il calendario è vuoto')} text={isAdmin(me) ? t('Aggiungi la prossima partita per aprire le formazioni.') : t('Appena chi organizza ne aggiunge una, la trovi qui.')} />}
      {[{ title: t('Da giocare'), list: upcoming, mascot: 'dig' as const }, { title: t('Giocate'), list: played, mascot: 'block' as const }].map(({ title, list, mascot }) => list.length > 0 && (
        <section key={title}>
          <div className="flex items-end justify-between">
            <h2 className="section-label">{title}</h2>
            <MascotImg kind={mascot} className="-mb-1 h-16 w-auto" />
          </div>
          <div className="space-y-2">{list.map((m) => <MatchCard key={m.id} match={m} now={now} onClick={() => openSheet({ kind: 'match', id: m.id })} />)}</div>
        </section>
      ))}
      {isAdmin(me) && <Fab label={t('Partita')} onClick={() => openSheet({ kind: 'matchEdit' })} />}
    </div>
  )
}
