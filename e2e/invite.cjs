// E2E: chi è invitato accede con Google dalla pagina iniziale, SENZA link, e trova già la lega nella schermata di scelta.
// Il Worker è quello vero (worker/src), eseguito qui con un KV in memoria e un Google Drive simulato con le regole di `drive.file`:
// l'app di chi è invitato non vede il file condiviso, né nella ricerca né aprendolo per ID.
// Uso: VITE_PUSH_URL=https://worker.test npx vite build --outDir dist-ponte && npx vite preview --outDir dist-ponte --port 4174 &
//      E2E_URL=http://localhost:4174/ node e2e/invite.cjs [cartella-screenshot]
const { URL: APP, ok, run, ready, shot } = require('./helpers.cjs')
const path = require('node:path')

const FILE = 'FILEID1234567890'
const ADA = 'ada@example.com'
const drive = { version: 1, db: null, perms: [], mails: [] }
/** email spedite dal Worker con Resend (simulato) */
const sent = []
const kv = new Map()
let ids = 0
/** guasti simulati */
const down = { register: false, mine: false, mail: false }

/** Google Drive visto da un account. Con `drive.file` solo chi ha creato il file (Ada) lo raggiunge direttamente. */
function google(email, name, method, href, body) {
  const u = new URL(href)
  const meta = { id: FILE, name: 'fantavvolo-db.json', version: String(drive.version), modifiedTime: new Date().toISOString() }
  const direct = email === ADA && !!drive.db
  if (u.pathname.endsWith('/about')) return [200, { user: { emailAddress: email, displayName: name } }]
  if (u.pathname === '/upload/drive/v3/files') { drive.db = JSON.parse(body.split('\r\n\r\n')[2].split('\r\n--')[0]); drive.perms = [{ id: '1', emailAddress: email, role: 'owner' }]; return [200, meta] }
  if (u.pathname === '/drive/v3/files') return [200, method === 'POST' ? { id: 'folder' } : { files: direct && u.searchParams.get('q').includes('fantavvolo-db.json') ? [meta] : [] }]
  if (!direct) return [404, { error: {} }]
  if (method === 'DELETE') { drive.perms = drive.perms.filter((x) => !u.pathname.endsWith(`/permissions/${x.id}`)); return [200, {}] }
  if (u.pathname.endsWith('/permissions')) {
    if (method === 'POST') { drive.perms.push({ id: `p${++ids}`, ...JSON.parse(body) }); if (u.searchParams.get('sendNotificationEmail') === 'true') drive.mails.push({ to: JSON.parse(body).emailAddress, text: u.searchParams.get('emailMessage') }) }
    return [200, { permissions: drive.perms, id: 'x' }]
  }
  if (method === 'PATCH') { drive.db = JSON.parse(body); drive.version++; return [200, { ...meta, version: String(drive.version) }] }
  return [200, u.searchParams.get('alt') === 'media' ? drive.db : meta]
}

/** Le chiamate del Worker verso Google: il token è `tok:<email>`. */
globalThis.fetch = async (input, init = {}) => {
  const u = new URL(String(input))
  const reply = ([status, o]) => new Response(JSON.stringify(o), { status })
  if (u.hostname === 'api.resend.com') { if (down.mail) return reply([500, {}]); sent.push(JSON.parse(init.body)); return reply([200, { id: 'x' }]) }
  if (u.pathname === '/token') return reply([200, { access_token: `tok:${new URLSearchParams(String(init.body)).get('refresh_token').slice(3)}`, expires_in: 3600 }])
  if (u.pathname === '/tokeninfo') return reply([200, { aud: 'cid' }])
  const email = new Headers(init.headers).get('Authorization').slice('Bearer tok:'.length)
  return reply(google(email, email, init.method ?? 'GET', u.href, init.body && String(init.body)))
}

const sid = (email) => email.replace(/\W/g, '').padEnd(40, 'x')

async function user(browser, worker, env, seal, email, name) {
  kv.set(`sess:${sid(email)}`, await seal(env, { rt: `rt:${email}`, email, touched: Date.now() }))
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'it-IT', serviceWorkers: 'block' })
  await ctx.addInitScript(() => localStorage.setItem('fantavvolo:walkthrough', '1')) // guida iniziale già vista
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': '*' }
  await ctx.route('https://www.googleapis.com/**', (route) => {
    const req = route.request()
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    const [status, o] = google(email, name, req.method(), req.url(), req.postData())
    return route.fulfill({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(o) })
  })
  await ctx.route('https://worker.test/**', async (route) => {
    const req = route.request(); const { pathname, searchParams } = new URL(req.url())
    // la pagina di Google: si torna subito all'app con la sessione, come fa /auth/callback
    if (pathname === '/auth/start') return route.fulfill({ status: 302, headers: { Location: `${searchParams.get('return')}#fantavvolo_session=${sid(email)}` } })
    if ((down.register && pathname === '/league/register') || (down.mine && pathname === '/league/mine')) return route.fulfill({ status: 500, headers: cors, body: '{}' })
    const res = await worker.fetch(new Request(req.url(), { method: req.method(), headers: { ...req.headers(), origin: new URL(APP).origin }, body: req.postData() ?? undefined }), env)
    return route.fulfill({ status: res.status, headers: Object.fromEntries(res.headers), body: res.status === 204 ? undefined : await res.text() })
  })
  ctx.setDefaultTimeout(10_000)
  return ctx.newPage()
}

run(async (b) => {
  const { runnerImport } = await import('vite')
  const load = async (f) => (await runnerImport(path.join(__dirname, '../worker/src', f), { configFile: false, logLevel: 'error' })).module
  const worker = (await load('index.ts')).default
  const { seal } = await load('auth.ts')
  const env = {
    SUBS: { get: async (k) => kv.get(k) ?? null, put: async (k, v) => void kv.set(k, v), delete: async (k) => void kv.delete(k), list: async ({ prefix }) => ({ keys: [...kv.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })) }) },
    ALLOWED_ORIGINS: new URL(APP).origin, VAPID_PUBLIC_KEY: 'x', VAPID_PRIVATE_KEY: 'x',
    GOOGLE_CLIENT_ID: 'cid', GOOGLE_CLIENT_SECRET: 'sec', RESEND_API_KEY: 'k', MAIL_FROM: 'Fantavvolo <inviti@example.com>', SESSION_KEY: Buffer.alloc(32, 7).toString('base64url'),
  }
  const as = (email, name) => user(b, worker, env, seal, email, name)
  const login = async (p) => { await p.goto(APP); await p.getByRole('button', { name: 'Accedi con Google' }).click() }
  const invite = async (p, emails) => { await p.getByLabel('Email Google (anche più di una)').fill(emails); await p.getByRole('button', { name: 'Invia invito' }).click() }

  const a = await as(ADA, 'Ada Prova')
  await login(a)
  await a.getByLabel('Nome della lega').fill('Lega Prova'); await a.getByLabel('Squadra di pallavolo').fill('Avvolo')
  await a.getByRole('button', { name: 'Crea lega' }).click(); await ready(a)
  await a.getByRole('button', { name: 'Invita chi gioca' }).click()
  await a.locator('input[type=file]').setInputFiles(path.join(__dirname, '../public/icons/icon-192.png'))
  await a.getByRole('button', { name: 'Cambia logo della lega' }).waitFor()
  await invite(a, 'bea@example.com, carlo@example.com')
  await a.getByText(/^Invito inviato a bea@example.com, carlo/).waitFor()
  await shot(a, 'invito-inviato')
  for (let i = 0; i < 50 && sent.length < 2; i++) await a.waitForTimeout(100)
  ok(sent.map((m) => m.to[0]).join() === 'bea@example.com,carlo@example.com' && drive.mails.length === 0, 'arriva una sola email a testa: quella dell’app, senza l’avviso di Drive')
  ok(sent[0].html.includes(`#join=${FILE}`) && sent[0].attachments?.[0].content_id === 'league-logo', 'l’email ha il link d’invito e il logo della lega')

  for (const [email, name] of [['bea@example.com', 'Bea'], ['carlo@example.com', 'Carlo']]) {
    const p = await as(email, `${name} Prova`)
    await login(p)
    await p.getByRole('heading', { name: 'Entra in una lega' }).waitFor(); await p.waitForTimeout(400); await shot(p, `scelta-${name}`)
    ok(await p.getByLabel('Nome della lega').count() === 0 && await p.getByRole('button', { name: 'Crea una nuova lega' }).isVisible(), `${name} può scegliere tra entrare e creare`)
    await p.getByRole('button', { name: /Lega Prova.*Avvolo.*3 partecipanti/ }).click(); await ready(p)
    ok(await p.getByRole('heading', { name: `Ciao ${name}!` }).isVisible(), `${name} accede senza link e si trova nella lega con il suo profilo`)
  }
  await a.waitForTimeout(1500)
  ok(drive.db.members.length === 3, 'nessun partecipante doppio')

  down.register = true
  await invite(a, 'dino@example.com')
  await a.getByText(/non è ancora pronta/).waitFor()
  ok(true, 'se il server non risponde chi invita lo sa'); await shot(a, 'invito-in-sospeso')
  down.register = false
  await a.getByRole('button', { name: 'Riprova' }).click()
  await a.getByText(/^Invito inviato a dino@example.com. Accede/).waitFor()
  ok(drive.perms.filter((x) => x.emailAddress === 'dino@example.com').length === 1, 'riprovando non parte un secondo invito')

  down.mail = true
  await invite(a, 'elsa@example.com')
  for (let i = 0; i < 50 && !drive.mails.length; i++) await a.waitForTimeout(100)
  ok(drive.mails.length === 1 && drive.mails[0].to === 'elsa@example.com' && drive.mails[0].text.includes(`#join=${FILE}`), 'se l’email dell’app non parte ci pensa Google Drive')
  ok(drive.perms.filter((x) => x.emailAddress === 'elsa@example.com').length === 1, 'e la persona resta invitata')

  down.mine = true
  const d = await as('dino@example.com', 'Dino Prova')
  await login(d)
  await d.getByText(/Non riesco a controllare i tuoi inviti/).waitFor()
  ok(await d.getByRole('button', { name: 'Crea lega' }).count() === 0, 'se il server non risponde chi è invitato non viene spinto a creare un’altra lega'); await shot(d, 'controllo-inviti')
  down.mine = false
  await d.getByRole('button', { name: 'Accedi con Google' }).click()
  await d.getByRole('button', { name: /Lega Prova/ }).click(); await ready(d)
  ok(await d.getByRole('heading', { name: 'Ciao Dino!' }).isVisible(), 'al secondo tentativo entra')

  const x = await as('intruso@example.com', 'Intruso')
  await login(x)
  await x.getByText('Nessuna lega trovata per').waitFor()
  ok(await x.getByRole('button', { name: 'Crea lega' }).isVisible(), 'chi non è invitato non trova nessuna lega e può crearne una'); await x.waitForTimeout(400); await shot(x, 'scelta-vuota')

  // chi organizza rientra: ritrova la sua lega nell'elenco e può crearne un'altra
  const a2 = await as(ADA, 'Ada Prova')
  await login(a2)
  await a2.getByRole('button', { name: /Lega Prova/ }).waitFor()
  await a2.getByRole('button', { name: 'Crea una nuova lega' }).click()
  ok(await a2.getByLabel('Nome della lega').isVisible(), 'chi ha già una lega può crearne un’altra')
})
