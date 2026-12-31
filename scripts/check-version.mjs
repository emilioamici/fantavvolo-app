// Controllo della versione nelle pull request (vedi .github/workflows/version-check.yml e CLAUDE.md).
// Uso: node --experimental-strip-types scripts/check-version.mjs origin/main
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { APP_VERSION, compareVersions } from '../src/changelog.ts'

const base = process.argv[2] ?? 'origin/main'
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' })
const pkg = JSON.parse(readFileSync('package.json', 'utf8')).version
const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'))
const old = JSON.parse(git('show', `${base}:package.json`)).version
// ciò che arriva a chi usa l'app; test, documentazione e workflow non chiedono una versione nuova
const visible = git('diff', '--name-only', `${base}...HEAD`).split('\n').filter((f) => /^(src|public)\/|^index\.html$/.test(f) && !/\.test\.tsx?$/.test(f))

const errors = []
if (lock.version !== pkg || lock.packages[''].version !== pkg) errors.push(`package-lock.json non coincide con package.json (${pkg})`)
if (APP_VERSION !== pkg) errors.push(`La prima voce di src/changelog.ts (${APP_VERSION}) non coincide con package.json (${pkg})`)
if (visible.length && compareVersions(pkg, old) <= 0) errors.push(`L'app è cambiata (${visible.slice(0, 3).join(', ')}…): la versione ${pkg} deve essere maggiore di quella su main (${old}), con la sua voce in src/changelog.ts`)
errors.forEach((e) => console.log(`::error::${e}`))
if (errors.length) process.exit(1)
console.log(`Versione ${pkg}: a posto (${visible.length} file dell'app cambiati)`)
