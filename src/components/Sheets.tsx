import { useUi } from '../store/UiContext'
import { MatchEditSheet, MatchSheet } from './MatchSheets'
import { LiveSheet, ScoresSheet } from './ScoreSheets'
import { MemberEditSheet, MemberSheet, PlayerEditSheet, PlayerSheet, RuleEditSheet } from './EditSheets'

/** Il foglio aperto: `key` fa ripartire i moduli da zero a ogni apertura. */
export function Sheets() {
  const { sheet, openSheet } = useUi()
  const close = () => openSheet(null)
  const p = (kind: NonNullable<typeof sheet>['kind']) => ({ open: sheet?.kind === kind, id: sheet?.kind === kind ? sheet.id : undefined, onClose: close })
  return (
    <>
      <MatchSheet {...p('match')} />
      <MatchEditSheet {...p('matchEdit')} />
      <ScoresSheet {...p('scores')} />
      <LiveSheet {...p('live')} />
      <PlayerSheet {...p('player')} />
      <PlayerEditSheet {...p('playerEdit')} />
      <RuleEditSheet {...p('ruleEdit')} />
      <MemberSheet {...p('member')} />
      <MemberEditSheet {...p('memberEdit')} />
    </>
  )
}
