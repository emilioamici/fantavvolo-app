// E2E: guida iniziale. Compare alla prima apertura, spiega come installare l'app e si riapre dalla pagina di accesso e dalle Impostazioni.
const { URL, ok, open, run, ready, shot } = require('./helpers.cjs')
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1'
const ANDROID = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36'
const guide = (p) => p.getByRole('dialog', { name: 'Guida iniziale' })
const next = (p) => p.getByRole('button', { name: 'Avanti' }).click()

run(async (b) => {
  // percorso completo su iPhone, anche piccolo
  for (const [label, width, height, colorScheme] of [['iphone', 390, 844, 'light'], ['iphone-piccolo', 320, 568, 'dark']]) {
    const { page: p, ctx, errors } = await open(b, { width, height, colorScheme, demo: false, guide: true, userAgent: IPHONE })
    await guide(p).waitFor()
    ok(true, `${label}: alla prima apertura compare la guida`)
    for (let i = 0; ; i++) {
      await p.waitForTimeout(450); await shot(p, `guida-${label}-${i + 1}`)
      ok(await p.evaluate(() => {
        const inside = (e) => { const r = e.getBoundingClientRect(); return r.left >= -1 && r.right <= innerWidth + 1 }
        return [...document.querySelectorAll('[role=dialog] :is(h1, p:not(.sr-only), li, img, button, .seg)')].every((e) => inside(e) && (e.tagName !== 'BUTTON' || [...e.querySelectorAll('.truncate')].every((x) => x.scrollWidth <= x.clientWidth)))
      }), `${label}: il passo ${i + 1} non sborda`)
      if (!await p.getByRole('button', { name: 'Avanti' }).count()) break
      await next(p)
    }
    ok(await p.getByRole('button', { name: 'iPhone' }).getAttribute('aria-pressed') === 'true' && await p.getByText('Apri come app web').isVisible(), `${label}: le istruzioni sono quelle per iPhone`)
    await p.getByRole('button', { name: 'Inizia' }).click()
    ok(await guide(p).count() === 0 && await p.getByRole('button', { name: 'Accedi con Google' }).isVisible(), `${label}: alla fine si arriva all’accesso`)
    await p.reload(); await p.getByRole('button', { name: 'Accedi con Google' }).waitFor()
    ok(await guide(p).count() === 0, `${label}: riaprendo l’app la guida non torna`)
    await p.getByRole('button', { name: 'Come si gioca e come installarla' }).click(); await guide(p).waitFor()
    ok(errors.length === 0, `${label}: nessun errore in pagina ` + errors.join(' | '))
    await ctx.close()
  }

  // Android: con l'invito del browser l'installazione è un tocco
  const a = await open(b, { demo: false, guide: true, userAgent: ANDROID })
  await guide(a.page).waitFor()
  await a.page.evaluate(() => {
    const e = new Event('beforeinstallprompt', { cancelable: true })
    window.dispatchEvent(Object.assign(e, { prompt: async () => { window.prompted = true }, userChoice: Promise.resolve({ outcome: 'accepted' }) }))
  })
  for (let i = 0; i < 4; i++) await next(a.page)
  ok(await a.page.getByText('tre puntini').isVisible(), 'Android: le istruzioni sono quelle per Android')
  await a.page.waitForTimeout(450); await shot(a.page, 'guida-android')
  await a.page.getByRole('button', { name: 'Installa l’app' }).click()
  await a.page.getByText(/^Fatto!/).waitFor()
  ok(await a.page.evaluate(() => window.prompted === true), 'Android: «Installa l’app» apre la finestra del browser')
  await a.page.getByRole('button', { name: 'Computer' }).click(); await a.page.getByText('Aggiungi al Dock').waitFor()
  await a.ctx.close()

  // «Salta», e l'app già installata non mostra la guida da sola
  const s = await open(b, { demo: false, guide: true })
  await s.page.getByRole('button', { name: 'Salta' }).click()
  ok(await guide(s.page).count() === 0, '«Salta» chiude la guida')
  await s.ctx.close()
  const i = await b.newContext({ locale: 'it-IT' })
  await i.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }))
  const ip = await i.newPage(); await ip.goto(URL)
  await ip.getByRole('button', { name: 'Accedi con Google' }).waitFor()
  ok(await guide(ip).count() === 0, 'nell’app installata la guida non compare da sola')
  await ip.getByRole('button', { name: 'Come si gioca e come installarla' }).click()
  for (let n = 0; n < 3; n++) await next(ip)
  ok(await ip.getByRole('button', { name: 'Inizia' }).isVisible(), 'nell’app installata non ci sono le istruzioni per installarla')
  await i.close()

  // dalle Impostazioni
  const d = await open(b, { width: 1280, height: 800 }); await ready(d.page)
  ok(await guide(d.page).count() === 0, 'chi è già dentro non vede la guida da sola')
  await d.page.getByRole('button', { name: 'Impostazioni' }).filter({ visible: true }).first().click()
  await d.page.getByRole('button', { name: /^Info sull’app/ }).click()
  await d.page.getByRole('button', { name: /^Guida iniziale/ }).click(); await guide(d.page).waitFor()
  for (let n = 0; n < 4; n++) await next(d.page)
  await d.page.waitForTimeout(450); await shot(d.page, 'guida-computer')
  await d.page.getByRole('button', { name: 'Ho capito' }).click()
  ok(await guide(d.page).count() === 0, 'si riapre e si chiude dalle Impostazioni')
})
