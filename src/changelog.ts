/**
 * Novità dell'app, dalla più recente. La versione dell'app è quella della voce in cima (`APP_VERSION`) e coincide con package.json.
 * Il file non importa nulla dall'app: lo legge anche `scripts/release-notes.mjs` (GitHub Release) con Node.
 */
export interface ChangeEntry {
  version: string
  /** AAAA-MM-GG */
  date?: string
  title: { it: string; en: string }
  items: Array<{ it: string; en: string }>
}

export const CHANGELOG: ChangeEntry[] = [
  {
    version: '1.12.0', date: '2027-01-01',
    title: { it: 'Solo bonus e malus', en: 'Bonuses and penalties only' },
    items: [
      { it: 'Niente più voti: i punti di un giocatore sono solo i suoi bonus, meno i malus. Chi gioca senza prenderne fa 0.', en: 'No more grades: a player’s points are just their bonuses, minus their penalties. Playing without any scores 0.' },
      { it: 'Per chiudere la partita bastano il risultato e chi ha giocato.', en: 'To close a match you only need the result and who played.' },
      { it: 'Le partite già chiuse restano com’erano. Se un admin ne riapre una, i punti si ricalcolano con soli bonus e malus.', en: 'Matches already closed stay as they were. If an admin reopens one, its points are recalculated from bonuses and penalties only.' },
    ],
  },
  {
    version: '1.11.0', date: '2026-12-31',
    title: { it: 'Il voto dopo la partita', en: 'Grades after the match' },
    items: [
      { it: 'I punti di un giocatore ora sono il voto della partita più bonus e malus: i punti base non contano più. Le partite già chiuse restano com’erano.', en: 'A player’s points are now their grade for the match plus bonuses and penalties: base points no longer count. Matches already closed stay as they were.' },
      { it: 'Dopo la partita admin e gestori danno un voto da 1 a 10, con i mezzi punti, a chi ha giocato. Senza tutti i voti la partita non si chiude.', en: 'After the match, admins and managers give everyone who played a grade from 1 to 10, in half points. The match can’t be closed until every grade is in.' },
      { it: 'Bonus e malus si possono segnare anche prima della partita: apri la partita e tocca «Bonus e malus».', en: 'Bonuses and penalties can also be entered before the match: open the match and tap “Bonuses and penalties”.' },
    ],
  },
  {
    version: '1.10.0', date: '2026-12-31',
    title: { it: 'Handbook', en: 'Handbook' },
    items: [
      { it: 'Tocca il punto di domanda in alto per aprire l’handbook: spiega come si gioca, come si calcolano i punti e cosa fanno admin e gestori.', en: 'Tap the question mark at the top to open the handbook: it explains how to play, how points are worked out and what admins and managers do.' },
      { it: 'Crediti, titolari, capitano, bonus e malus che leggi lì sono quelli della tua lega.', en: 'The credits, starters, captain, bonuses and penalties shown there are the ones in your league.' },
    ],
  },
  {
    version: '1.9.0', date: '2026-12-31',
    title: { it: 'Admin e gestore lega', en: 'Admin and league manager' },
    items: [
      { it: 'Nuovo ruolo «Gestore lega»: inserisce solo risultati, bonus e malus, anche in Partita live. L’admin fa tutto, compreso chiudere le partite.', en: 'New “League manager” role: they only enter results, bonuses and penalties, including in Live match. Admins do everything, including closing matches.' },
      { it: 'Il ruolo si sceglie in Impostazioni → Lega e partecipanti, con «Dai un ruolo» o dalla matita. Chi era già admin lo resta.', en: 'Choose the role in Settings → League and participants, with “Give a role” or the pencil. Existing admins stay admins.' },
    ],
  },
  {
    version: '1.8.0', date: '2026-12-31',
    title: { it: 'Inviti su WhatsApp', en: 'Invitations on WhatsApp' },
    items: [
      { it: 'In Impostazioni → Lega e partecipanti c’è «Invita tramite WhatsApp»: apre un messaggio già scritto con il link della lega e le istruzioni per entrare.', en: 'In Settings → League and participants there’s “Invite via WhatsApp”: it opens a ready-made message with the league link and how to join.' },
    ],
  },
  {
    version: '1.7.0', date: '2026-12-31',
    title: { it: 'Mascotte in ancora più contesti', en: 'Mascots in even more places' },
    items: [
      { it: 'Le mascotte ora compaiono anche quando la lega è vuota o sei ancora l’unico partecipante, nella preparazione della lega, nella Partita live e alla sua chiusura.', en: 'Mascots now also appear when the league is empty or you’re still the only participant, during league setup, in Live match and when it’s closed.' },
      { it: 'Aggiunte anche agli inviti, alla ricerca della lega, alla sessione scaduta, alla sincronizzazione Drive, nella guida iniziale e negli stati vuoti di formazione e partecipanti.', en: 'Also added to invitations, league search, expired session, Drive sync, the getting started guide, and empty lineup and participant states.' },
    ],
  },
  {
    version: '1.6.0', date: '2026-12-31',
    title: { it: 'Partita live e più admin', en: 'Live match and more admins' },
    items: [
      { it: 'Partita live: durante la partita gli admin toccano un giocatore e il bonus o malus da assegnargli. L’ultimo tocco si toglie subito, e tutti vedono i punti provvisori.', en: 'Live match: during the match, admins tap a player and the bonus or penalty to give them. The last tap can be undone right away, and everyone sees the provisional points.' },
      { it: 'Più admin possono segnare insieme, anche sullo stesso giocatore, senza cancellarsi a vicenda.', en: 'Several admins can score together, even on the same player, without overwriting each other.' },
      { it: 'In Impostazioni → Lega e partecipanti un admin può nominarne altri con «Nomina admin».', en: 'In Settings → League and participants, an admin can appoint others with “Make admin”.' },
      { it: '«Pubblica la giornata» ora è «Chiudi la partita»: alla fine, o quando vuoi, i punti vanno alle squadre in base a chi hanno schierato.', en: '“Publish the round” is now “Close the match”: at the end, or whenever you like, points go to the teams based on who they picked.' },
    ],
  },
  {
    version: '1.5.0', date: '2026-12-31',
    title: { it: 'Guida iniziale', en: 'Getting started guide' },
    items: [
      { it: 'Alla prima apertura una breve guida spiega come si gioca e come entrare in una lega.', en: 'The first time you open the app, a short guide explains how to play and how to join a league.' },
      { it: 'La guida mostra come aggiungere Fantavvolo alla schermata Home su iPhone, Android e computer. Dove il browser lo permette basta un tocco.', en: 'The guide shows how to add Fantavvolo to your Home Screen on iPhone, Android and computer. Where the browser allows it, one tap is enough.' },
      { it: 'La ritrovi quando vuoi in Impostazioni → Info sull’app → Guida iniziale.', en: 'You can reopen it any time from Settings → About the app → Getting started guide.' },
    ],
  },
  {
    version: '1.4.0', date: '2026-12-31',
    title: { it: 'Mascotte per ogni momento', en: 'Mascots for every moment' },
    items: [
      { it: 'Nuove mascotte dedicate ai risultati e ai momenti della giornata: vittoria, sconfitta (in casa e fuori), muro, fischietto dell’allenatore e notifiche.', en: 'New mascots for results and matchday moments: win, loss (home and away), block, coach’s whistle and notifications.' },
      { it: 'Le trovi in Home, Partite, dettaglio partita, inserimento punteggi e Notifiche, scelte automaticamente in base al risultato.', en: 'You’ll find them on Home, Matches, match details, score entry and Notifications, picked automatically from the result.' },
    ],
  },
  {
    version: '1.3.0', date: '2026-12-31',
    title: { it: 'Scegli la tua lega', en: 'Choose your league' },
    items: [
      { it: 'Dopo l’accesso scegli tu: entrare in una lega in cui sei già stato aggiunto, trovata in automatico, o crearne una nuova.', en: 'After signing in you choose: join a league you’ve already been added to, found automatically, or create a new one.' },
      { it: 'Ogni lega compare con il suo nome, la squadra e quanti partecipano.', en: 'Each league is shown with its name, team and number of participants.' },
    ],
  },
  {
    version: '1.2.0', date: '2026-12-31',
    title: { it: 'Nuove pose e logo della fantasquadra', en: 'New poses and fantasy team logo' },
    items: [
      { it: 'Nuove pose delle mascotte della pallavolo (schiacciata, battuta, bagher e trofeo) distribuite in Home, Formazione, Partite, Classifica, Rosa e Aspetto.', en: 'New volleyball mascot poses (spike, serve, dig and trophy) placed across Home, Lineup, Matches, Table, Roster and Appearance.' },
      { it: 'In alto ora compare il logo della tua fantasquadra (o l’iniziale del nome della squadra se manca), toccabile per modificarlo.', en: 'The header now shows your fantasy team logo (or the initial of your team name if missing), which you can tap to edit.' },
      { it: 'Puoi caricare il logo della tua fantasquadra quando crei una lega oppure dalla scheda partecipante.', en: 'You can upload your fantasy team logo when creating a league or from the participant sheet.' },
    ],
  },
  {
    version: '1.1.3', date: '2026-12-31',
    title: { it: 'LinkedIn e GitHub nelle info', en: 'LinkedIn and GitHub in the app info' },
    items: [
      { it: 'In Impostazioni → Info sull’app trovi i link a LinkedIn e GitHub di chi ha creato l’app; GitHub prende il posto di Instagram.', en: 'Settings → About the app now links to the creator’s LinkedIn and GitHub; GitHub replaces Instagram.' },
    ],
  },
  {
    version: '1.1.2', date: '2026-12-31',
    title: { it: 'Inviti senza link', en: 'Invitations without the link' },
    items: [
      { it: 'Chi inviti accede con Google e trova già la lega, anche senza aprire il link. Se il server non risponde, l’app te lo dice e puoi riprovare.', en: 'People you invite sign in with Google and find the league already there, even without opening the link. If the server doesn’t respond, the app tells you and you can retry.' },
      { it: 'Chi accede subito dopo l’invito non compare più due volte tra i partecipanti.', en: 'People who sign in right after being invited no longer appear twice among the participants.' },
    ],
  },
  {
    version: '1.1.0', date: '2026-12-31',
    title: { it: 'Mascotte della pallavolo', en: 'Volleyball mascots' },
    items: [
      { it: 'Nuove mascotte dedicate alla pallavolo (ragazzo, ragazza e allenatore) e nuova icona dell’app.', en: 'New volleyball mascots (boy, girl and coach) and a refreshed app icon.' },
      { it: 'Ora puoi assegnare una mascotte ragazzo o ragazza (o solo la maglia) a ogni giocatore della rosa.', en: 'You can now assign a boy or girl mascot (or just the jersey) to each player on the roster.' },
    ],
  },
  {
    version: '1.0.1', date: '2026-12-31',
    title: { it: 'Manutenzione', en: 'Maintenance' },
    items: [
      { it: 'Aggiornati il carattere e la libreria grafica: l’aspetto resta lo stesso. Serve un browser recente (Safari 16.4, Chrome 111 o Firefox 128 in su).', en: 'Updated the font and the styling library: the look stays the same. A recent browser is needed (Safari 16.4, Chrome 111 or Firefox 128 and later).' },
    ],
  },
  {
    version: '1.0.0', date: '2026-12-31',
    title: { it: 'Fischio d’inizio', en: 'First whistle' },
    items: [
      { it: 'Schiera la formazione con i crediti, scegli capitano e riserva, e segui la classifica giornata per giornata.', en: 'Pick your lineup with credits, choose a captain and a reserve, and follow the table round by round.' },
      { it: 'Punti base per ogni giocatore, bonus e malus che decidete voi.', en: 'Base points for every player, with bonuses and penalties you decide.' },
      { it: 'Notifiche per partite, punteggi e formazione in scadenza; dati nel Google Drive di chi crea la lega.', en: 'Notifications for matches, scores and closing lineups; data in the Google Drive of whoever creates the league.' },
    ],
  },
]

export const APP_VERSION = CHANGELOG[0].version

/** Confronta due versioni `x.y.z`: negativo se a < b. */
export function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map(Number), pb = b.split('.').map(Number)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) { const d = (pa[i] ?? 0) - (pb[i] ?? 0); if (d) return d }
  return 0
}

/** Le voci più nuove di `seen` (dalla più recente), al massimo `max`. */
export const entriesSince = (seen: string, max = 5): ChangeEntry[] => CHANGELOG.filter((e) => compareVersions(e.version, seen) > 0).slice(0, max)

/** Cosa mostrare all'apertura: niente per chi installa ora; le novità dall'ultima versione vista per gli altri. */
export const pendingNews = (seen: string | null): ChangeEntry[] => (seen ? entriesSince(seen) : [])

/** Testo (Markdown) della GitHub Release di una versione, in italiano e inglese; null se la versione non c'è. */
export function releaseNotes(version: string): string | null {
  const e = CHANGELOG.find((x) => x.version === version)
  if (!e) return null
  const list = (k: 'it' | 'en') => e.items.map((i) => `- ${i[k]}`).join('\n')
  return [`## ${e.title.it}`, '', list('it'), '', `### English — ${e.title.en}`, '', list('en'), ''].join('\n')
}
