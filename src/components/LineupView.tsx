import { Check, Crown, RotateCcw, Save, UserRoundPlus } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { Player } from '../types'
import { EMPTY_DRAFT, FORMATION, ROLES, cleanDraft, draftCost, draftProblems, effectiveLineup, fmt, isAdmin, lineupSize, matchTitle, openMatches, playerStats, roleName, type Draft } from '../lib/game'
import { whenText } from '../lib/notifications'
import { countdown } from '../lib/time'
import { useUpdateBusy } from '../lib/updateGuard'
import { useNow } from '../lib/useNow'
import { useApp } from '../store/AppContext'
import { useUi } from '../store/UiContext'
import { t } from '../i18n'
import { HeaderActions } from './Chrome'
import { MascotImg } from './Mascots'
import { PlayerLine } from './parts'
import { Chip, EmptyState, PageHeader } from './ui'

export function LineupView() {
  const { db, me } = useApp()
  const { lineupMatch, goLineup, openSheet } = useUi()
  const now = useNow(30_000)
  const open = openMatches(db, now)
  const match = open.find((m) => m.id === lineupMatch) ?? open[0]
  const header = <PageHeader title={t('Formazione')} subtitle={me?.squad} right={<HeaderActions />} />

  if (!me) return <div>{header}<EmptyState mascot="coach" title={t('Chi sei?')} text={t('Scegli «Sono io» in Impostazioni → Lega e partecipanti.')} /></div>
  if (!match) {
    return (
      <div>{header}
        <EmptyState mascot="serveF" title={t('Nessuna formazione da schierare')} text={t('Si apre quando c’è una partita in programma.')}
          action={isAdmin(me) && <button type="button" className="btn btn-filled" onClick={() => openSheet({ kind: 'matchEdit' })}>{t('Nuova partita')}</button>} />
      </div>
    )
  }
  return (
    <div>{header}
      {open.length > 1 && <div className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4">{open.map((m) => <Chip key={m.id} selected={m.id === match.id} onClick={() => goLineup(m.id)}>{m.opponent}</Chip>)}</div>}
      <p className="text-title-medium">{matchTitle(db, match)}</p>
      <p className="mb-3 text-body-medium text-on-surface-variant">{whenText(match.at)} · {t('chiude tra {time}', { time: countdown(match.lockAt - now) })}</p>
      <Editor key={match.id} matchId={match.id} />
    </div>
  )
}

function Editor({ matchId }: { matchId: string }) {
  const { db, me, saveLineup, notify } = useApp()
  const match = db.matches.find((m) => m.id === matchId)!
  const eff = effectiveLineup(db, me!.id, match)
  const saved: Draft = eff ? cleanDraft(db, { playerIds: eff.lineup.playerIds, captainId: eff.lineup.captainId, reserveId: eff.lineup.reserveId }) : EMPTY_DRAFT
  const [edited, setEdited] = useState<Draft | null>(null)
  const d = cleanDraft(db, edited ?? saved)
  const dirty = !!edited && JSON.stringify(d) !== JSON.stringify(saved)
  useUpdateBusy(dirty)

  const size = lineupSize(db)
  const cost = draftCost(db, d)
  const { budget, byRole } = db.settings
  const problems = draftProblems(db, d)
  const avg = useMemo(() => new Map(playerStats(db).map((s) => [s.player.id, s])), [db])
  const players = db.players.filter((p) => !p.inactive).sort((a, b) => ROLES.indexOf(a.role) - ROLES.indexOf(b.role) || b.price - a.price)
  const chosen = d.playerIds.map((id) => players.find((p) => p.id === id)!)
  const full = (p: Player) => (byRole ? chosen.filter((x) => x.role === p.role).length >= FORMATION[p.role] : chosen.length >= size)

  const toggle = (p: Player) => {
    if (d.playerIds.includes(p.id)) setEdited({ ...d, playerIds: d.playerIds.filter((x) => x !== p.id), captainId: d.captainId === p.id ? null : d.captainId })
    else if (d.reserveId === p.id) setEdited({ ...d, reserveId: null })
    else if (!full(p)) setEdited({ ...d, playerIds: [...d.playerIds, p.id] })
    else if (!d.reserveId) setEdited({ ...d, reserveId: p.id }) // titolari al completo: entra come riserva
    else notify(byRole ? t('Nel ruolo «{role}» sei al completo: togli prima qualcuno.', { role: roleName(p.role) }) : t('Formazione al completo: togli prima qualcuno.'))
  }
  const save = () => {
    if (!saveLineup(matchId, d)) { notify(t('Le formazioni sono chiuse.')); return }
    setEdited(null); notify(t('Formazione schierata 🏐'))
  }

  if (!players.length) return <EmptyState mascot="coach" title={t('La rosa è ancora vuota.')} text={t('Chi organizza deve prima aggiungere i giocatori.')} />
  return (
    <>
      <Court chosen={chosen} draft={d} size={size} reserve={players.find((p) => p.id === d.reserveId)} onRemove={toggle} />

      <div className="card mt-3 p-4">
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between"><span className="text-title-small">{t('Crediti')}</span><span className={`text-title-medium tabular-nums ${cost > budget ? 'text-error' : ''}`}>{fmt(cost)} / {fmt(budget)}</span></div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-container-highest" role="progressbar" aria-label={t('Crediti')} aria-valuenow={cost} aria-valuemin={0} aria-valuemax={budget}>
              <div className={`h-full rounded-full transition-all ${cost > budget ? 'bg-error' : 'bg-primary'}`} style={{ width: `${Math.min(100, (cost / Math.max(1, budget)) * 100)}%` }} />
            </div>
            <p className="mt-2 text-body-medium text-on-surface-variant" role="status">
              {problems.length ? problems.join(' · ') : dirty || eff?.inherited || !eff ? t('Tutto a posto: puoi schierarla.') : t('Formazione schierata')}
            </p>
          </div>
          <MascotImg kind="serveF" className="h-20 w-auto shrink-0" />
        </div>
        <div className="mt-3 flex gap-2">
          <button type="button" className="btn btn-filled flex-1" disabled={problems.length > 0 || (!dirty && !!eff && !eff.inherited)} onClick={save}><Save size={18} />{t('Schiera')}</button>
          {dirty && <button type="button" className="btn btn-text" onClick={() => setEdited(null)}><RotateCcw size={18} />{t('Annulla')}</button>}
        </div>
      </div>

      <h2 className="section-label">{t('Tocca chi vuoi schierare')}</h2>
      <ul className="space-y-2">
        {players.map((p) => {
          const starter = d.playerIds.includes(p.id), reserve = d.reserveId === p.id, cap = d.captainId === p.id
          const s = avg.get(p.id)
          return (
            <li key={p.id} className={`flex items-center rounded-md transition-colors ${starter || reserve ? 'bg-secondary-container text-on-secondary-container' : 'bg-surface-container'}`}>
              <button type="button" aria-pressed={starter || reserve} data-inset-focus onClick={() => toggle(p)} className="min-w-0 flex-1 rounded-md p-3">
                <PlayerLine player={p} detail={[roleName(p.role), t('base {n}', { n: fmt(p.base) }), s?.games ? t('media {n}', { n: fmt(s.avg) }) : ''].filter(Boolean).join(' · ')}>
                  {starter && <Check size={20} aria-hidden className="shrink-0 text-primary" />}
                  {reserve && <span className="shrink-0 text-label-medium">{t('Riserva')}</span>}
                  <span className="w-10 shrink-0 text-right text-title-medium tabular-nums" aria-label={t('{n} crediti', { n: fmt(p.price) })}>{fmt(p.price)}</span>
                </PlayerLine>
              </button>
              {starter
                ? <button type="button" aria-pressed={cap} aria-label={t('Capitano: {name}', { name: p.name })} title={t('Capitano')} onClick={() => setEdited({ ...d, captainId: p.id })} className={`icon-btn mr-2 ${cap ? '!bg-tertiary-container !text-on-tertiary-container' : ''}`}><Crown size={20} /></button>
                : <button type="button" aria-pressed={reserve} aria-label={t('Riserva: {name}', { name: p.name })} title={t('Riserva')} onClick={() => setEdited({ ...d, reserveId: reserve ? null : p.id })} className="icon-btn mr-2"><UserRoundPlus size={20} /></button>}
            </li>
          )
        })}
      </ul>
      <p className="mt-3 px-1 text-body-small text-on-surface-variant">{t('La corona sceglie il capitano (punti ×{n}). La riserva entra al posto del primo titolare che non gioca, senza il bonus del capitano.', { n: fmt(db.settings.captain) })}</p>
    </>
  )
}

/** I titolari sul campo: rete in alto, poi la riserva in panchina. */
function Court({ chosen, draft, size, reserve, onRemove }: { chosen: Player[]; draft: Draft; size: number; reserve?: Player; onRemove: (p: Player) => void }) {
  const slots = Array.from({ length: Math.max(size, chosen.length) }, (_, i) => chosen[i])
  return (
    <section aria-label={t('In campo')} className="overflow-hidden rounded-xl">
      <div className="court px-3 pb-4 text-on-custom">
        <div aria-hidden className="court-net -mx-3 mb-4 h-4" />
        <ul className="flex flex-wrap justify-center gap-y-4">
          {slots.map((p, i) => (
            <li key={p?.id ?? i} className="flex w-1/3 justify-center">
              {p ? (
                <button type="button" onClick={() => onRemove(p)} aria-label={t('Togli {name}', { name: p.name })} className="flex w-full flex-col items-center gap-1 rounded-md p-1">
                  {p.mascot ? (
                    <span className={`relative flex h-12 w-12 items-center justify-center rounded-full ${draft.captainId === p.id ? 'bg-tertiary-container ring-2 ring-tertiary' : 'bg-primary-container'}`}>
                      <MascotImg kind={p.mascot === 'girl' ? 'faceF' : 'face'} className="h-10 w-10 object-contain" />
                      {draft.captainId === p.id
                        ? <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-tertiary text-on-tertiary"><Crown size={12} /></span>
                        : p.number !== undefined && <span className="absolute -bottom-0.5 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold leading-none text-on-primary">{p.number}</span>}
                    </span>
                  ) : (
                    <span className={`flex h-12 w-12 items-center justify-center rounded-full text-title-medium font-bold ${draft.captainId === p.id ? 'bg-tertiary-container text-on-tertiary-container' : 'bg-primary-container text-on-primary-container'}`}>{draft.captainId === p.id ? <Crown size={22} /> : p.number ?? p.role}</span>
                  )}
                  <span className="max-w-full truncate text-label-medium">{p.name.split(' ').at(-1)}</span>
                </button>
              ) : <span className="flex flex-col items-center gap-1 p-1"><span className="h-12 w-12 rounded-full border-2 border-dashed border-current" /><span className="text-label-medium">{t('Posto vuoto')}</span></span>}
            </li>
          ))}
        </ul>
      </div>
      <div className="flex items-center gap-2 bg-surface-container-highest px-4 py-2 text-body-medium">
        <span className="text-label-medium text-on-surface-variant">{t('In panchina')}</span>
        <span className="truncate font-medium">{reserve?.name ?? t('nessuna riserva')}</span>
      </div>
    </section>
  )
}
