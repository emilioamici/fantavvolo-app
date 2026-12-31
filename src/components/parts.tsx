import { Crown, MapPin, Trophy } from 'lucide-react'
import type { ReactNode } from 'react'
import type { Match, Player } from '../types'
import { fmt, hasResult, isLocked, matchTitle, resultText, roleName, signed, type PlayerPoints } from '../lib/game'
import { whenText } from '../lib/notifications'
import { countdown } from '../lib/time'
import { useApp } from '../store/AppContext'
import { t } from '../i18n'
import { MascotImg } from './Mascots'

/** Numero di maglia (o il ruolo, se manca), oppure la mascotte scelta dal giocatore con il numero in piccolo. */
export function Jersey({ player, size = 40 }: { player?: Player; size?: number }) {
  if (player?.mascot) {
    return (
      <span aria-hidden className="relative inline-flex shrink-0 items-center justify-center rounded-md bg-primary-container" style={{ width: size, height: size }}>
        <MascotImg kind={player.mascot === 'girl' ? 'faceF' : 'face'} className="h-[92%] w-[92%] object-contain" />
        {player.number !== undefined && (
          <span className="absolute -bottom-1 -right-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold leading-none text-on-primary ring-2 ring-surface-container">
            {player.number}
          </span>
        )}
      </span>
    )
  }
  return <span aria-hidden className="inline-flex shrink-0 items-center justify-center rounded-md bg-primary-container font-bold text-on-primary-container" style={{ width: size, height: size, fontSize: size * 0.42 }}>{player?.number ?? player?.role ?? '?'}</span>
}

export const CaptainMark = () => <span className="inline-flex h-5 items-center gap-1 rounded-full bg-tertiary-container px-1.5 text-label-small font-bold text-on-tertiary-container"><Crown size={12} aria-hidden />{t('Cap.')}</span>

/** Riga «giocatore»: maglia, nome, dettaglio, contenuto a destra. */
export function PlayerLine({ player, detail, children }: { player?: Player; detail?: ReactNode; children?: ReactNode }) {
  return (
    <span className="flex w-full min-w-0 items-center gap-3">
      <Jersey player={player} />
      <span className="min-w-0 flex-1 text-left">
        <span className="block truncate text-title-medium">{player?.name ?? t('Giocatore eliminato')}</span>
        <span className="block text-body-small text-on-surface-variant">{detail ?? (player && roleName(player.role))}</span>
      </span>
      {children}
    </span>
  )
}

/** «Base 6 · 🎯 Ace ×2 +6 · 🥅 Battuta sbagliata −1» */
export const breakdown = (p: PlayerPoints): string => [t('Base {n}', { n: fmt(p.base) }), ...p.parts.map((x) => `${x.rule.icon} ${x.rule.name}${x.times > 1 ? ` ×${x.times}` : ''} ${signed(x.points)}`)].join(' · ')

/** Lo stato di una partita in parole. */
export function matchState(m: Match, now = Date.now()): string {
  if (m.publishedAt) return t('Punteggi pubblicati')
  if (!isLocked(m, now)) return t('Formazioni aperte: chiudono tra {time}', { time: countdown(m.lockAt - now) })
  return now < m.at ? t('Formazioni chiuse') : t('Punteggi in arrivo')
}

export function MatchCard({ match, onClick, now }: { match: Match; onClick: () => void; now: number }) {
  const { db } = useApp()
  return (
    <button type="button" onClick={onClick} className="card flex w-full items-center gap-4 p-4 text-left">
      <span className="min-w-0 flex-1">
        <span className="block text-title-medium">{matchTitle(db, match)}</span>
        <span className="block text-body-medium text-on-surface-variant">{whenText(match.at)}</span>
        {match.place && <span className="mt-0.5 flex items-center gap-1 text-body-small text-on-surface-variant"><MapPin size={14} aria-hidden />{match.place}</span>}
        <span className={`mt-1 block text-body-small ${isLocked(match, now) ? 'text-on-surface-variant' : 'text-primary'}`}>{matchState(match, now)}</span>
      </span>
      {hasResult(match) && <span className={`shrink-0 rounded-md px-3 py-2 text-title-large font-semibold tabular-nums ${match.us! > match.them! ? 'bg-success-container text-on-success-container' : 'bg-surface-container-highest'}`}>{resultText(match)}</span>}
    </button>
  )
}

/** Posto in classifica: oro per il primo, neutro per gli altri. */
export const Rank = ({ n }: { n: number }) => (
  <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-title-small tabular-nums ${n === 1 ? 'bg-tertiary-container text-on-tertiary-container' : 'bg-surface-container-highest'}`}>{n === 1 ? <Trophy size={16} aria-label="1" /> : n}</span>
)
