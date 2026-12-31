// Google Drive simulato, comune agli e2e con più persone: un solo file condiviso, accesso solo a chi è tra i permessi.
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

module.exports = { FILE, drive, user, sync }
