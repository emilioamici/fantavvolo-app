/**
 * Link d'invito: `…/fantavvolo-app/#join=<id del file>`. Chi lo apre e accede con Google trova l'invito già pronto:
 * con il permesso ristretto `drive.file` gli basta un tocco sul Picker (che mostra solo quel file) per dare all'app l'accesso.
 */
import { t } from '../i18n'

const KEY = 'fantavvolo:joinId'
const ID = /^[\w-]{10,100}$/

export const inviteLink = (fileId: string): string => `${window.location.origin}${import.meta.env.BASE_URL}#join=${fileId}`

/** Il messaggio d'invito da mandare in chat: link e istruzioni (gli asterischi sono il grassetto di WhatsApp). */
export const inviteMessage = (league: string, fileId: string): string => [
  t('🏐 Gioca con noi al Fantavvolo nella lega *{name}*!', { name: league.replace(/\*/g, '') }),
  [
    t('Come si entra:'),
    t('1. Apri {link}', { link: inviteLink(fileId) }),
    t('2. Accedi con Google, con l’account della mail che ho invitato'),
    t('3. Scegli giocatori, capitano e riserva prima della partita'),
  ].join('\n'),
  t('Per averlo come un’app, aggiungilo alla schermata Home: la guida iniziale ti mostra come.'),
].join('\n\n')

/** Apre WhatsApp con il messaggio già scritto: la chat o il gruppo si sceglie lì. */
export const whatsappLink = (text: string): string => `https://wa.me/?text=${encodeURIComponent(text)}`

/** All'apertura: se l'indirizzo contiene un invito lo si ricorda (sopravvive al giro su Google) e lo si toglie dalla barra. */
export function consumeInviteFromUrl(): boolean {
  try {
    const m = /^#join=([\w-]+)$/.exec(window.location.hash)
    if (!m) return false
    if (ID.test(m[1])) localStorage.setItem(KEY, m[1])
    history.replaceState(null, '', window.location.pathname + window.location.search)
    return true
  } catch { return false }
}

export function pendingInvite(): string | null {
  try { const v = localStorage.getItem(KEY); return v && ID.test(v) ? v : null } catch { return null }
}
export function clearInvite(): void { try { localStorage.removeItem(KEY) } catch { /* noop */ } }
