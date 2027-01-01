import { ArrowLeft, BellRing, ClipboardList, Cloud, LifeBuoy, LogIn, Shirt, Star, Trophy, Volleyball } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { t, useLang } from '../i18n'
import { tb } from '../i18n/rich'
import { FORMATION, ROLES, fmt, lineupSize, roleName, signed } from '../lib/game'
import { DEFAULT_LEAD } from '../lib/notifications'
import { useUpdateBusy } from '../lib/updateGuard'
import { useApp } from '../store/AppContext'
import { MascotImg } from './Mascots'
import { autoLabel } from './RosterView'
import { Accordion, useModal } from './ui'

const OPEN_EVENT = 'fantavvolo:handbook'

/** Apre l'handbook (dal «?» in alto). */
export const openHandbook = (): void => { window.dispatchEvent(new Event(OPEN_EVENT)) }

/**
 * Handbook: come funziona l'app, a tutta pagina sopra la scheda in uso, che resta com'era (una formazione a metà non si perde).
 * Crediti, titolari, capitano, bonus e malus sono quelli della lega aperta.
 */
export function Handbook() {
  useLang()
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const onOpen = () => setOpen(true)
    window.addEventListener(OPEN_EVENT, onOpen)
    return () => window.removeEventListener(OPEN_EVENT, onOpen)
  }, [])
  useUpdateBusy(open)
  const close = () => setOpen(false)
  const panel = useModal(open, close)
  if (!open) return null
  return (
    <div ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-label={t('Handbook')} className="fixed inset-0 z-[70] flex flex-col bg-surface pt-safe outline-hidden">
      <header className="flex h-16 shrink-0 items-center gap-2 px-2">
        <button type="button" className="icon-btn" onClick={close} aria-label={t('Indietro')}><ArrowLeft size={24} /></button>
        <h1 className="text-title-large">{t('Handbook')}</h1>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-safe">
        <div className="mx-auto max-w-3xl pb-8"><Content /></div>
      </div>
    </div>
  )
}

function Content() {
  const { db } = useApp()
  // più sezioni aperte insieme: chiudere quella sopra sposterebbe quella appena toccata
  const [open, setOpen] = useState<Record<string, boolean>>({ day: true })
  const { budget, byRole, captain } = db.settings
  const size = byRole ? lineupSize(db) : db.settings.size
  const roles = ROLES.map((r) => `${FORMATION[r]} ${roleName(r).toLowerCase()}`).join(', ')
  const rules = [...db.rules].sort((a, b) => b.points - a.points)

  const sections: Array<{ id: string; icon: ReactNode; title: string; body: ReactNode }> = [
    {
      id: 'day', icon: <Volleyball size={20} />, title: t('Come funziona una giornata'),
      body: <List ordered items={[
        t('Un admin mette in calendario la partita.'),
        t('Ogni partecipante schiera titolari, capitano e una riserva, entro i crediti.'),
        t('All’inizio della partita, o all’orario scelto dall’admin, le formazioni si chiudono e diventano visibili a tutti.'),
        t('Admin e gestori segnano bonus e malus prima, durante o dopo la partita. I punti sono provvisori.'),
        t('Dopo la partita controllano chi ha giocato, poi un admin la chiude e i punti entrano in classifica.'),
      ]} />,
    },
    {
      id: 'join', icon: <LogIn size={20} />, title: t('Entrare in una lega'),
      body: <>
        <List ordered items={[
          tb('Tocca <b>Accedi con Google</b> e usa l’account che ha ricevuto l’invito.'),
          tb('Sotto <b>Entra in una lega</b> tocca la tua.'),
          tb('In <b>Impostazioni → Lega e partecipanti</b> tocca la matita accanto al tuo nome per scegliere nome, colore e logo della fantasquadra.'),
        ]} />
        <p>{tb('Per avere l’app sulla schermata Home segui <b>Impostazioni → Info sull’app → Guida iniziale</b>.')}</p>
      </>,
    },
    {
      id: 'lineup', icon: <Shirt size={20} />, title: t('Schierare la formazione'),
      body: <>
        <p>{t('Nella tua lega hai {b} crediti per {n} titolari e una riserva.', { b: fmt(budget), n: size })} {byRole ? t('Si gioca per ruoli: {roles}.', { roles }) : t('I ruoli sono liberi.')}</p>
        <List ordered items={[
          tb('In <b>Formazione</b> tocca i giocatori che vuoi in campo. Il numero a destra è il costo in crediti.'),
          tb('Tocca la <b>corona</b> accanto a un titolare per farlo capitano: i suoi punti valgono ×{n}.', { n: fmt(captain) }),
          t('Scegli una riserva. È facoltativa e costa crediti come gli altri.'),
          tb('Tocca <b>Schiera</b>. Puoi cambiare idea fino alla chiusura.'),
        ]} />
        <List items={[
          tb('<b>Non schieri:</b> vale la tua ultima formazione. Se non ne hai mai schierata una, non prendi punti.'),
          tb('<b>Un titolare non gioca:</b> se la riserva ha giocato, entra al posto del primo titolare assente. Gli altri assenti fanno 0.'),
          tb('<b>Il capitano non gioca:</b> la riserva può sostituirlo, ma senza il bonus del capitano.'),
        ]} />
      </>,
    },
    {
      id: 'points', icon: <Star size={20} />, title: t('Come si calcolano i punti'),
      body: <>
        <p>{t('Contano solo bonus e malus: non ci sono voti. Chi scende in campo somma quelli che prende, e senza nessuno fa 0. Chi non gioca non prende nulla. La fantasquadra somma i punti dei titolari, con quelli del capitano moltiplicati anche se negativi.')}</p>
        <p>{t('Esempio: +10 di bonus e −1 di malus fanno 9 punti. Se è il tuo capitano, te ne porta {n}.', { n: fmt(9 * captain) })}</p>
        <h3 className="text-title-small">{t('Bonus e malus della tua lega')}</h3>
        <ul className="divide-y divide-outline-variant">
          {rules.map((r) => (
            <li key={r.id} className="flex items-center gap-3 py-2">
              <span aria-hidden className="w-6 text-center">{r.icon}</span>
              <span className="min-w-0 flex-1">{r.name}{r.auto && <span className="block text-body-small text-on-surface-variant">{autoLabel(r.auto)}</span>}</span>
              <span className={`text-title-small tabular-nums ${r.points < 0 ? 'text-error' : 'text-success'}`}>{signed(r.points)}</span>
            </li>
          ))}
        </ul>
      </>,
    },
    {
      id: 'ranking', icon: <Trophy size={20} />, title: t('Seguire partita e classifica'),
      body: <List items={[
        t('Prima della chiusura vedi solo chi ha schierato. Dopo, toccando la partita, vedi le formazioni di tutti e i punti provvisori.'),
        t('La classifica somma i punti di tutte le partite chiuse. A pari punti sta davanti chi ha vinto più giornate.'),
        tb('In <b>Classifica → Giocatori</b> trovi le medie, utili per scegliere chi schierare.'),
      ]} />,
    },
    {
      id: 'admin', icon: <ClipboardList size={20} />, title: t('Per admin e gestori'),
      body: <>
        <List items={[
          tb('<b>Admin:</b> fa tutto. Gestisce rosa, regole, partite e ruoli, e chiude le partite.'),
          tb('<b>Gestore lega:</b> segna risultato, chi è in campo, bonus e malus.'),
          t('Gli inviti li manda solo chi ha creato la lega.'),
        ]} />
        <h3 className="text-title-small">{t('Preparare la lega')}</h3>
        <List ordered items={[
          tb('In <b>Rosa</b> aggiungi i giocatori con ruolo e costo, poi controlla bonus e malus.'),
          tb('Scegli crediti, titolari e capitano in <b>Impostazioni → Regole del gioco</b>.'),
          tb('In <b>Partite</b> aggiungi la prima partita.'),
          tb('In <b>Impostazioni → Lega e partecipanti</b> invita le email Google di chi gioca, poi manda link e istruzioni con <b>Invita tramite WhatsApp</b>. Entra solo chi hai invitato.'),
          tb('Con <b>Dai un ruolo</b> scegli chi ti aiuta.'),
        ]} />
        <h3 className="text-title-small">{t('Segnare e chiudere una partita')}</h3>
        <List items={[
          tb('<b>Prima della partita:</b> apri la partita e tocca <b>Bonus e malus</b>, per esempio per chi dimentica la divisa. Contano solo se poi gioca.'),
          tb('<b>Partita live:</b> durante il gioco tocca un giocatore, poi il bonus o malus. Potete segnare in più persone insieme.'),
          tb('<b>Punteggi:</b> dopo la partita spunta chi ha giocato, anche senza bonus né malus, altrimenti al suo posto può entrare la riserva. Qui completi anche set vinti, bonus e malus.'),
          tb('<b>Chiudi la partita:</b> solo per gli admin. Servono il risultato e chi è sceso in campo.'),
          tb('<b>Riapri e correggi:</b> la partita esce dalla classifica finché un admin non la chiude di nuovo, con le regole di quel momento. Anche quelle chiuse quando c’erano i voti passano a soli bonus e malus.'),
        ]} />
      </>,
    },
    {
      id: 'notif', icon: <BellRing size={20} />, title: t('Notifiche'),
      body: <>
        <p>{tb('Si attivano su ogni dispositivo in <b>Impostazioni → Notifiche</b>: nuove partite e cambi d’orario, punteggi, nuovi partecipanti.')}</p>
        <p>{t('Se non hai ancora schierato, il promemoria arriva {n} ore prima della chiusura. Puoi cambiarlo.', { n: DEFAULT_LEAD })}</p>
      </>,
    },
    {
      id: 'data', icon: <Cloud size={20} />, title: t('Dove stanno i dati'),
      body: <>
        <p>{t('In un file nel Google Drive di chi ha creato la lega, più una copia sul dispositivo di ogni partecipante. Senza rete puoi continuare: le modifiche partono quando torna la connessione.')}</p>
        <p>{t('È un gioco tra amici: l’app nasconde le formazioni altrui fino alla chiusura, ma non è a prova di imbroglio.')}</p>
      </>,
    },
    {
      id: 'help', icon: <LifeBuoy size={20} />, title: t('Se qualcosa non va'),
      body: <List items={[
        tb('<b>Non trovi la lega:</b> controlla di usare l’account Google invitato, poi tocca «Cerca di nuovo».'),
        tb('<b>Sessione Google scaduta:</b> accedi di nuovo con lo stesso account, i dati sono al sicuro.'),
        tb('<b>Non vedi le ultime modifiche:</b> tocca la nuvola in alto.'),
        tb('<b>Su iPhone non arrivano notifiche:</b> servono iOS 16.4 o successivo e l’app aperta dall’icona sulla schermata Home.'),
      ]} />,
    },
  ]

  return (
    <>
      <div className="mb-4 flex items-center gap-4">
        <MascotImg kind="coach" className="h-24 w-auto shrink-0" />
        <p className="text-body-large text-on-surface-variant">{t('Schieri i giocatori veri della tua squadra di pallavolo e fai punti con quello che combinano in partita. Qui trovi come funziona tutto.')}</p>
      </div>
      <div className="space-y-2">
        {sections.map((s) => (
          <Accordion key={s.id} title={s.title} icon={s.icon} open={!!open[s.id]} onToggle={() => setOpen((o) => ({ ...o, [s.id]: !o[s.id] }))}>
            <div className="space-y-4 text-body-large">{s.body}</div>
          </Accordion>
        ))}
      </div>
    </>
  )
}

function List({ items, ordered = false }: { items: ReactNode[]; ordered?: boolean }) {
  const Tag = ordered ? 'ol' : 'ul'
  return <Tag className={`space-y-2 pl-6 marker:text-primary ${ordered ? 'list-decimal' : 'list-disc'}`}>{items.map((x, i) => <li key={i}>{x}</li>)}</Tag>
}
