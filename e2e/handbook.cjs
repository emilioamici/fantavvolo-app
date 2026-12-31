// E2E: il «?» in alto apre l'handbook con le regole della lega e lascia com'era la scheda sotto. Nella demo locale.
const { ok, open, run, ready, tab, shot } = require('./helpers.cjs')

run(async (b) => {
  for (const [label, width, height, colorScheme] of [['telefono', 390, 844, 'light'], ['telefono-piccolo', 320, 568, 'dark'], ['desktop', 1280, 800, 'light']]) {
    const { page: p, errors, ctx } = await open(b, { width, height, colorScheme }); await ready(p)
    const help = p.getByRole('button', { name: 'Come funziona l’app' })
    const book = p.getByRole('dialog', { name: 'Handbook' })
    for (const name of ['Home', 'Partite', 'Classifica', 'Rosa', 'Formazione']) {
      await tab(p, name).click(); await p.waitForTimeout(450)
      ok(await help.count() === 1 && await help.isVisible(), `${label}: il «?» c’è in «${name}»`)
    }
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${label}: la barra in alto non sborda`)
    await shot(p, `handbook-${label}-pulsante`)
    // una formazione a metà resta lì
    await p.getByRole('button', { name: /^Togli / }).first().click()
    await p.getByText('Manca 1 titolare').waitFor()
    await help.click(); await book.waitFor()
    ok(await book.getByText('Un admin mette in calendario la partita.').isVisible(), `${label}: la prima sezione è aperta`)
    await shot(p, `handbook-${label}`)
    for (const s of ['Entrare in una lega', 'Schierare la formazione', 'Come si calcolano i punti', 'Seguire partita e classifica', 'Per admin e gestori', 'Notifiche', 'Dove stanno i dati', 'Se qualcosa non va']) {
      const btn = book.getByRole('button', { name: s, exact: true })
      await btn.click(); await p.waitForTimeout(350); await btn.evaluate((e) => e.scrollIntoView())
      ok(await btn.getAttribute('aria-expanded') === 'true' && await book.evaluate((e) => [...e.querySelectorAll('*')].every((x) => x.getBoundingClientRect().right <= innerWidth + 1)), `${label}: «${s}» si apre e non sborda`)
      if (s === 'Come si calcolano i punti') { ok(await book.getByText('Ace', { exact: true }).isVisible(), `${label}: ci sono i bonus della lega`); await shot(p, `handbook-${label}-punti`) }
      if (s === 'Per admin e gestori') await shot(p, `handbook-${label}-admin`)
    }
    await book.getByRole('button', { name: 'Indietro' }).click()
    ok(await book.count() === 0 && await p.getByText('Manca 1 titolare').isVisible(), `${label}: «Indietro» torna alla formazione lasciata a metà`)
    ok(errors.length === 0, `${label}: nessun errore in pagina ` + errors.join(' | '))
    await ctx.close()
  }
  const en = await open(b, { locale: 'en-GB' }); await ready(en.page)
  await en.page.getByRole('button', { name: 'How the app works' }).click()
  await en.page.getByText('An admin adds the match to the calendar.').waitFor(); ok(true, 'in inglese l’handbook è tradotto')
})
