import { ChevronRight, Folder, Plus, RefreshCw, UserRound, Users } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import * as drive from '../services/googleDriveService'
import { timeAgo } from '../lib/time'
import { hasSession } from '../services/broker'
import { clearInvite, pendingInvite } from '../services/invite'
import { bridgeAvailable, myLeagues } from '../services/bridge'
import { t, useLang } from '../i18n'
import { infoUrl, privacyUrl, termsUrl } from '../lib/about'
import { tb } from '../i18n/rich'
import { useApp } from '../store/AppContext'
import { MEMBER_COLORS } from '../lib/demo'
import { MascotImg } from './Mascots'
import { openWalkthrough } from './Walkthrough'
import { SquadLogoPicker } from './parts'
import { Spinner, TextField } from './ui'

type Phase = 'login' | 'choose' | 'invite'
/** Una lega trovata; `bridged`: si apre dal ponte del Worker, senza accesso diretto al file. */
interface Found { id: string; name: string; detail: string; bridged: boolean }
const msg = (e: unknown) => (e instanceof Error ? e.message : String(e))

/**
 * Pagina iniziale: «Accedi con Google». Dopo l'accesso si sceglie: entrare in una delle leghe
 * trovate in automatico (le proprie e quelle a cui si è invitati) o crearne una nuova. Il link d'invito porta dritto alla sua lega.
 */
export function Gate({ reconnect = false }: { reconnect?: boolean }) {
  useLang()
  const app = useApp()
  const { config, user, db } = app
  const [phase, setPhase] = useState<Phase>('login')
  const [leagues, setLeagues] = useState<Found[]>([])
  const [creating, setCreating] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [leagueName, setLeagueName] = useState('')
  const [teamName, setTeamName] = useState('')
  const [myName, setMyName] = useState('')
  const [mySquad, setMySquad] = useState('')
  const [myLogo, setMyLogo] = useState<string | undefined>(undefined)
  const pickerOk = drive.pickerAvailable(config)

  const guard = async (fn: () => Promise<void>) => {
    setBusy(true); setErr('')
    try { await fn() } catch (e) { setErr(msg(e)) } finally { setBusy(false) }
  }

  const started = useRef(false)
  const invite = pendingInvite()
  /** Dopo l'accesso: con un invito si prova ad aprire quel file; se l'app non ha ancora il permesso si chiede un tocco sul Picker. */
  const afterConnect = async (found: drive.DriveMeta[]) => {
    const inv = pendingInvite()
    if (inv) {
      try { await app.joinLeague(inv, false); return } catch (e) {
        if (!(e instanceof drive.NotFoundError)) throw e
      }
      // niente accesso diretto: si prova il ponte del Worker, poi il Picker (un tocco)
      if (await tryBridge(inv)) return
      setPhase('invite'); return
    }
    // le mie leghe e quelle a cui sono stato invitato (queste si aprono dal ponte del Worker, senza selettore): sceglie sempre la persona
    const token = drive.currentToken()
    let problem = ''
    // chi ha già una lega sceglie comunque; chi non ne ha vede solo l'errore, invece di un «nessuna lega» che lo spinge a crearne un'altra
    const invited = token ? await myLeagues(token).catch((e) => { if (!found.length) throw e; problem = msg(e); return [] }) : []
    const all = [
      ...found.map((f) => ({ ...f, bridged: false })),
      ...invited.filter((h) => !found.some((f) => f.id === h.id)).map((h) => ({ ...h, bridged: true })),
    ]
    setLeagues(await Promise.all(all.map(async (f): Promise<Found> => {
      const when = t('aggiornato {when}', { when: timeAgo(new Date(f.modifiedTime).getTime()) })
      const info = await drive.leagueInfo(f.id, f.bridged).catch(() => null) // illeggibile ora: resta il nome del file
      return { id: f.id, bridged: f.bridged, name: info?.league || f.name, detail: [info?.team, info && (info.members === 1 ? t('1 partecipante') : t('{n} partecipanti', { n: info.members })), when].filter(Boolean).join(' · ') }
    })))
    setErr(problem); setPhase('choose')
  }
  /** Apre la lega dal ponte del Worker; false se non è disponibile o non si ha accesso. */
  const tryBridge = async (id: string): Promise<boolean> => {
    if (!(await bridgeAvailable())) return false
    try { await app.joinLeague(id, false, true); return true } catch (e) {
      if (e instanceof drive.NotFoundError) return false
      throw e
    }
  }
  const afterLogin = async () => { await afterConnect(await app.connect()) }
  // ritorno dal login di Google (pagina intera): la sessione c'è già, si prosegue da soli
  useEffect(() => {
    if (!reconnect && !started.current && (drive.hasValidToken() || hasSession())) { started.current = true; void guard(afterLogin) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const login = () => guard(async () => {
    if (reconnect) { await app.reconnect(); return }
    await afterConnect(await app.connect())
  })

  const search = () => guard(async () => { await afterConnect(await drive.findDbFiles()) })

  return (
    <div className="flex min-h-full flex-col justify-center px-1 py-10">
      <div className="mb-8 text-center">
        <div className="mb-3 flex items-end justify-center gap-1"><MascotImg kind="boy" className="h-40 w-auto" /><MascotImg kind="girl" className="h-40 w-auto" /></div>
        <h1 className="text-display-small">Fanta<span className="text-primary">vvolo</span></h1>
        <p className="mt-2 text-body-medium text-on-surface-variant">{t('Il fantacalcio della tua squadra di pallavolo, nel tuo Google Drive.')}</p>
      </div>

      <div className="card space-y-4 p-6">
        {err && <p className="notice-error">{err}</p>}

        {phase === 'login' && reconnect && (
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1 space-y-1">
              <h2 className="text-title-large">{t('Sessione Google scaduta')}</h2>
              <p className="text-body-medium text-on-surface-variant">{user?.email ? tb('Per continuare a sincronizzare accedi di nuovo come <b>{email}</b>. I dati della lega sono al sicuro su Drive.', { email: user.email }) : t('Per continuare a sincronizzare accedi di nuovo. I dati della lega sono al sicuro su Drive.')}</p>
            </div>
            <MascotImg kind="sadF" className="h-20 w-auto shrink-0" />
          </div>
        )}
        {phase === 'login' && !reconnect && invite && (
          <p className="notice text-title-small">{t('Hai un invito per una lega: accedi con Google per entrare.')}</p>
        )}
        {phase === 'login' && !reconnect && (
          <p className="text-body-medium text-on-surface-variant">{tb('Accedi con il <b>tuo account Google</b>. Poi scegli se entrare in una lega che ti aspetta o crearne una nuova.')}</p>
        )}

        {phase === 'login' && (
          <>
            {!config.clientId && (
              <div className="notice">
                <p className="mb-2">{t('Manca il Client ID OAuth di Google Cloud (vedi README).')}</p>
                <TextField label="Client ID" placeholder="xxxx.apps.googleusercontent.com" autoCapitalize="none" autoCorrect="off"
                  onBlur={(e) => app.setConfig({ ...config, clientId: e.target.value })} />
              </div>
            )}
            <button className="btn btn-filled w-full" disabled={busy || !config.clientId} onClick={() => void login()}>
              {busy ? <Spinner size={18} /> : <UserRound size={18} />}{t('Accedi con Google')}
            </button>
            {reconnect ? (
              <>
                <button className="btn btn-text w-full !whitespace-normal" disabled={busy} onClick={() => app.setOfflineSkipped(true)}>{t('Continua senza sincronizzare')}</button>
                <button className="btn btn-text w-full !whitespace-normal" disabled={busy} onClick={() => app.disconnect()}>{t('Scollega questa lega')}</button>
              </>
            ) : (
              <>
                <button className="btn btn-text w-full !whitespace-normal" disabled={busy} onClick={() => app.setDemoSkipped(true)}>{t('Prova senza accedere (demo)')}</button>
                <button className="btn btn-text w-full !whitespace-normal" disabled={busy} onClick={openWalkthrough}>{t('Come si gioca e come installarla')}</button>
              </>
            )}
          </>
        )}

        {phase === 'invite' && invite && (
          <>
            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1 space-y-1">
                <h2 className="text-title-large">{t('Ti hanno invitato in una lega')}</h2>
                <p className="text-body-medium text-on-surface-variant">{t('Per entrare tocca il pulsante e scegli il file della lega: serve a dare a Fantavvolo il permesso di aprirlo. Si fa una volta sola.')}</p>
              </div>
              <MascotImg kind="win" className="h-20 w-auto shrink-0" />
            </div>
            <button className="btn btn-filled w-full" disabled={busy} onClick={() => void guard(() => app.joinLeague(invite, true))}>
              {busy ? <Spinner size={18} /> : <Folder size={18} />}{t('Scegli il file e unisciti')}
            </button>
            <p className="text-body-small text-on-surface-variant">{t('Se compare «Can’t access your Google Account», in Safari consenti i cookie per questo sito oppure accedi con l’accesso persistente e riprova.')}</p>
            <button className="btn btn-text w-full !whitespace-normal" disabled={busy} onClick={() => { clearInvite(); void search() }}>{t('Non è il mio invito: crea o cerca un’altra lega')}</button>
          </>
        )}

        {phase === 'choose' && (
          <>
            <div className="space-y-3">
              <h2 className="text-title-large">{t('Entra in una lega')}</h2>
              {leagues.length > 0 ? (
                <>
                  <p className="text-body-medium text-on-surface-variant">{tb('Le leghe di <b>{email}</b>: tocca quella in cui vuoi giocare.', { email: user?.email ?? t('questo account') })}</p>
                  <ul className="space-y-2">
                    {leagues.map((l) => (
                      <li key={l.id}>
                        <button disabled={busy} onClick={() => void guard(() => app.joinLeague(l.id, false, l.bridged))} className="option">
                          <Users size={20} className="shrink-0 text-primary" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-title-medium">{l.name}</span>
                            <span className="block text-body-small text-on-surface-variant">{l.detail}</span>
                          </span>
                          <ChevronRight size={20} className="shrink-0 text-on-surface-variant" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <div className="flex items-center gap-3">
                  <MascotImg kind="sad" className="h-20 w-auto shrink-0" />
                  <p className="text-body-medium text-on-surface-variant">{tb('Nessuna lega trovata per <b>{email}</b>. Se ti aspetti un invito, chiedi a chi ha creato la lega di invitare questo indirizzo e poi cerca di nuovo.', { email: user?.email ?? t('questo account') })}</p>
                </div>
              )}
              <button className={`btn ${leagues.length ? 'btn-text' : 'btn-tonal'} w-full`} disabled={busy} onClick={() => void search()}>{busy ? <Spinner size={18} /> : <RefreshCw size={18} />}{t('Cerca di nuovo')}</button>
              {pickerOk && !leagues.length && <button className="btn btn-text w-full !whitespace-normal" disabled={busy} onClick={() => void guard(() => app.joinLeague(null, true))}>{t('Scegli il file della lega condiviso con te')}</button>}
            </div>

            <div className="space-y-3 border-t border-outline-variant pt-4">
              <h2 className="text-title-large">{t('Crea una nuova lega')}</h2>
              <p className="text-body-medium text-on-surface-variant">{t('Il database sarà un file nel tuo Drive. Poi inviti gli altri dalle Impostazioni.')}</p>
              {leagues.length > 0 && !creating ? (
                <button className="btn btn-tonal w-full" disabled={busy} onClick={() => setCreating(true)}><Plus size={18} />{t('Crea una nuova lega')}</button>
              ) : (
                <>
                  <TextField label={t('Nome della lega')} value={leagueName} onChange={(e) => setLeagueName(e.target.value)} />
                  <TextField label={t('Squadra di pallavolo')} value={teamName} onChange={(e) => setTeamName(e.target.value)} />
                  <TextField label={t('Il tuo nome ({name})', { name: user?.name.split(' ')[0] || t('Io') })} value={myName} onChange={(e) => setMyName(e.target.value)} />
                  <TextField label={t('Nome della fantasquadra (facoltativo)')} value={mySquad} onChange={(e) => setMySquad(e.target.value)} />
                  <SquadLogoPicker logo={myLogo} squad={mySquad.trim() || myName.trim() || user?.name.split(' ')[0] || t('Io')} color={MEMBER_COLORS[0]} onChange={setMyLogo} />
                  <button className="btn btn-filled w-full" disabled={busy || !leagueName.trim() || !teamName.trim()} onClick={() => void guard(() => app.createLeague(leagueName.trim(), teamName.trim(), false, myName, { squad: mySquad, logo: myLogo }))}>
                    {busy ? <Spinner size={18} /> : <Plus size={18} />}{t('Crea lega')}
                  </button>
                  {db.players.length > 0 && (
                    <button className="btn btn-tonal w-full" disabled={busy || !leagueName.trim() || !teamName.trim()} onClick={() => void guard(() => app.createLeague(leagueName.trim(), teamName.trim(), true, myName, { squad: mySquad, logo: myLogo }))}>{t('Crea con rosa e partite della demo')}</button>
                  )}
                </>
              )}
            </div>
          </>
        )}
      </div>
      <p className="mt-6 text-center text-body-small text-on-surface-variant">{t('I dati restano nel tuo Google Drive e su questo dispositivo. Il server della lega (il tuo Cloudflare Worker) li fa solo transitare per gli invitati e non li conserva.')}{' '}
        <a className="font-medium text-primary underline" href={privacyUrl()} target="_blank" rel="noreferrer">{t('Privacy e cookie')}</a>
        {' · '}<a className="font-medium text-primary underline" href={termsUrl()} target="_blank" rel="noreferrer">{t('Termini')}</a>
        {' · '}<a className="font-medium text-primary underline" href={infoUrl()} target="_blank" rel="noreferrer">{t('Cos’è Fantavvolo')}</a></p>
    </div>
  )
}
