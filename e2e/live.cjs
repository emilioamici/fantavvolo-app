// E2E: «Partita live» su un Drive simulato: l'admin nomina una gestore lega, segnano insieme e l'admin chiude la partita.
const { URL: APP, ok, open, run, ready, tab, shot } = require('./helpers.cjs')
const { FILE, drive, user, sync } = require('./fakeDrive.cjs')
const MATCH = 'g-live'

run(async (b) => {
  // la lega della demo, con due partecipanti veri e una partita iniziata da un'ora
  const { page: demo, ctx } = await open(b); await ready(demo)
  await tab(demo, 'Formazione').click()
  await demo.getByRole('button', { name: 'Schiera', exact: true }).click() // la demo si salva alla prima modifica
  drive.db = await demo.evaluate(() => JSON.parse(localStorage.getItem('fantavvolo:db')))
  await ctx.close()
  const start = Date.now() - 3600e3
  drive.db.members[0].email = 'ada@example.com'; drive.db.members[1].email = 'bea@example.com'
  drive.db.matches.push({ id: MATCH, opponent: 'Rivali', home: true, at: start, lockAt: start, by: 'm-0', updatedAt: start })
  drive.perms = ['ada@example.com', 'bea@example.com'].map((emailAddress, i) => ({ id: String(i), emailAddress, role: i ? 'writer' : 'owner' }))

  const enter = async (email, name) => {
    const { page } = await user(b, email, name)
    const errors = []; page.on('pageerror', (e) => errors.push(String(e)))
    await page.goto(`${APP}#join=${FILE}`); await ready(page)
    return { page, errors }
  }
  const { page: ada, errors: e1 } = await enter('ada@example.com', 'Ada'); const { page: bea, errors: e2 } = await enter('bea@example.com', 'Bea')
  ok(await bea.getByRole('button', { name: 'Partita live' }).count() === 0, 'chi non ha un ruolo non può segnare')

  await ada.getByRole('button', { name: 'Impostazioni' }).filter({ visible: true }).first().click()
  await ada.getByRole('button', { name: /^Lega e partecipanti/ }).click()
  const row = ada.getByRole('listitem').filter({ hasText: 'Muro di Gomma' })
  await row.getByRole('button', { name: 'Dai un ruolo' }).click()
  await ada.getByRole('radio', { name: /^Gestore lega/ }).click(); await ada.waitForTimeout(400); await shot(ada, 'ruolo')
  await ada.getByRole('button', { name: 'Salva' }).click()
  await ada.waitForTimeout(1500); await sync(bea)
  ok(drive.db.members[1].manager === true && !drive.db.members[1].admin, 'l’admin nomina una gestore lega')
  await tab(bea, 'Partite').click()
  ok(await bea.getByRole('button', { name: 'Partita', exact: true }).count() === 0, 'la gestore non aggiunge partite')
  await tab(bea, 'Home').click()

  await tab(ada, 'Home').click()
  await ada.waitForTimeout(400); await shot(ada, 'home-in-corso')
  for (const p of [ada, bea]) { await p.getByRole('button', { name: 'Partita live' }).click(); await p.getByRole('button', { name: /^Tommaso Riva/ }).click() }
  await ada.waitForTimeout(1500)
  // lo stesso giocatore, nello stesso istante, da due telefoni
  await Promise.all([ada, bea].map((p) => p.getByRole('button', { name: /^Ace \+3/ }).click()))
  await bea.getByRole('button', { name: /^Battuta sbagliata/ }).click()
  const tile = (p) => p.getByRole('button', { name: /^Tommaso Riva, 5$/ }) // due ace +6, battuta −1
  await Promise.all([ada, bea].map((p) => tile(p).waitFor({ timeout: 25000 }).then(() => true, () => false))).then((r) => ok(r.every(Boolean), 'i tocchi contemporanei di admin e gestore si sommano su entrambi i telefoni'))
  await shot(ada, 'partita-live')
  await ada.getByRole('dialog').getByText('Ultimi inserimenti').scrollIntoViewIfNeeded(); await ada.waitForTimeout(300); await shot(ada, 'partita-live-ultimi')

  await ada.getByRole('button', { name: 'Togli l’ultimo' }).click()
  ok(await bea.getByRole('button', { name: /^Tommaso Riva, 6$/ }).waitFor({ timeout: 25000 }).then(() => true, () => false), 'un tocco tolto da una sparisce anche all’altra')

  ok(await bea.getByText(/un admin chiude la partita/).count() === 1 && await bea.getByRole('button', { name: 'Chiudi la partita' }).count() === 0, 'la gestore non può chiudere la partita')
  await shot(bea, 'live-gestore')

  // Bea non manda più nulla; Ada mette il risultato e chiude
  const close = ada.getByRole('button', { name: 'Chiudi la partita' })
  ok(await close.isDisabled(), 'senza risultato non si chiude')
  for (let i = 0; i < 3; i++) await ada.getByRole('button', { name: 'Più: Avvolo Volley' }).click()
  // un compagno che ha giocato senza bonus né malus lo spunta la gestore, dal suo telefono
  await bea.getByRole('button', { name: 'Controlla chi ha giocato' }).click()
  await bea.getByRole('checkbox', { name: 'Davide Conti ha giocato' }).click()
  await bea.waitForTimeout(300); await shot(bea, 'punteggi-gestore')
  // due ace +6, vittoria +2, 3–0 +1; a Davide solo vittoria e 3–0
  ok(await ada.getByRole('button', { name: /^Tommaso Riva, 9$/ }).count() === 1, 'i punti sono solo bonus e malus')
  ok(await ada.getByRole('button', { name: /^Davide Conti, 3$/ }).waitFor({ timeout: 25000 }).then(() => true, () => false), 'chi ha giocato, segnato dalla gestore, arriva all’admin')
  await close.click(); await ada.getByRole('alertdialog').getByText(/scesi in campo: 2 su 12/).waitFor()
  await ada.waitForTimeout(300); await shot(ada, 'chiusura')
  await ada.getByRole('alertdialog').getByRole('button', { name: 'Chiudi la partita' }).click()
  await ada.getByText('Classifica della giornata').waitFor(); await ada.waitForTimeout(400); await shot(ada, 'partita-chiusa')
  ok(await bea.getByText('La partita è stata chiusa').waitFor({ timeout: 25000 }).then(() => true, () => false), 'chi stava ancora segnando vede che è chiusa')
  const m = drive.db.matches.find((x) => x.id === MATCH)
  ok(!!m.publishedAt && m.us === 3 && m.them === 0, 'la partita è chiusa su Drive con il risultato')
  await ada.getByRole('dialog').getByRole('button', { name: 'Chiudi', exact: true }).click()
  await tab(ada, 'Classifica').click()
  ok(await ada.getByText('Dopo 5 giornate').waitFor().then(() => true, () => false), 'i punti entrano in classifica')
  ok(!e1.length && !e2.length, 'nessun errore in pagina ' + [...e1, ...e2].join(' | '))
})
