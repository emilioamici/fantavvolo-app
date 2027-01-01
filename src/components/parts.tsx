import { Camera, Crown, MapPin, Trash2, Trophy } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import type { Match, Player } from '../types'
import { compressSquadLogo, initialOf, isLightColor } from '../lib/avatar'
import { fmt, hasResult, isLive, isLocked, matchTitle, resultText, roleName, signed, type Part, type PlayerPoints } from '../lib/game'
import { whenText } from '../lib/notifications'
import { countdown } from '../lib/time'
import { useApp } from '../store/AppContext'
import { t } from '../i18n'
import { MascotImg, type Mascot } from './Mascots'

/** Scelta del logo della fantasquadra: mostra il logo caricato o l'iniziale della squadra sul colore scelto. */
export function SquadLogoPicker({ logo, squad, color, onChange }: { logo?: string; squad?: string; color: string; onChange: (logo?: string) => void }) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [err, setErr] = useState('')
  const pick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setErr('')
    try { onChange(await compressSquadLogo(file)) } catch { setErr(t('Scegli un’immagine valida.')) }
  }
  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => inputRef.current?.click()} aria-label={logo ? t('Cambia logo della fantasquadra') : t('Carica logo della fantasquadra')} className="shrink-0 rounded-full">
          {logo ? (
            <img src={logo} alt="" className="h-14 w-14 rounded-full bg-surface-container-highest object-cover ring-2 ring-outline-variant" />
          ) : (
            <span className={`inline-flex h-14 w-14 items-center justify-center rounded-full text-title-large font-bold ${isLightColor(color) ? 'text-on-custom-light' : 'text-on-custom'}`} style={{ background: color }}>
              {initialOf(squad)}
            </span>
          )}
        </button>
        <div className="min-w-0 flex-1">
          <p className="text-label-large text-on-surface-variant">{t('Logo della fantasquadra')}</p>
          <div className="mt-1 flex flex-wrap gap-2">
            <button type="button" className="btn btn-tonal !h-8 !px-3 !text-label-medium" onClick={() => inputRef.current?.click()}><Camera size={16} aria-hidden />{logo ? t('Cambia logo') : t('Carica logo')}</button>
            {logo && <button type="button" className="btn btn-text btn-danger !h-8 !px-2 !text-label-medium" onClick={() => onChange(undefined)}><Trash2 size={16} aria-hidden />{t('Rimuovi')}</button>}
          </div>
        </div>
        <input ref={inputRef} type="file" accept="image/*" className="sr-only" onChange={(e) => void pick(e)} />
      </div>
      {err && <p className="text-body-small text-error">{err}</p>}
    </div>
  )
}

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

const partText = (x: Part): string => `${x.rule.icon} ${x.rule.name}${x.times > 1 ? ` ×${x.times}` : ''} ${signed(x.points)}`
/** Un inizio e poi bonus e malus: «non ha giocato · 👕 Dimentica la divisa −3» */
export const withParts = (first: string | null, parts: Part[]): string => [...(first ? [first] : []), ...parts.map(partText)].join(' · ')
/** «🎯 Ace ×2 +6 · 🥅 Battuta sbagliata −1»; le partite chiuse con le regole di prima cominciano dal voto o dai punti base. */
export const breakdown = (p: PlayerPoints): string =>
  withParts(p.base !== undefined ? t('Base {n}', { n: fmt(p.base) }) : p.vote !== undefined ? t('Voto {n}', { n: fmt(p.vote) }) : p.parts.length ? null : t('nessun bonus o malus'), p.parts)

/** Lo stato di una partita in parole. */
export function matchState(m: Match, now = Date.now()): string {
  if (m.publishedAt) return t('Partita chiusa')
  if (!isLocked(m, now)) return t('Formazioni aperte: chiudono tra {time}', { time: countdown(m.lockAt - now) })
  if (isLive(m, now)) return t('Partita in corso')
  return now < m.at ? t('Formazioni chiuse') : t('Punteggi in arrivo')
}

/** Mascotte scelta in base al risultato: vittoria netta (3–0), vittoria, sconfitta (casa o trasferta) o attesa punteggi (finché non è chiusa il risultato è parziale). */
export function matchMascot(m: Match): Mascot {
  if (m.publishedAt && hasResult(m)) {
    if (m.us! > m.them!) return m.us! - m.them! >= 3 ? 'trophyF' : 'win'
    if (m.us! < m.them!) return m.home ? 'sad' : 'sadF'
  }
  return 'whistle'
}

export function MatchCard({ match, onClick, now }: { match: Match; onClick: () => void; now: number }) {
  const { db } = useApp()
  const showMascot = hasResult(match) || (isLocked(match, now) && !match.publishedAt)
  return (
    <button type="button" onClick={onClick} className="card flex w-full items-center gap-3 p-4 text-left">
      <span className="min-w-0 flex-1">
        <span className="block text-title-medium">{matchTitle(db, match)}</span>
        <span className="block text-body-medium text-on-surface-variant">{whenText(match.at)}</span>
        {match.place && <span className="mt-0.5 flex items-center gap-1 text-body-small text-on-surface-variant"><MapPin size={14} aria-hidden />{match.place}</span>}
        <span className={`mt-1 block text-body-small ${isLocked(match, now) ? 'text-on-surface-variant' : 'text-primary'}`}>{matchState(match, now)}</span>
      </span>
      {showMascot && <MascotImg kind={matchMascot(match)} className="h-14 w-auto shrink-0" />}
      {hasResult(match) && <span className={`shrink-0 rounded-md px-3 py-2 text-title-large font-semibold tabular-nums ${match.us! > match.them! ? 'bg-success-container text-on-success-container' : 'bg-surface-container-highest'}`}>{resultText(match)}</span>}
    </button>
  )
}

/** Posto in classifica: oro per il primo, neutro per gli altri. */
export const Rank = ({ n }: { n: number }) => (
  <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-title-small tabular-nums ${n === 1 ? 'bg-tertiary-container text-on-tertiary-container' : 'bg-surface-container-highest'}`}>{n === 1 ? <Trophy size={16} aria-label="1" /> : n}</span>
)
