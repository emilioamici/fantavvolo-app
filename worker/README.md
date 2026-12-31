# Server delle notifiche e dell'accesso persistente (Cloudflare Worker)

Piccolo server gratuito, lo stesso di Clean Duo senza automazioni. È **facoltativo** e dà quattro cose che un sito statico non può fare:

1. **Notifiche push con l'app chiusa**: partite, punteggi, nuovi partecipanti e promemoria della formazione.
2. **Accesso persistente**: la sessione Google si rinnova da sola invece di scadere ogni ora.
3. **Ponte**: chi è invitato entra accedendo con Google, senza il selettore di file (che su iPhone spesso non funziona).
4. **Email d'invito**: chi è invitato riceve un'email con la grafica dell'app, il logo della lega, il link e le istruzioni (serve anche Resend).

Senza server l'app funziona lo stesso: notifiche solo con l'app aperta, accesso da rifare ogni ora, primo ingresso dal selettore di Google.

## Come funziona
- **Push**: chi fa una modifica dice al server a chi mandare l'avviso, dopo che i dati sono arrivati su Drive. Il messaggio è cifrato fino al dispositivo (RFC 8291).
- **Promemoria**: ogni dispositivo comunica quando avvisarsi (al massimo 20 voci, fino a 10 giorni); un cron ogni 5 minuti invia quelli scaduti.
- **Ponte**: chi crea la lega la registra (`/league/register`), e il Worker conserva **cifrato** il suo token di rinnovo. Gli account con cui il file è condiviso su Drive leggono e scrivono da lì (`/league/mine`, `/db/read`, `/db/write`). L'autorizzazione è solo la condivisione su Drive, ricontrollata a ogni chiamata. Il contenuto transita e non viene salvato.

## Installazione (una volta sola)
Servono un account Cloudflare gratuito e Node 20 o successivo.

```bash
node worker/scripts/generate-vapid.mjs         # VAPID_PUBLIC_KEY e VAPID_PRIVATE_KEY
node worker/scripts/generate-session-key.mjs   # SESSION_KEY
cd worker
cp wrangler.example.toml wrangler.toml         # ignorato da Git
npx wrangler login
npx wrangler kv namespace create SUBS          # incolla l'id in wrangler.toml
```

In `wrangler.toml` imposta `ALLOWED_ORIGINS` (solo l'origine, senza percorso né `/` finale: `https://<utente>.github.io`) e `GOOGLE_CLIENT_ID`. Poi:

```bash
npx wrangler secret put VAPID_PUBLIC_KEY
npx wrangler secret put VAPID_PRIVATE_KEY
npx wrangler secret put GOOGLE_CLIENT_SECRET
npx wrangler secret put SESSION_KEY
npx wrangler deploy
```

`…/health` deve rispondere `{"ok":true,"auth":true,"bridge":true,"mail":false}` (`mail` diventa `true` con le email d'invito). Chiavi private e client secret non vanno mai nel repository né in chat.

**Google Cloud**: nel client OAuth aggiungi l'URI di reindirizzamento `https://<indirizzo del Worker>/auth/callback` e pubblica l'app (*Google Auth Platform → Pubblico → Pubblica app*): in *Testing* i token scadono dopo 7 giorni. Il Client ID del Worker deve essere lo stesso di `VITE_GOOGLE_CLIENT_ID`.

## Email d'invito (facoltative)
Senza questa parte chi è invitato riceve l'avviso di Google Drive, solo testo.
1. Crea un account su [Resend](https://resend.com) (piano gratuito: 100 email al giorno) e aggiungi il dominio da cui spedire. Resend mostra i record DNS da inserire: aggiungili senza toccare gli altri.
2. Crea una chiave API con il solo permesso di invio e salvala con `npx wrangler secret put RESEND_API_KEY`.
3. In `wrangler.toml`, sotto `[vars]`, imposta `MAIL_FROM = "Fantavvolo <inviti@tuo-dominio>"` e lancia `npx wrangler deploy`.

Può spedire solo chi possiede il file della lega, e solo agli indirizzi con cui è condiviso: al massimo 50 email al giorno, 3 allo stesso indirizzo.

## Collegare l'app
In GitHub, *Settings → Secrets and variables → Actions → Variables*: `VITE_PUSH_URL` (indirizzo del Worker, senza `/` finale) e `VITE_VAPID_PUBLIC_KEY`. Poi rilancia il deploy.

Chi ha creato la lega deve aprire l'app una volta con l'accesso persistente: da lì in poi gli invitati entrano senza selettore.

## Attivare le notifiche
*Impostazioni → Notifiche → Attiva notifiche*, su ogni dispositivo. Su iPhone servono iOS 16.4 o successivo e l'app **aggiunta alla schermata Home**.

## Limiti del piano gratuito
KV ammette 1.000 scritture e 1.000 `list` al giorno: i promemoria si riscrivono solo quando cambiano, e il cron legge una sola chiave finché non c'è nulla da inviare.

Per revocare tutto: <https://myaccount.google.com/permissions>.
