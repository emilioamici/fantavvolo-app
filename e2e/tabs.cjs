// E2E: prima pagina, navigazione (barra, rail, drawer) e sezioni delle Impostazioni, nella demo locale.
const { ok, open, run, ready, tab, shot } = require('./helpers.cjs')
const PAGES = [['Home', /^Ciao .+!/], ['Formazione', 'Formazione'], ['Partite', 'Partite'], ['Classifica', 'Classifica'], ['Rosa', 'Rosa e regole']]

run(async (b) => {
  const g = await open(b, { demo: false })
  await g.page.getByRole('button', { name: 'Accedi con Google' }).waitFor()
  await shot(g.page, 'gate')
  await g.page.getByRole('button', { name: /^Prova senza accedere/ }).click(); await ready(g.page)
  ok(true, 'dalla prima pagina si entra nella demo')
  await g.ctx.close()

  for (const [label, width, height, colorScheme] of [['telefono', 390, 844, 'light'], ['telefono-scuro', 390, 844, 'dark'], ['tablet', 744, 1000, 'light'], ['desktop', 1280, 800, 'light']]) {
    const { page: p, errors, ctx } = await open(b, { width, height, colorScheme }); await ready(p)
    for (const [name, heading] of PAGES) {
      await tab(p, name).click()
      await p.getByRole('heading', { level: 1, name: heading }).waitFor({ timeout: 5000 }).catch(() => {})
      ok(await p.getByRole('heading', { level: 1, name: heading }).count() === 1 && await tab(p, name).getAttribute('aria-current') === 'page', `${label}: «${name}» apre la sua pagina`)
      ok(await p.evaluate(() => document.querySelector('main > div').scrollWidth <= document.querySelector('main > div').clientWidth), `${label}: «${name}» non sborda`)
      await p.waitForTimeout(350); await shot(p, `${label}-${name.toLowerCase()}`)
    }
    await p.getByRole('button', { name: 'Impostazioni' }).filter({ visible: true }).first().click()
    await p.getByRole('heading', { level: 1, name: 'Impostazioni' }).waitFor()
    for (const s of ['Aspetto', 'Lega e partecipanti', 'Regole del gioco', 'Notifiche', 'Sincronizzazione e account', 'Dati', 'Info sull’app']) {
      const btn = p.getByRole('button', { name: new RegExp('^' + s), expanded: false })
      ok(await btn.count() === 1, `${label}: in Impostazioni c’è «${s}»`)
      if (s !== 'Dati') await btn.click()
    }
    await p.waitForTimeout(400); await shot(p, `${label}-impostazioni`)
    ok(errors.length === 0, `${label}: nessun errore in pagina ` + errors.join(' | '))
    await ctx.close()
  }
  const en = await open(b, { locale: 'en-GB' }); await ready(en.page)
  await tab(en.page, 'Table').click(); await en.page.getByRole('heading', { level: 1, name: 'Table' }).waitFor(); ok(true, 'in inglese le schede sono tradotte')
})
