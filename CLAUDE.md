# Fantavvolo: regole per chi lavora sul codice

- **Versioni**: ogni pull request che cambia qualcosa per chi usa l'app aggiunge in cima a `CHANGELOG` (`src/changelog.ts`) una voce in italiano e in inglese, e porta `package.json` e `package-lock.json` alla stessa versione (un test controlla). Le PR di Dependabot non cambiano versione.
- **Testi**: in italiano nel codice con `t('…')`; l'inglese sta in `src/i18n/en.ts` (un test controlla che non manchi nulla).
- **Handbook**: ogni pull request che aggiunge o cambia una funzionalità aggiorna anche l'handbook, la pagina che si apre dal «?» in alto (`src/components/Handbook.tsx`, inglese in `src/i18n/en.ts`).
- **Regole del gioco**: solo in `src/lib/game.ts`, funzioni pure con test in `src/lib/game.test.ts`.
- **Dati**: ogni elemento ha `id` e `updatedAt`; l'unione tra dispositivi è in `src/lib/merge.ts` (vince la modifica più recente, gli eliminati stanno in `tombstones`; i campi che più admin toccano insieme si uniscono a gruppi con `touch` e `stamps`, i bonus e malus tocco per tocco in `Score.log`).
- **Design**: Material 3; si usano le classi dei token (`bg-primary`, `text-title-large`…), mai valori scritti a mano.
- Nessun dato personale nel repository.
