import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { AppDatabase, Lineup, Match, Member, Player, Rule, Score, Settings } from '../types'
import { applyTheme, getTheme, setTheme as setStoredTheme, type Theme } from '../lib/theme'
import { MEMBER_COLORS, createDemoDb, createEmptyDb } from '../lib/demo'
import { addEvent, captainFor, isLocked, pairId, removeEvent, uid, type Draft } from '../lib/game'
import { MATCH_GROUPS, MEMBER_GROUPS, SCORE_GROUPS, mergeDb, sameContent, touch } from '../lib/merge'
import * as drive from '../services/googleDriveService'
import { hasSession } from '../services/broker'
import { PushHttpError, currentSubscription, disablePush, enablePush, pushConfigured, pushSupported, refreshPush, scheduleReminders, sendPush, testPushMessage } from '../services/push'
import { enqueue, flushQueue, type QueuedPush, type SendResult } from '../services/pushQueue'
import { DEFAULT_LEAD, buildReminders, diffNotifications, mergeNotifications, pushTargets, type Notif } from '../lib/notifications'
import { lang, t } from '../i18n'
import { logoAsPng } from '../lib/avatar'
import { appUrl, clearInvite, inviteLink } from '../services/invite'
import { mailAvailable, registerLeague, sendInviteEmails } from '../services/bridge'
import type { GoogleConfig, GoogleUser } from '../services/googleDriveService'

type SyncStatus = 'demo' | 'idle' | 'syncing' | 'offline' | 'auth' | 'error'

interface LocalMeta { mode: 'demo' | 'drive'; fileId: string | null; version: string | null; dirty: boolean; lastSyncAt: number | null }

const K = { db: 'fantavvolo:db', meta: 'fantavvolo:meta', cfg: 'fantavvolo:config', me: 'fantavvolo:me', email: 'fantavvolo:email', demo: 'fantavvolo:demo', prefs: 'fantavvolo:prefs', notifs: 'fantavvolo:notifs:', scheduled: 'fantavvolo:scheduled', reminded: 'fantavvolo:reminded' }

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch { return fallback }
}
function save(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* quota / private mode */ }
}

const envCfg: GoogleConfig = {
  clientId: import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '',
  apiKey: import.meta.env.VITE_GOOGLE_API_KEY ?? '',
  appId: import.meta.env.VITE_GOOGLE_APP_ID ?? '',
}

/** I valori impostati nella build (variabili di GitHub) vincono su quelli salvati su questo dispositivo: una chiave vecchia o sbagliata salvata in passato non deve oscurarli. */
export const mergeConfig = (env: GoogleConfig, saved: Partial<GoogleConfig>): GoogleConfig => ({
  clientId: env.clientId || saved.clientId || '',
  apiKey: env.apiKey || saved.apiKey || '',
  appId: env.appId || saved.appId || '',
})

/** Preferenze di questo dispositivo (le notifiche per tipo stanno invece nel profilo del membro, così chi scrive sa a chi inviarle). */
export interface Prefs {
  /** notifiche di sistema attive su questo dispositivo */
  systemNotif: boolean
  /** notifiche push dal server attive su questo dispositivo */
  pushEnabled: boolean
  /** promemoria della formazione (e, per chi organizza, dei punteggi) */
  reminders: boolean
  /** quante ore prima della chiusura */
  leadHours: number
}
const DEFAULT_PREFS: Prefs = { systemNotif: false, pushEnabled: false, reminders: true, leadHours: DEFAULT_LEAD }

/** Notifica di sistema, mostrata solo se l'app non è in primo piano. */
async function systemNotify(n: { id: string; title: string; body: string }): Promise<void> {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted' || document.visibilityState === 'visible') return
  const opts: NotificationOptions = { body: n.body, icon: `${import.meta.env.BASE_URL}icons/icon-192.png`, badge: `${import.meta.env.BASE_URL}icons/icon-192.png`, tag: n.id }
  try {
    const reg = await navigator.serviceWorker?.getRegistration()
    if (reg) await reg.showNotification(n.title, opts)
    else new Notification(n.title, opts)
  } catch { /* notifiche non disponibili */ }
}

const loadNotifs = (key: string): Notif[] => { try { return JSON.parse(localStorage.getItem(key) || '[]') as Notif[] } catch { return [] } }

interface Ctx {
  db: AppDatabase
  mode: 'demo' | 'drive'
  fileId: string | null
  status: SyncStatus
  statusMessage: string
  lastSyncAt: number | null
  dirty: boolean
  user: GoogleUser | null
  config: GoogleConfig
  setConfig: (c: GoogleConfig) => void
  theme: Theme
  setTheme: (t: Theme) => void
  meId: string | null
  me: Member | null
  setMeId: (id: string) => void
  toast: string | null
  notify: (msg: string) => void
  // accesso e notifiche
  persistent: boolean
  prefs: Prefs
  setPrefs: (p: Partial<Prefs>) => void
  notifications: Notif[]
  unread: number
  markRead: (id: string) => void
  markAllRead: () => void
  clearNotifications: () => void
  toastNotif: Notif | null
  dismissToastNotif: () => void
  centerOpen: boolean
  setCenterOpen: (o: boolean) => void
  /** Attiva le notifiche su questo dispositivo (permesso + push dal server). Ritorna un messaggio d'errore se il push non parte. */
  enableNotifications: () => Promise<string | null>
  disableNotifications: () => Promise<void>
  sendTestPush: () => Promise<void>
  // dati
  upsertMember: (m: Partial<Member> & { id?: string }) => string
  deleteMember: (id: string) => void
  savePlayer: (p: Omit<Player, 'id' | 'updatedAt'> & { id?: string }) => void
  /** Chi ha già giocato va fuori rosa (le statistiche restano), gli altri si eliminano. */
  removePlayer: (id: string) => void
  saveRule: (r: Omit<Rule, 'id' | 'updatedAt'> & { id?: string }) => void
  deleteRule: (id: string) => void
  /** Crea (senza `id`) o modifica una partita. */
  saveMatch: (m: Partial<Match> & Pick<Match, 'opponent' | 'home' | 'at' | 'lockAt'>) => void
  deleteMatch: (id: string) => void
  /** Set vinti e persi. */
  setResult: (id: string, us: number, them: number) => void
  /** Chiude la partita: i punti vanno alle squadre, contano per la classifica e parte la notifica. */
  closeMatch: (id: string) => void
  /** Riapre una partita chiusa per correggerla. */
  reopenMatch: (id: string) => void
  saveScore: (matchId: string, playerId: string, patch: Partial<Pick<Score, 'played' | 'base'>>) => void
  /** Segna un bonus o malus a un giocatore. */
  markEvent: (matchId: string, playerId: string, ruleId: string) => void
  /** Toglie un bonus o malus: quel tocco preciso o l'ultimo. */
  unmarkEvent: (matchId: string, playerId: string, ruleId: string, eventId?: string) => void
  /** Schiera la formazione del membro corrente; false se le formazioni sono chiuse. */
  saveLineup: (matchId: string, d: Draft) => boolean
  updateSettings: (s: Partial<Settings> & { leagueName?: string }) => void
  // drive
  syncNow: () => Promise<void>
  /** Durante una partita: ci si aggiorna ogni pochi secondi invece che ogni minuto. Ritorna la funzione che smette. */
  watchLive: () => () => void
  /** Accede con Google e restituisce i database trovati su Drive (nessun collegamento automatico). */
  connect: () => Promise<drive.DriveMeta[]>
  reconnect: () => Promise<void>
  createLeague: (leagueName: string, teamName: string, fromCurrent: boolean, memberName?: string, extra?: { squad?: string; logo?: string }) => Promise<void>
  /** `bridged`: la lega si apre dal ponte del Worker (invitato senza accesso diretto al file) */
  joinLeague: (fileId: string | null, usePicker: boolean, bridged?: boolean) => Promise<void>
  /** Invita un account Google: accesso al database su Drive; aggiunge il membro. true = manca ancora l'email (`emailInvites`), false = l'ha già mandata Google. */
  shareWith: (email: string, name?: string) => Promise<boolean>
  /** Manda le email d'invito con la grafica dell'app; dove non riesce ripiega sull'avviso di Google Drive. */
  emailInvites: (emails: string[]) => Promise<void>
  /** Dopo gli inviti: chi è invitato trova la lega accedendo, senza link. false se il server non ha risposto (da riprovare). */
  openToInvited: () => Promise<boolean>
  disconnect: () => void
  resetDemo: () => void
  /** L'utente ha scelto di provare l'app in demo senza accedere (pagina iniziale superata). */
  demoSkipped: boolean
  setDemoSkipped: (v: boolean) => void
  /** Sessione Google scaduta ma l'utente prosegue offline, senza sync. */
  offlineSkipped: boolean
  setOfflineSkipped: (v: boolean) => void
}

const AppCtx = createContext<Ctx | null>(null)
export function useApp(): Ctx {
  const c = useContext(AppCtx)
  if (!c) throw new Error('useApp fuori da AppProvider')
  return c
}

/** Un partecipante nuovo, con colore e nome della fantasquadra già pronti (poi li cambia). */
const newMember = (m: Partial<Member>, n: number): Member => {
  const name = m.name?.trim() || t('Nuovo')
  return { id: uid('m'), color: MEMBER_COLORS[n % MEMBER_COLORS.length], ...m, name, squad: m.squad?.trim() || t('Squadra di {name}', { name }), updatedAt: Date.now() }
}

/** Quando la lega è stata registrata sul ponte l'ultima volta (senza questa chiave si registra al prossimo sync). */
const bridgeRegKey = (fileId: string) => `fantavvolo:bridgeReg:${fileId}`

export function AppProvider({ children }: { children: ReactNode }) {
  const [db, setDbState] = useState<AppDatabase>(() => load<AppDatabase | null>(K.db, null) ?? createDemoDb())
  const [meta, setMetaState] = useState<LocalMeta>(() => load<LocalMeta>(K.meta, { mode: 'demo', fileId: null, version: null, dirty: false, lastSyncAt: null }))
  const [status, setStatus] = useState<SyncStatus>(meta.mode === 'demo' ? 'demo' : 'idle')
  const [statusMessage, setStatusMessage] = useState('')
  const [user, setUser] = useState<GoogleUser | null>(null)
  const [config, setConfigState] = useState<GoogleConfig>(() => mergeConfig(envCfg, load<Partial<GoogleConfig>>(K.cfg, {})))
  const [theme, setThemeState] = useState<Theme>(getTheme)
  const [meId, setMeIdState] = useState<string | null>(() => load<string | null>(K.me, null))
  const [toast, setToast] = useState<string | null>(null)
  const [demoSkipped, setDemoSkippedState] = useState<boolean>(() => load<boolean>(K.demo, false))
  const [offlineSkipped, setOfflineSkipped] = useState(false)
  const setDemoSkipped = (v: boolean) => { setDemoSkippedState(v); save(K.demo, v) }

  const [prefs, setPrefsState] = useState<Prefs>(() => ({ ...DEFAULT_PREFS, ...load<Partial<Prefs>>(K.prefs, {}) }))
  const [persistent, setPersistent] = useState(hasSession())
  const [notifications, setNotifications] = useState<Notif[]>([])
  const [toastNotif, setToastNotif] = useState<Notif | null>(null)
  const [centerOpen, setCenterOpen] = useState(false)
  const me = useMemo(
    () => db.members.find((m) => m.id === meId) ?? (meta.mode === 'demo' ? db.members[0] ?? null : null),
    [db.members, meId, meta.mode],
  )
  const meRef = useRef(me); meRef.current = me
  const prefsRef = useRef(prefs); prefsRef.current = prefs
  const dbRef = useRef(db); dbRef.current = db
  const metaRef = useRef(meta); metaRef.current = meta
  const configRef = useRef(config); configRef.current = config
  /** schermate aperte che seguono una partita (nei passaggi tra fogli possono essere due) */
  const [watchers, setWatchers] = useState(0)
  const liveSync = watchers > 0
  const watchLive = useCallback(() => { setWatchers((n) => n + 1); return () => setWatchers((n) => n - 1) }, [])
  const syncing = useRef(false)
  const again = useRef(false)
  const timer = useRef<number | undefined>(undefined)
  const toastTimer = useRef<number | undefined>(undefined)

  const setDb = useCallback((next: AppDatabase) => { dbRef.current = next; setDbState(next); save(K.db, next) }, [])
  const setMeta = useCallback((patch: Partial<LocalMeta>) => {
    const next = { ...metaRef.current, ...patch }
    metaRef.current = next; setMetaState(next); save(K.meta, next)
  }, [])

  const notify = useCallback((msg: string) => {
    setToast(msg)
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 3200)
  }, [])

  /* ---------- tema (chiaro, scuro, automatico) ---------- */
  useEffect(() => { applyTheme(theme) }, [theme])
  const setTheme = (t: Theme) => { setThemeState(t); setStoredTheme(t) }

  const setConfig = (c: GoogleConfig) => {
    const clean = { clientId: c.clientId.trim(), apiKey: c.apiKey.trim(), appId: c.appId.trim() }
    setConfigState(clean); save(K.cfg, clean)
  }

  const setMeId = (id: string) => { setMeIdState(id); save(K.me, id) }
  const setPrefs = useCallback((p: Partial<Prefs>) => { const n = { ...prefsRef.current, ...p }; prefsRef.current = n; setPrefsState(n); save(K.prefs, n) }, [])

  /* ---------- notifiche in app (campanella) ---------- */
  const notifKey = meta.fileId && me ? `${K.notifs}${meta.fileId}:${me.id}` : null
  const notifKeyRef = useRef<string | null>(null)
  useEffect(() => { notifKeyRef.current = notifKey; setNotifications(notifKey ? loadNotifs(notifKey) : []) }, [notifKey])
  const persistNotifs = useCallback((list: Notif[]) => { const k = notifKeyRef.current; if (k) save(k, list) }, [])
  /** Dati arrivati da altri: confronto prima/dopo e crea le notifiche per me. */
  const onRemote = useCallback((prev: AppDatabase, next: AppDatabase) => {
    const who = meRef.current
    if (!who || !notifKeyRef.current) return
    const fresh = diffNotifications(prev, next, who.id)
    if (!fresh.length) return
    setNotifications((cur) => { const merged = mergeNotifications(cur, fresh); persistNotifs(merged); return merged })
    if (document.visibilityState === 'visible') setToastNotif(fresh[0])
    else if (prefsRef.current.systemNotif) for (const n of fresh.slice(0, 3)) void systemNotify(n)
  }, [persistNotifs])
  const onRemoteRef = useRef(onRemote); onRemoteRef.current = onRemote
  const markRead = useCallback((id: string) => setNotifications((cur) => { const n = cur.map((x) => (x.id === id ? { ...x, read: true } : x)); persistNotifs(n); return n }), [persistNotifs])
  const markAllRead = useCallback(() => setNotifications((cur) => { const n = cur.map((x) => ({ ...x, read: true })); persistNotifs(n); return n }), [persistNotifs])
  const clearNotifications = useCallback(() => { setNotifications([]); persistNotifs([]) }, [persistNotifs])
  const dismissToastNotif = useCallback(() => setToastNotif(null), [])
  useEffect(() => { if (!toastNotif) return; const id = window.setTimeout(() => setToastNotif(null), 6000); return () => window.clearTimeout(id) }, [toastNotif])
  const unread = useMemo(() => notifications.filter((n) => !n.read).length, [notifications])

  /* ---------- sincronizzazione ---------- */
  const handleSyncError = useCallback((e: unknown) => {
    if (e instanceof drive.AuthError) { setStatus('auth'); setStatusMessage(t('Sessione scaduta: tocca «Riconnetti».')) }
    else if (e instanceof drive.NetworkError || (e instanceof TypeError)) { setStatus('offline'); setStatusMessage(t('Offline: le modifiche saranno sincronizzate appena possibile.')) }
    else { setStatus('error'); setStatusMessage(e instanceof Error ? e.message : t('Errore di sincronizzazione')) }
  }, [])

  /** Invia le notifiche push in coda (i dati sono già su Drive). Errori di rete o del server: si tiene e si riprova al prossimo ciclo. */
  const flushPushQueue = useCallback(async () => {
    const m = metaRef.current
    const token = drive.currentToken()
    if (!pushConfigured() || m.mode !== 'drive' || !m.fileId || !token) return
    await flushQueue({
      fileId: m.fileId,
      exists: (q) => (q.matchId ? dbRef.current.matches.some((x) => x.id === q.matchId) : true),
      send: async (q: QueuedPush): Promise<SendResult> => {
        try { await sendPush(m.fileId!, token, { recipients: [q.email], title: q.title, body: q.body, tag: q.tag }); return 'ok' } catch (e) {
          if (e instanceof PushHttpError && e.status >= 400 && e.status < 500 && e.status !== 401 && e.status !== 429) return 'drop'
          return 'retry'
        }
      },
    }).catch(() => undefined)
  }, [])

  const runSync = useCallback(async () => {
    const m = metaRef.current
    if (m.mode !== 'drive' || !m.fileId) return
    if (syncing.current) { again.current = true; return }
    syncing.current = true
    setStatus('syncing'); setStatusMessage('')
    try {
      if (!drive.hasValidToken()) await drive.signIn(configRef.current.clientId, false)
      let done = false
      for (let attempt = 0; attempt < 5 && !done; attempt++) {
        const { meta: rm, db: remote } = await drive.readDb(m.fileId)
        const local = dbRef.current
        const merged = mergeDb(local, remote)
        onRemoteRef.current(local, merged)
        let version = rm.version
        if (!sameContent(merged, remote)) {
          merged.lastUpdated = Date.now()
          try {
            const written = await drive.writeDb(m.fileId, merged, rm.version)
            version = written.version
          } catch (e) {
            if (e instanceof drive.ConflictError) continue // qualcuno ha scritto: rileggi, unisci, riprova
            throw e
          }
        }
        // Se nel frattempo l'utente ha modificato localmente, non perdere nulla
        const cur = dbRef.current
        if (cur !== local) { setDb(mergeDb(cur, merged)); again.current = true }
        else setDb(merged)
        setMeta({ version, dirty: cur !== local, lastSyncAt: Date.now() })
        done = true
      }
      if (!done) throw new Error(t('Troppi conflitti: riprova tra poco.'))
      setStatus('idle'); setStatusMessage('')
      void flushPushQueue()
    } catch (e) {
      handleSyncError(e)
    } finally {
      syncing.current = false
      if (again.current) { again.current = false; window.setTimeout(() => void runSync(), 300) }
    }
  }, [handleSyncError, setDb, setMeta])

  const scheduleSync = useCallback(() => {
    if (metaRef.current.mode !== 'drive') return
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => void runSync(), 800)
  }, [runSync])

  const syncNow = useCallback(async () => { await runSync() }, [runSync])

  // sync all'apertura, al ritorno in primo piano, quando torna la rete, e a intervalli
  useEffect(() => {
    if (meta.mode !== 'drive') return
    void runSync()
    const onVis = () => { if (document.visibilityState === 'visible') void runSync() }
    const onOnline = () => void runSync()
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('online', onOnline)
    return () => { document.removeEventListener('visibilitychange', onVis); window.removeEventListener('online', onOnline) }
  }, [meta.mode, meta.fileId, runSync])
  useEffect(() => {
    if (meta.mode !== 'drive') return
    if (liveSync) void runSync()
    const iv = window.setInterval(() => { if (document.visibilityState === 'visible') void runSync() }, liveSync ? 10_000 : 60_000)
    return () => window.clearInterval(iv)
  }, [meta.mode, meta.fileId, liveSync, runSync])

  // profilo Google (best effort) quando il token è disponibile
  useEffect(() => {
    if (status !== 'idle' || user || meta.mode !== 'drive') return
    drive.getUser().then((u) => {
      setUser(u); save(K.email, u.email)
      const match = dbRef.current.members.find((x) => x.email && x.email.toLowerCase() === u.email.toLowerCase())
      if (match) setMeId(match.id)
      else if (meRef.current && !meRef.current.email) upsertMember({ id: meRef.current.id, email: u.email }) // serve per avvisarlo con l'app chiusa
    }).catch(() => {})
  }, [status, user, meta.mode])

  // accesso persistente: il token Google si rinnova da solo (anche in background, senza popup)
  useEffect(() => {
    const renew = () => { if (hasSession() && drive.tokenRemainingMs() < 10 * 60_000) void drive.renewWithSession().then((ok) => { if (ok) setPersistent(true) }).catch(() => setPersistent(hasSession())) }
    const iv = window.setInterval(renew, 60_000)
    return () => window.clearInterval(iv)
  }, [])

  // notifiche push: a ogni apertura si rinnova l'iscrizione del dispositivo sul server
  const pushReady = prefs.pushEnabled && meta.mode === 'drive' && !!meta.fileId && status === 'idle'
  useEffect(() => {
    const tk = drive.currentToken()
    if (pushReady && meta.fileId && tk && pushConfigured()) void refreshPush(meta.fileId, tk).catch(() => undefined)
  }, [pushReady, meta.fileId])

  // un push arrivato mentre l'app è in primo piano: sincronizza subito
  useEffect(() => {
    const onMsg = (e: MessageEvent) => { if (e.data?.type === 'fantavvolo-push') void runSync() }
    navigator.serviceWorker?.addEventListener('message', onMsg)
    return () => navigator.serviceWorker?.removeEventListener('message', onMsg)
  }, [runSync])

  // chi ha accesso diretto al file lo registra sul ponte del Worker: gli invitati entrano senza Selettore di Google.
  // Serve l'accesso persistente (il Worker usa quella sessione); si ripete ogni 3 giorni.
  useEffect(() => {
    const fid = meta.fileId
    if (meta.mode !== 'drive' || !fid || status !== 'idle' || drive.isBridged(fid)) return
    const key = bridgeRegKey(fid)
    let last = 0
    try { last = Number(localStorage.getItem(key)) || 0 } catch { /* noop */ }
    if (Date.now() - last < 3 * 24 * 3600 * 1000) return
    const tk = drive.currentToken()
    if (!tk) return
    void registerLeague(fid, tk).then((ok) => { if (ok) { try { localStorage.setItem(key, String(Date.now())) } catch { /* noop */ } } })
  }, [meta.mode, meta.fileId, status])

  // promemoria: il server li invia all'ora giusta anche con l'app chiusa. Si rimandano solo quando cambiano.
  const remindersKey = `${prefs.reminders}|${prefs.leadHours}|${prefs.pushEnabled}|${me?.id}|${status}|${db.lastUpdated}`
  useEffect(() => {
    const fid = meta.fileId
    if (meta.mode !== 'drive' || !fid || status !== 'idle' || !pushConfigured() || !prefs.pushEnabled) return
    const tk = drive.currentToken()
    if (!tk) return
    const now = Date.now()
    const items = (prefs.reminders ? buildReminders(dbRef.current, meRef.current, prefs.leadHours) : [])
      .filter((r) => r.at > now && r.at < now + 10 * 86_400_000).slice(0, 20).map((r) => ({ at: r.at, title: r.title, body: r.body, tag: r.key }))
    const sig = JSON.stringify([fid, items])
    if (load<string>(K.scheduled, '') === sig) return
    void scheduleReminders(fid, tk, items).then(() => save(K.scheduled, sig)).catch(() => undefined)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remindersKey])

  // gli stessi promemoria con l'app aperta o in background: ognuno una volta per dispositivo
  useEffect(() => {
    const check = () => {
      const pr = prefsRef.current
      if (!pr.reminders || !notifKeyRef.current) return
      const now = Date.now()
      const seen = load<Record<string, number>>(K.reminded, {})
      const due = buildReminders(dbRef.current, meRef.current, pr.leadHours, now).filter((r) => r.at <= now && now < r.until && !seen[r.key])
      if (!due.length) return
      for (const k of Object.keys(seen)) if (now - seen[k] > 30 * 86_400_000) delete seen[k]
      for (const r of due) seen[r.key] = now
      save(K.reminded, seen)
      const fresh: Notif[] = due.map((r) => ({ id: r.key, kind: r.kind, at: now, read: false, title: r.title, body: r.body, matchId: r.matchId }))
      setNotifications((cur) => { const merged = mergeNotifications(cur, fresh); persistNotifs(merged); return merged })
      if (document.visibilityState === 'visible') setToastNotif(fresh[0])
      else if (pr.systemNotif && !(pr.pushEnabled && pushConfigured())) for (const n of fresh) void systemNotify(n) // col push ci pensa il server
    }
    check()
    const iv = window.setInterval(check, 60_000)
    return () => window.clearInterval(iv)
  }, [persistNotifs, notifKey])

  /* ---------- mutazioni dati ---------- */
  const mutate = useCallback((fn: (d: AppDatabase) => AppDatabase) => {
    const prev = dbRef.current
    const next = fn(prev)
    next.lastUpdated = Date.now()
    setDb(next)
    if (metaRef.current.mode === 'drive') {
      setMeta({ dirty: true })
      const who = meRef.current
      const fileId = metaRef.current.fileId
      if (who && fileId && pushConfigured()) {
        // la notifica parte solo dopo che i dati sono arrivati su Drive (vedi flushPushQueue)
        enqueue(pushTargets(prev, next, who.id).map(({ event, email, body }): QueuedPush => ({ key: `${event.key}:${email}`, fileId, email, title: event.title, body, tag: event.key, at: Date.now(), matchId: event.matchId })))
      }
      scheduleSync()
    }
  }, [setDb, setMeta, scheduleSync])

  const tomb = (d: AppDatabase, ids: string[]) => ({ ...d.tombstones, ...Object.fromEntries(ids.map((i) => [i, Date.now()])) })

  /** Sostituisce l'elemento con lo stesso id, o lo aggiunge. */
  const put = <T extends { id: string }>(list: T[], x: T): T[] => (list.some((y) => y.id === x.id) ? list.map((y) => (y.id === x.id ? x : y)) : [...list, x])

  const savePlayer: Ctx['savePlayer'] = (p) => mutate((d) => ({ ...d, players: put(d.players, { ...p, id: p.id ?? uid('p'), updatedAt: Date.now() }) }))
  const removePlayer: Ctx['removePlayer'] = (id) => mutate((d) => {
    const used = d.scores.some((s) => s.playerId === id && s.played)
    if (used) return { ...d, players: d.players.map((p) => (p.id === id ? { ...p, inactive: true, updatedAt: Date.now() } : p)) }
    return { ...d, players: d.players.filter((p) => p.id !== id), tombstones: tomb(d, [id]) }
  })
  const saveRule: Ctx['saveRule'] = (r) => mutate((d) => ({ ...d, rules: put(d.rules, { ...r, id: r.id ?? uid('r'), updatedAt: Date.now() }) }))
  const deleteRule: Ctx['deleteRule'] = (id) => mutate((d) => ({ ...d, rules: d.rules.filter((r) => r.id !== id), tombstones: tomb(d, [id]) }))

  const editMatch = (id: string, patch: Partial<Match>) => mutate((d) => ({ ...d, matches: d.matches.map((m) => (m.id === id ? touch(m, { ...patch, by: meRef.current?.id }, MATCH_GROUPS) : m)) }))
  const saveMatch: Ctx['saveMatch'] = (m) => {
    if (m.id && dbRef.current.matches.some((x) => x.id === m.id)) { editMatch(m.id, m); return }
    mutate((d) => ({ ...d, matches: [...d.matches, { ...m, id: m.id ?? uid('g'), by: meRef.current?.id, updatedAt: Date.now() }] }))
  }
  const deleteMatch: Ctx['deleteMatch'] = (id) => mutate((d) => ({
    ...d, matches: d.matches.filter((m) => m.id !== id), scores: d.scores.filter((s) => s.matchId !== id), lineups: d.lineups.filter((l) => l.matchId !== id), tombstones: tomb(d, [id]),
  }))
  const isOpen = (id: string) => dbRef.current.matches.some((m) => m.id === id && !m.publishedAt)
  const setResult: Ctx['setResult'] = (id, us, them) => { if (isOpen(id)) editMatch(id, { us, them }) }
  const closeMatch: Ctx['closeMatch'] = (id) => {
    const d = dbRef.current
    const m = d.matches.find((x) => x.id === id)
    if (m && !m.publishedAt) editMatch(id, { publishedAt: Date.now(), frozen: { rules: d.rules, captain: captainFor(d, { ...m, frozen: null }) } })
  }
  const reopenMatch: Ctx['reopenMatch'] = (id) => editMatch(id, { publishedAt: null, frozen: null })

  /** Una partita chiusa non si tocca: un altro admin può averla chiusa mentre si segnava. */
  const editScore = (matchId: string, playerId: string, change: (s: Score) => Partial<Score>) => {
    if (isOpen(matchId)) mutate((d) => {
      const id = pairId(matchId, playerId)
      const cur: Score = d.scores.find((s) => s.id === id) ?? { id, matchId, playerId, played: false, base: d.players.find((p) => p.id === playerId)?.base ?? 0, events: {}, updatedAt: 0 }
      return { ...d, scores: put(d.scores, touch(cur, change(cur), SCORE_GROUPS)) }
    })
  }
  const saveScore: Ctx['saveScore'] = (matchId, playerId, patch) => editScore(matchId, playerId, () => patch)
  const markEvent: Ctx['markEvent'] = (matchId, playerId, ruleId) => editScore(matchId, playerId, (s) => addEvent(s, ruleId, meRef.current?.id))
  const unmarkEvent: Ctx['unmarkEvent'] = (matchId, playerId, ruleId, eventId) => editScore(matchId, playerId, (s) => removeEvent(s, ruleId, eventId))

  const saveLineup: Ctx['saveLineup'] = (matchId, draft) => {
    const who = meRef.current
    const m = dbRef.current.matches.find((x) => x.id === matchId)
    if (!who || !m || isLocked(m)) return false
    const lineup: Lineup = { id: pairId(matchId, who.id), matchId, memberId: who.id, ...draft, updatedAt: Date.now() }
    mutate((d) => ({ ...d, lineups: put(d.lineups, lineup) }))
    return true
  }

  const upsertMember: Ctx['upsertMember'] = (m) => {
    const id = m.id ?? uid('m')
    mutate((d) => {
      const now = Date.now()
      if (d.members.some((x) => x.id === id)) return { ...d, members: d.members.map((x) => (x.id === id ? touch(x, { ...m, id }, MEMBER_GROUPS, now) : x)) }
      return { ...d, members: [...d.members, newMember({ ...m, id }, d.members.length)] }
    })
    return id
  }

  const deleteMember: Ctx['deleteMember'] = (id) => {
    // chi viene tolto perde anche l'accesso al file su Drive (ci riesce solo il proprietario: per gli altri è un tentativo a vuoto)
    const gone = dbRef.current.members.find((m) => m.id === id)
    const fid = metaRef.current.fileId
    if (gone?.email && fid && metaRef.current.mode === 'drive' && drive.hasValidToken() && gone.email.toLowerCase() !== user?.email.toLowerCase()) {
      void drive.removeShare(fid, gone.email).catch(() => undefined)
    }
    removeMemberLocal(id)
  }
  const removeMemberLocal = (id: string) => mutate((d) => ({ ...d, members: d.members.filter((m) => m.id !== id), tombstones: tomb(d, [id]) }))

  const updateSettings: Ctx['updateSettings'] = (s) => mutate((d) => {
    const { leagueName, ...rest } = s
    return { ...d, leagueName: leagueName ?? d.leagueName, settings: { ...d.settings, ...rest }, settingsUpdatedAt: Date.now() }
  })

  /* ---------- Drive: connessione / lega ---------- */
  const reconnect = useCallback(async () => {
    try {
      await drive.signIn(configRef.current.clientId, true)
      setStatus('idle')
      await runSync()
    } catch (e) { handleSyncError(e) }
  }, [handleSyncError, runSync])

  const connect = useCallback(async () => {
    await drive.signIn(configRef.current.clientId, true)
    const u = await drive.getUser()
    setUser(u); save(K.email, u.email)
    return drive.findDbFiles()
  }, [])

  const createLeague: Ctx['createLeague'] = async (leagueName, teamName, fromCurrent, memberName, extra) => {
    if (!drive.hasValidToken()) await drive.signIn(configRef.current.clientId, true)
    const u = user ?? (await drive.getUser())
    setUser(u)
    let base: AppDatabase
    const name = memberName?.trim() || u.name.split(' ')[0] || 'Io'
    if (fromCurrent) {
      // la demo diventa la lega vera: rosa, regole e partite restano; partecipanti d'esempio e loro formazioni no
      base = { ...dbRef.current, leagueName, settings: { ...dbRef.current.settings, teamName }, members: [], lineups: [] }
    } else base = createEmptyDb(leagueName, teamName)
    const mine = newMember({
      name,
      email: u.email,
      admin: true,
      ...(extra?.squad?.trim() ? { squad: extra.squad.trim() } : {}),
      ...(extra?.logo ? { logo: extra.logo } : {}),
    }, 0)
    base.members = [mine]
    setMeId(mine.id)
    base.lastUpdated = Date.now()
    const created = await drive.createDb(base)
    setDb(base)
    setMeta({ mode: 'drive', fileId: created.id, version: created.version, dirty: false, lastSyncAt: Date.now() })
    setStatus('idle')
    notify(t('Lega creata su Google Drive 🏐'))
  }

  const joinLeague: Ctx['joinLeague'] = async (fileId, usePicker, bridged = false) => {
    if (!drive.hasValidToken()) await drive.signIn(configRef.current.clientId, true)
    let id: string | null
    // con un ID e il Picker (invito): il selettore mostra solo quel file
    if (usePicker) id = await drive.pickDbFile(configRef.current, fileId ?? undefined)
    else id = fileId
    if (!id) return
    drive.setBridged(id, bridged)
    let read: Awaited<ReturnType<typeof drive.readDb>>
    try { read = await drive.readDb(id) } catch (e) { drive.setBridged(id, false); throw e }
    const { meta: rm, db: remote } = read
    const u = user ?? (await drive.getUser().catch(() => null))
    if (u) setUser(u)
    let joined = remote
    let dirty = false
    const match = u && remote.members.find((x) => x.email?.toLowerCase() === u.email.toLowerCase())
    if (match) setMeId(match.id)
    else if (u) {
      // chi entra e non è ancora tra i membri viene aggiunto con il suo nome Google (poi lo modifica)
      const now = Date.now()
      const n = remote.members.length
      const fresh = newMember({ name: u.name.split(' ')[0] || u.email.split('@')[0], email: u.email }, n)
      joined = { ...remote, members: [...remote.members, fresh], lastUpdated: now }
      dirty = true
      setMeId(fresh.id)
    }
    setDb(joined)
    setMeta({ mode: 'drive', fileId: id, version: rm.version, dirty, lastSyncAt: Date.now() })
    clearInvite()
    setStatus('idle')
    if (dirty) window.setTimeout(() => void runSync(), 300)
    notify(t('Sei entrato in «{name}» 🏐', { name: remote.leagueName }))
  }

  const shareWith: Ctx['shareWith'] = async (email, name) => {
    const id = metaRef.current.fileId
    if (!id) throw new Error(t('Crea prima la lega su Drive.'))
    if (!drive.hasValidToken()) await drive.signIn(configRef.current.clientId, true)
    const addr = email.trim()
    // con le email dell'app Google non avvisa; ma un indirizzo senza account Google si può invitare solo con il suo avviso
    let toMail = await mailAvailable()
    if (toMail) {
      try { await drive.shareFile(id, addr) } catch (e) {
        if (e instanceof drive.AuthError || e instanceof drive.NetworkError || e instanceof drive.NotFoundError) throw e
        toMail = false
      }
    }
    if (!toMail) await drive.shareFile(id, addr, driveMessage(id))
    try { localStorage.removeItem(bridgeRegKey(id)) } catch { /* noop */ } // l'elenco sul ponte è da aggiornare: se openToInvited non riesce ci pensa il prossimo sync
    // il profilo c'è già quando la persona accede: la riconosce dall'email
    if (!dbRef.current.members.some((m) => m.email?.toLowerCase() === addr.toLowerCase())) {
      upsertMember({ name: name?.trim() || addr[0].toUpperCase() + addr.slice(1).split('@')[0], email: addr })
    }
    if (!toMail) notify(t('Invito inviato a {email}', { email: addr }))
    return toMail
  }

  /** Testo dell'avviso di Google Drive: il suo pulsante apre il file, quindi si spiega di usare il link. */
  const driveMessage = (id: string) => t('Ti invito nella lega «{name}» su Fantavvolo. Per entrare non aprire il file: vai su {link} e accedi con questo account Google. La lega è già lì: scegli la formazione e giochi.', { name: dbRef.current.leagueName, link: inviteLink(id) })

  const emailInvites: Ctx['emailInvites'] = async (emails) => {
    const id = metaRef.current.fileId
    if (!id || !emails.length) return
    const { leagueName, settings } = dbRef.current
    const tk = drive.currentToken()
    const failed = tk ? await sendInviteEmails(id, tk, emails, {
      league: leagueName, team: settings.teamName, from: meRef.current?.name ?? user?.name ?? '', app: appUrl(), lang: lang(), logo: await logoAsPng(settings.leagueLogo),
    }) : emails
    // Drive avvisa solo quando si condivide: si toglie e si ridà l'accesso
    for (const email of failed) { await drive.removeShare(id, email); await drive.shareFile(id, email, driveMessage(id)) }
  }

  const openToInvited: Ctx['openToInvited'] = async () => {
    const id = metaRef.current.fileId
    if (!id) return true
    await runSync() // prima i profili su Drive: chi accede subito si riconosce e non viene aggiunto due volte
    const tk = drive.currentToken()
    if (!tk) return false
    const ok = await registerLeague(id, tk)
    if (ok) { try { localStorage.setItem(bridgeRegKey(id), String(Date.now())) } catch { /* noop */ } }
    return ok !== false
  }

  /* ---------- notifiche di questo dispositivo ---------- */
  const enableNotifications: Ctx['enableNotifications'] = async () => {
    if (typeof Notification === 'undefined') throw new Error(t('Questo browser non supporta le notifiche di sistema. Su iPhone servono iOS 16.4+ e l\'app aggiunta alla schermata Home.'))
    const perm = Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission
    if (perm !== 'granted') throw new Error(t('Il permesso per le notifiche è stato negato: abilitalo dalle impostazioni del browser o del telefono per questo sito.'))
    setPrefs({ systemNotif: true })
    if (!pushConfigured() || !pushSupported()) return null
    try {
      const tk = drive.currentToken()
      const fid = metaRef.current.fileId
      if (!tk || !fid) throw new Error(t('Per le notifiche con l\'app chiusa serve una lega collegata a Drive e la sessione Google attiva.'))
      await enablePush(fid, tk)
      setPrefs({ pushEnabled: true })
      return null
    } catch (e) { return e instanceof Error ? e.message : String(e) }
  }

  const disableNotifications: Ctx['disableNotifications'] = async () => {
    const fid = metaRef.current.fileId
    if (fid && prefsRef.current.pushEnabled && pushConfigured()) {
      const tk = drive.currentToken()
      if (tk) await scheduleReminders(fid, tk, []).catch(() => undefined)
      save(K.scheduled, '')
      await disablePush(fid, tk).catch(() => undefined)
    }
    setPrefs({ systemNotif: false, pushEnabled: false })
  }

  const sendTestPush: Ctx['sendTestPush'] = async () => {
    const tk = drive.currentToken()
    const fid = metaRef.current.fileId
    const email = meRef.current?.email
    if (prefsRef.current.pushEnabled && pushConfigured() && fid && tk && email && (await currentSubscription())) {
      const result = await sendPush(fid, tk, { recipients: [email], title: t('Notifica di prova'), body: t('Le notifiche di Fantavvolo funzionano.'), tag: 'fantavvolo-test', test: true })
      notify(testPushMessage(result))
      return
    }
    const opts: NotificationOptions = { body: t('Le notifiche di Fantavvolo funzionano su questo dispositivo.'), icon: `${import.meta.env.BASE_URL}icons/icon-192.png`, tag: 'fantavvolo-test' }
    const reg = await navigator.serviceWorker?.getRegistration()
    if (reg) await reg.showNotification(t('Notifica di prova'), opts)
    else new Notification(t('Notifica di prova'), opts)
  }

  const disconnect = () => {
    if (metaRef.current.fileId) drive.setBridged(metaRef.current.fileId, false)
    drive.signOut()
    setMeta({ mode: 'demo', fileId: null, version: null, dirty: false, lastSyncAt: null })
    setUser(null); setStatus('demo'); setStatusMessage(''); setDemoSkipped(false); setPersistent(false)
    notify(t('Scollegato da Drive: i dati restano salvati su questo dispositivo'))
  }

  const resetDemo = () => {
    const d = createDemoDb()
    setDb(d); setMeIdState(null)
    try { localStorage.removeItem(K.me) } catch { /* noop */ }
    setMeta({ mode: 'demo', fileId: null, version: null, dirty: false, lastSyncAt: null })
    setStatus('demo')
    notify(t('Dati demo ripristinati'))
  }

  const value: Ctx = {
    db, mode: meta.mode, fileId: meta.fileId, status, statusMessage, lastSyncAt: meta.lastSyncAt, dirty: meta.dirty,
    user, config, setConfig, theme, setTheme, meId, me, setMeId, toast, notify,
    persistent, prefs, setPrefs, notifications, unread, markRead, markAllRead, clearNotifications, toastNotif, dismissToastNotif, centerOpen, setCenterOpen,
    enableNotifications, disableNotifications, sendTestPush,
    upsertMember, deleteMember, savePlayer, removePlayer, saveRule, deleteRule, saveMatch, deleteMatch, setResult, closeMatch, reopenMatch, saveScore, markEvent, unmarkEvent, saveLineup, updateSettings,
    demoSkipped, setDemoSkipped, offlineSkipped, setOfflineSkipped,
    syncNow, watchLive, connect, reconnect, createLeague, joinLeague, shareWith, emailInvites, openToInvited, disconnect, resetDemo,
  }
  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>
}
