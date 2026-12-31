// E2E: lega vera su un Google Drive simulato: chi organizza la crea e invita, l'altra persona entra dal link e riceve la notifica.
const { URL: APP, ok, run, ready, tab, shot } = require('./helpers.cjs')
const drive = { version: 1, db: null, perms: [], folders: [] }
const FILE = 'FILEID1234567890'

async function user(browser, email, name) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'it-IT' })
  await ctx.addInitScript(() => localStorage.setItem('fantavvolo:walkthrough', '1')) // guida iniziale già vista
  await ctx.route('https://www.googleapis.com/**', async (route) => {
    const req = route.request(); const u = new URL(req.url()); const m = req.method()
    const json = (o, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(o) })
    if (m === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' } })
    const meta = { id: FILE, name: 'fantavvolo-db.json', version: String(drive.version), modifiedTime: new Date().toISOString() }
    const allowed = drive.perms.some((p) => p.emailAddress === email)
    if (u.pathname.endsWith('/about')) return json({ user: { emailAddress: email, displayName: name } })
    if (u.pathname === '/upload/drive/v3/files') { drive.db = JSON.parse(req.postData().split('\r\n\r\n')[2].split('\r\n--')[0]); drive.perms = [{ id: '1', emailAddress: email, role: 'owner' }]; return json(meta) }
    if (u.pathname === '/drive/v3/files' && m === 'POST') { drive.folders.push(req.postDataJSON().name); return json({ id: 'folder' }) }
    if (u.pathname === '/drive/v3/files') return json({ files: allowed && u.searchParams.get('q').includes('fantavvolo-db.json') ? [meta] : [] })
    if (!allowed) return json({ error: {} }, 404)
    if (u.pathname.endsWith('/permissions')) { if (m === 'POST') drive.perms.push({ id: String(drive.perms.length + 1), ...req.postDataJSON() }); return json({ permissions: drive.perms, id: 'x' }) }
    if (m === 'PATCH') { drive.db = req.postDataJSON(); drive.version++; return json({ ...meta, version: String(drive.version) }) }
    return json(u.searchParams.get('alt') === 'media' ? drive.db : meta)
  })
  await ctx.addInitScript(() => sessionStorage.setItem('fantavvolo:token', JSON.stringify({ value: 'tok', exp: Date.now() + 3600e3 })))
  return { ctx, page: await ctx.newPage() }
}
const sync = async (p) => { await p.getByRole('button', { name: /^Sincronizza:/ }).filter({ visible: true }).first().click(); await p.waitForTimeout(1500) }

run(async (b) => {
  const { page: a } = await user(b, 'ada@example.com', 'Ada Prova')
  await a.goto(APP)
  await a.getByLabel('Nome della lega').fill('Lega Prova'); await a.getByLabel('Squadra di pallavolo').fill('Avvolo'); await shot(a, 'crea-lega')
  await a.getByRole('button', { name: 'Crea lega' }).click(); await ready(a)
  ok(drive.db.leagueName === 'Lega Prova' && drive.db.members[0].admin === true, 'la lega è su Drive e chi la crea organizza')
  ok(drive.folders.join('/') === '_duoDB/fantavvolo', 'il file sta nella cartella _duoDB/fantavvolo')
  ok(await a.getByText('Prepara la lega').isVisible(), 'la lega nuova mostra i primi passi')
  await a.waitForTimeout(400); await shot(a, 'primi-passi')

  await a.getByRole('button', { name: 'Invita chi gioca' }).click()
  await a.getByLabel('Email Google (anche più di una)').fill('bea@example.com, carlo@example.com')
  await a.getByRole('button', { name: 'Invia invito' }).click()
  await a.getByText(/^Invito inviato a bea@example.com, carlo/).waitFor()
  await shot(a, 'inviti')
  await a.waitForTimeout(1500)
  ok(drive.perms.length === 3 && drive.db.members.length === 3, 'due inviti insieme: accesso al file e partecipanti già in elenco')

  const { page: c } = await user(b, 'bea@example.com', 'Bea Prova')
  await c.goto(`${APP}#join=${FILE}`); await ready(c)
  ok(await c.getByRole('heading', { name: 'Ciao Bea!' }).isVisible(), 'chi apre il link d’invito entra con il suo profilo')
  await tab(c, 'Partite').click()
  ok(await c.getByRole('button', { name: 'Partita', exact: true }).count() === 0, 'chi non organizza non può aggiungere partite')

  await tab(a, 'Partite').click(); await a.getByRole('button', { name: 'Partita', exact: true }).click()
  await a.getByLabel('Avversari').fill('Rivali'); await a.getByRole('button', { name: 'Salva' }).click()
  await a.waitForTimeout(1800); await sync(c)
  ok(await c.getByRole('button', { name: /^Notifiche \(1 non lette\)/ }).filter({ visible: true }).count() === 1, 'l’altra persona riceve la notifica della partita')
  await c.getByRole('button', { name: /^Notifiche/ }).filter({ visible: true }).first().click()
  await c.getByRole('dialog').getByText(/Nuova partita: Avvolo – Rivali/).waitFor(); await c.waitForTimeout(400); await shot(c, 'notifiche')
  ok(true, 'la campanella la elenca')

  const { page: x } = await user(b, 'intruso@example.com', 'Intruso')
  await x.goto(`${APP}#join=${FILE}`)
  await x.getByText('Ti hanno invitato in una lega').waitFor()
  ok(await x.getByRole('button', { name: /^Sincronizza:/ }).count() === 0, 'chi ha il link ma non l’invito non entra')
})
