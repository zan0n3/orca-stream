import { defineFixture } from '../../component-fixtures/component-fixture'
import { useAppStore } from '@/store'
import { BOT_MASCOT_URLS } from '../bots/bot-mascots'
import { EcholOwnerProfileDialog } from './EcholOwnerProfileDialog'

function withOwner(owner: { name?: string; avatar?: string }): () => void {
  return () =>
    useAppStore.setState((state) => ({
      settings: state.settings && { ...state.settings, echolOwner: owner }
    }))
}

/** No profile yet: the initial and "You". */
export const empty = defineFixture({
  width: 560,
  setup: withOwner({}),
  render: () => <EcholOwnerProfileDialog open onOpenChange={() => {}} />
})

/** A saved name and picture. */
export const withPicture = defineFixture({
  width: 560,
  setup: withOwner({ name: 'Ada Lovelace', avatar: BOT_MASCOT_URLS.K2 }),
  render: () => <EcholOwnerProfileDialog open onOpenChange={() => {}} />
})
