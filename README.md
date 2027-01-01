# 🏐 Fantavvolo

Il fantacalcio della tua squadra di pallavolo: ogni partecipante schiera i giocatori **veri** della squadra e prende i loro punti.
Web app **PWA mobile-first**; il database è **un file JSON su Google Drive**, condiviso con chi inviti.

- **Stack:** React 19 · Vite · TypeScript · Tailwind CSS · Framer Motion · `vite-plugin-pwa` (la stessa base di Clean Duo)
- **Design:** Material Design 3. I colori nascono da un solo seed: `npm run theme -- #RRGGBB` rigenera `src/theme/colors.css` (poi aggiorna i colori della barra di stato in `index.html`, `src/lib/theme.ts` e `vite.config.ts`: un test controlla i primi due)
- **Mascotte:** dedicate alla pallavolo (ragazzo, ragazza e allenatore), in `public/brand`. Per cambiarle sostituisci i file con lo stesso nome; per l'icona poi lancia `python3 scripts/gen-icons.py`

## Come si gioca
1. Chi **organizza** inserisce la rosa (ruolo e costo di ogni giocatore), i bonus e malus e le partite.
2. Ogni partecipante schiera i titolari entro il budget, sceglie un **capitano** (punti moltiplicati) e una **riserva**.
3. All'inizio della partita (o all'orario scelto) le formazioni si chiudono e diventano visibili a tutti.
4. Admin e gestori della lega segnano risultato, bonus e malus: prima della partita, dal vivo con **Partita live**, anche in più persone insieme, oppure dopo. Finita la partita controllano che risulti in campo chi ha giocato.
5. Alla fine, o in un momento successivo, un admin **chiude la partita**: i punti vanno alle squadre in base a chi hanno schierato ed entrano in classifica.

Chi crea la lega è **admin** e in *Impostazioni → Lega e partecipanti* può dare un ruolo agli altri: un altro admin fa tutto, un **gestore lega** inserisce solo risultati, bonus e malus.

**Punti di un giocatore** = bonus − malus, solo se è sceso in campo (chi gioca senza prenderne fa 0). Non ci sono voti.
**Punti della fantasquadra** = somma dei titolari, con il capitano moltiplicato (anche se i suoi punti sono negativi).

- La riserva entra al posto del primo titolare che non gioca, senza il bonus del capitano.
- Chi non schiera tiene l'ultima formazione.
- Alcuni bonus (vittoria, vittoria 3–0) si assegnano da soli dal risultato.
- Le partite chiuse prima della 1.12.0 tengono i punti di allora (con il voto o i punti base); se si riaprono, si ricalcolano con soli bonus e malus.
- Alla chiusura le regole si congelano: cambiarle dopo non tocca le partite già chiuse.
- Budget, numero di titolari, moltiplicatore e formazione per ruoli si scelgono in *Impostazioni → Regole del gioco*.

> **È un gioco tra amici, non a prova di imbroglio.** Chi è invitato ha accesso in scrittura al file: l'app nasconde le formazioni altrui fino alla chiusura e riserva la gestione a chi organizza, ma chi aprisse il file su Drive vedrebbe e potrebbe cambiare tutto.

## Sviluppo
```bash
npm install
npm run dev        # http://localhost:5173
npm test
npm run build
```
Prove nel browser (Playwright, nella demo locale e su un Drive simulato):
```bash
npm run build && npx vite preview --port 4173 &
npm install --no-save playwright@1.63.0 && npx playwright install chromium
node e2e/matchday.cjs [cartella-screenshot]   # anche guide.cjs, handbook.cjs, tabs.cjs e drive.cjs; per invite.cjs vedi le istruzioni nel file
```

## Pubblicazione
1. *Settings → Pages → Source: GitHub Actions*; a ogni push su `main` parte `.github/workflows/deploy.yml`.
2. L'app sarà su `https://<utente>.github.io/fantavvolo-app/`. Con un dominio personalizzato imposta la variabile `VITE_BASE=/`.
3. *Settings → Secrets and variables → Actions → Variables* (valori pubblici, finiscono nel JavaScript):

| Variabile | A cosa serve |
|---|---|
| `VITE_GOOGLE_CLIENT_ID` | accesso con Google (**necessaria**) |
| `VITE_GOOGLE_API_KEY`, `VITE_GOOGLE_APP_ID` | selettore di Google, per far entrare gli invitati senza Worker |
| `VITE_PUSH_URL`, `VITE_VAPID_PUBLIC_KEY` | notifiche push, accesso persistente e ingresso senza selettore ([worker/README.md](worker/README.md)) |

### Google Cloud
Meglio un progetto dedicato: nome, home page e privacy della schermata di accesso valgono per tutto il progetto.
1. Abilita **Google Drive API** e **Google Picker API**.
2. Schermata di consenso: ambito `https://www.googleapis.com/auth/drive.file` (l'app vede solo i suoi file). Pubblica l'app, altrimenti ogni partecipante va aggiunto tra gli utenti di prova.
3. Client OAuth *Applicazione web* con origini `https://<utente>.github.io` e `http://localhost:5173`.
4. Per il selettore: una chiave API limitata a Google Picker API e ai referrer del sito e di `https://docs.google.com/*` (il selettore gira lì); l'App ID è il numero del progetto.

## Inviti
*Impostazioni → Lega e partecipanti → Invita a giocare*: una o più email Google. Chi è invitato accede con quell'account Google dalla pagina iniziale e trova già la lega nella schermata di scelta («Entra in una lega» o «Crea una nuova lega») (serve il Worker; senza, entra dal link e sceglie il file). Riceve anche un'email con il link. «Invita tramite WhatsApp» apre un messaggio già scritto con link e istruzioni, anche per il gruppo della squadra, ma entra solo chi è stato invitato. Il file sta in `_duoDB/fantavvolo/fantavvolo-db.json` nel Drive di chi crea la lega.

## Versioni
Vedi [CLAUDE.md](CLAUDE.md). A ogni merge su `main` un workflow crea tag e GitHub Release dalla voce in cima a `src/changelog.ts`.
