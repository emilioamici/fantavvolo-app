import { motion } from 'framer-motion'
import { CalendarClock, Coins, Crown, Download, EllipsisVertical, MailCheck, MonitorDown, MousePointerClick, Share, ShieldCheck, Smartphone, SquarePlus, Star, Trophy, UserPlus, type LucideIcon } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { t, useLang } from '../i18n'
import { tb } from '../i18n/rich'
import { currentPlatform, install, isInstalled, useCanInstall, type Platform } from '../lib/install'
import { DECELERATE } from '../lib/motion'
import { useUpdateBusy } from '../lib/updateGuard'
import { MascotImg } from './Mascots'
import { Segmented, useModal } from './ui'

const SEEN_KEY = 'fantavvolo:walkthrough'
const OPEN_EVENT = 'fantavvolo:walkthrough'
const seen = (): boolean => { try { return localStorage.getItem(SEEN_KEY) !== null } catch { return false } }

/** Riapre la guida (dalla pagina di accesso e dalle Impostazioni). */
export const openWalkthrough = (): void => { window.dispatchEvent(new Event(OPEN_EVENT)) }

interface Step { id: string; art: ReactNode; title: string; body: ReactNode }

/**
 * Guida iniziale: a cosa serve l'app, come si gioca e come metterla sulla schermata Home. Compare da sola alla prima apertura
 * nel browser, prima dell'accesso (`first`). Non compare nell'app installata: su iPhone la sua memoria è separata da quella di
 * Safari, quindi si rivedrebbe la stessa guida appena aggiunta l'icona.
 */
export function Walkthrough({ first }: { first: boolean }) {
  useLang()
  const [open, setOpen] = useState(() => first && !seen() && !isInstalled())
  const [at, setAt] = useState(0)
  useEffect(() => {
    const onOpen = () => { setAt(0); setOpen(true) }
    window.addEventListener(OPEN_EVENT, onOpen)
    return () => window.removeEventListener(OPEN_EVENT, onOpen)
  }, [])
  useUpdateBusy(open)
  const close = () => { try { localStorage.setItem(SEEN_KEY, '1') } catch { /* noop */ } setOpen(false) }
  const panel = useModal(open, close)
  if (!open) return null

  const steps: Step[] = [
    {
      id: 'welcome', title: t('Benvenuto in Fantavvolo'),
      art: <><MascotImg kind="boy" className="h-full w-auto" /><MascotImg kind="girl" className="h-full w-auto" /></>,
      body: <p className="text-center text-body-large text-on-surface-variant">{t('È il fantacalcio della tua squadra di pallavolo: schieri i giocatori veri della squadra e fai punti con quello che combinano in partita.')}</p>,
    },
    {
      id: 'lineup', title: t('Schiera la formazione'), art: <MascotImg kind="coach" className="h-full w-auto" />,
      body: <Points items={[
        [Coins, t('Prima di ogni partita scegli i titolari e una riserva, senza superare i crediti.')],
        [Crown, t('Scegli il capitano: i suoi punti valgono di più.')],
        [CalendarClock, t('Schiera in tempo: le formazioni si chiudono al più tardi all’inizio della partita.')],
      ]} />,
    },
    {
      id: 'score', title: t('Fai punti e scala la classifica'), art: <MascotImg kind="trophyF" className="h-full w-auto" />,
      body: <Points items={[
        [Star, t('Chi gioca prende i punti base, più i bonus e meno i malus.')],
        [ShieldCheck, t('I punteggi li inserisce e li pubblica chi organizza la lega.')],
        [Trophy, t('La classifica somma i punti di tutte le giornate.')],
      ]} />,
    },
    {
      id: 'league', title: t('Gioca con la squadra'), art: <MascotImg kind="bust" className="h-full w-auto" />,
      body: <Points items={[
        [MailCheck, t('Ti hanno invitato? Accedi con l’account Google che ha ricevuto l’invito e trovi già la lega.')],
        [UserPlus, t('Organizzi tu? Crea la lega, aggiungi giocatori e partite, poi invita gli altri con la loro email Google.')],
      ]} />,
    },
    ...(isInstalled() ? [] : [{
      id: 'install', title: t('Mettila sulla schermata Home'),
      art: <img src={`${import.meta.env.BASE_URL}icons/icon-192.png`} alt="" draggable={false} className="h-full w-auto rounded-xl shadow-2" />,
      body: <InstallHelp />,
    }]),
  ]
  const step = steps[Math.min(at, steps.length - 1)]
  const last = at >= steps.length - 1
  const go = (n: number) => setAt(Math.max(0, Math.min(steps.length - 1, n)))

  return (
    <div ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-label={t('Guida iniziale')} className="fixed inset-0 z-[70] flex flex-col bg-surface pt-safe pb-safe outline-hidden">
      <div className="mx-auto flex min-h-0 w-full max-w-md flex-1 flex-col">
        <div className="flex h-14 shrink-0 items-center justify-end px-2">
          {!last && <button type="button" className="btn btn-text" onClick={close}>{t('Salta')}</button>}
        </div>
        <motion.div
          key={step.id} className="min-h-0 flex-1 overflow-y-auto px-6"
          initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.3, ease: DECELERATE }}
          onPanEnd={(_, i) => { if (Math.abs(i.offset.x) > 60 && Math.abs(i.offset.x) > 2 * Math.abs(i.offset.y)) go(at + (i.offset.x < 0 ? 1 : -1)) }}
        >
          <div className="flex min-h-full flex-col justify-center py-4">
            {/* sugli schermi bassi il disegno lascia posto al testo */}
            <div className={`mb-6 flex items-end justify-center gap-1 ${step.id === 'install' ? 'h-24' : 'h-40'} [@media(max-height:700px)]:mb-3 [@media(max-height:700px)]:h-20`}>{step.art}</div>
            <div aria-live="polite">
              <h1 className="mb-4 text-center text-headline-medium font-semibold">{step.title}</h1>
              {step.body}
            </div>
          </div>
        </motion.div>
        <div className="shrink-0 px-6 pb-6 pt-3">
          <p className="sr-only">{t('Passo {n} di {tot}', { n: at + 1, tot: steps.length })}</p>
          <div aria-hidden className="mb-4 flex justify-center gap-2">
            {steps.map((s, i) => <span key={s.id} className={`h-2 rounded-full transition-all ${i === at ? 'w-6 bg-primary' : 'w-2 bg-outline-variant'}`} />)}
          </div>
          <div className="flex gap-2">
            {at > 0 && <button type="button" className="btn btn-large btn-tonal flex-1" onClick={() => go(at - 1)}>{t('Indietro')}</button>}
            <button type="button" className="btn btn-large btn-filled flex-1" onClick={() => (last ? close() : go(at + 1))}>{!last ? t('Avanti') : first ? t('Inizia') : t('Ho capito')}</button>
          </div>
        </div>
      </div>
    </div>
  )
}

function Points({ items, ordered = false }: { items: Array<[LucideIcon, ReactNode]>; ordered?: boolean }) {
  const List = ordered ? 'ol' : 'ul'
  return (
    <List className="space-y-4">
      {items.map(([Icon, text], i) => (
        <li key={i} className="flex items-center gap-4"><span className="icon-tile"><Icon size={20} aria-hidden /></span><span className="min-w-0 flex-1 text-body-large">{text}</span></li>
      ))}
    </List>
  )
}

/** Come aggiungere l'app alla schermata Home: si parte dal dispositivo in uso, ma si possono leggere anche gli altri. */
function InstallHelp() {
  const [platform, setPlatform] = useState<Platform>(currentPlatform)
  const [done, setDone] = useState(false)
  const canInstall = useCanInstall()
  const guide: Record<Platform, { items: Array<[LucideIcon, ReactNode]>; note: string }> = {
    iphone: {
      items: [
        [Share, tb('In Safari tocca <b>Condividi</b>. Se non lo vedi, è nel menu accanto all’indirizzo.')],
        [SquarePlus, tb('Scorri e tocca <b>Aggiungi alla schermata Home</b>.')],
        [Smartphone, tb('Lascia attivo <b>Apri come app web</b> e tocca <b>Aggiungi</b>.')],
      ],
      note: t('Poi apri Fantavvolo dalla nuova icona e accedi da lì. Su iPhone le notifiche arrivano solo così.'),
    },
    android: {
      items: [
        [EllipsisVertical, tb('In Chrome apri il menu con i <b>tre puntini</b> in alto a destra.')],
        [SquarePlus, tb('Tocca <b>Installa</b> o <b>Aggiungi a schermata Home</b>: il nome cambia con la versione.')],
        [Smartphone, tb('Conferma con <b>Installa</b>.')],
      ],
      note: t('Poi apri Fantavvolo dalla nuova icona, come le altre app.'),
    },
    computer: {
      items: [
        [MonitorDown, tb('In Chrome o Edge clicca l’icona di <b>installazione</b> nella barra dell’indirizzo.')],
        [MousePointerClick, tb('In Safari su Mac scegli <b>File</b>, poi <b>Aggiungi al Dock</b>.')],
      ],
      note: t('Fantavvolo si apre in una finestra tutta sua.'),
    },
  }
  const { items, note } = guide[platform]
  return (
    <div className="space-y-5">
      <Segmented value={platform} onChange={setPlatform} options={[{ id: 'iphone', label: 'iPhone' }, { id: 'android', label: 'Android' }, { id: 'computer', label: t('Computer') }]} />
      {done ? <p className="notice-success">{t('Fatto! Trovi Fantavvolo tra le tue app.')}</p> : canInstall && platform === currentPlatform() && (
        <button type="button" className="btn btn-tonal w-full" onClick={() => void install().then(setDone, () => undefined)}><Download size={18} aria-hidden />{t('Installa l’app')}</button>
      )}
      <Points ordered items={items} />
      <p className="text-body-medium text-on-surface-variant">{note}</p>
    </div>
  )
}
