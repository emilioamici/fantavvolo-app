import { pushUrl } from './push'
import { sessionId } from './broker'
import { t } from '../i18n'

/**
 * Ponte del Worker verso il database su Drive (vedi worker/src/bridge.ts): chi è invitato in una lega ma non ha accesso
 * diretto al file (permesso `drive.file`) legge e scrive passando dal Worker, senza Selettore di Google.
 * Funziona solo se chi ha creato la lega l'ha registrata aprendo l'app con l'accesso persistente.
 */

interface Health { bridge?: boolean; mail?: boolean }
let health: Promise<Health> | null = null
function serverHealth(): Promise<Health> {
  const base = pushUrl()
  if (!base) return Promise.resolve({})
  health ??= fetch(base + '/health').then((r) => (r.ok ? r.json() : null)).then((j) => (j ?? {}) as Health).catch(() => { health = null; return {} }) // senza rete si richiede alla prossima
  return health
}
/** Il Worker ha il ponte attivo? */
export const bridgeAvailable = (): Promise<boolean> => serverHealth().then((h) => !!h.bridge)
/** Il Worker spedisce le email d'invito con la grafica dell'app? */
export const mailAvailable = (): Promise<boolean> => serverHealth().then((h) => !!h.mail)

export interface BridgeResult { status: number; json: any }

/** Chiamata al ponte. Non lancia per gli errori HTTP (li interpreta il chiamante); lancia solo se il server è irraggiungibile. */
export async function bridgePost(path: string, token: string, body: unknown): Promise<BridgeResult> {
  const r = await fetch(pushUrl() + path, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  return { status: r.status, json: await r.json().catch(() => ({})) }
}

let registering: Promise<unknown> = Promise.resolve()
/**
 * Chi ha accesso diretto al file lo affida al ponte (con la sua sessione persistente) e aggiorna l'elenco degli invitati.
 * true = fatto, false = il server non ha risposto (da riprovare), null = non applicabile (nessun server o nessuna sessione persistente).
 * Una alla volta: KV rifiuta scritture ravvicinate sulla stessa chiave.
 */
export function registerLeague(fileId: string, token: string): Promise<boolean | null> {
  const next = registering.then(async () => {
    const session = sessionId()
    if (!pushUrl() || !session) return null
    try {
      const { status } = await bridgePost('/league/register', token, { fileId, session })
      return status === 503 ? null : status === 200 // 503 = ponte non configurato sul server
    } catch { return false }
  })
  registering = next
  return next
}

export interface BridgeLeague { id: string; name: string; modifiedTime: string }

/** Le leghe a cui questo account è stato invitato e che si possono aprire dal ponte. Lancia se il server non risponde: non vuol dire «nessun invito». */
export async function myLeagues(token: string): Promise<BridgeLeague[]> {
  if (!pushUrl()) return []
  const r = await bridgePost('/league/mine', token, {}).catch(() => null)
  if (!r || r.status >= 500 || r.status === 429) throw new Error(t('Non riesco a controllare i tuoi inviti: il server non risponde. Riprova tra poco.'))
  return r.status === 200 && Array.isArray(r.json.leagues) ? (r.json.leagues as BridgeLeague[]) : []
}

export interface InviteMailInput { league: string; team: string; from: string; app: string; lang: string; logo?: string }
/** Chiede al Worker le email d'invito. Ritorna gli indirizzi a cui NON è partita (tutti, se il server non risponde). */
export async function sendInviteEmails(fileId: string, token: string, to: string[], mail: InviteMailInput): Promise<string[]> {
  const failed: string[] = []
  for (let i = 0; i < to.length; i += 20) { // il server ne accetta 20 per volta
    const part = to.slice(i, i + 20)
    const r = await bridgePost('/invite/email', token, { ...mail, fileId, to: part }).catch(() => null)
    const sent: string[] = r?.status === 200 && Array.isArray(r.json.sent) ? r.json.sent : []
    failed.push(...part.filter((e) => !sent.includes(e.toLowerCase())))
  }
  return failed
}
