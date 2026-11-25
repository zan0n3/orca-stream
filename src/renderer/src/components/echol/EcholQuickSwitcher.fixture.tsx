import { defineFixture } from '../../component-fixtures/component-fixture'
import { stubBots } from '../../component-fixtures/fixture-bots'
import type { Bot } from '../../../../shared/bot-types'
import { EcholQuickSwitcher } from './EcholQuickSwitcher'

const bot = (id: string, name: string): Bot => ({
  id,
  name,
  hostId: 'local',
  folder: id,
  folderWorkspaceId: `fw-${id}`,
  agent: 'claude',
  avatar: null,
  paused: false,
  notifications: { needsPermission: true, taskComplete: true, couldNotFinish: true },
  members: [],
  slack: null,
  linear: null,
  github: null,
  chatSessionId: `${id}-chat`,
  createdAt: 0,
  updatedAt: 0
})

export const browsing = defineFixture({
  width: 720,
  setup: () => stubBots([bot('a', 'Release reviewer'), bot('b', 'Support triage')]),
  render: () => <EcholQuickSwitcher open onOpenChange={() => {}} onCreateChannel={() => {}} />
})

export const typing = defineFixture({
  width: 720,
  setup: () => stubBots([bot('a', 'Release reviewer'), bot('b', 'Support triage')]),
  render: () => <EcholQuickSwitcher open onOpenChange={() => {}} onCreateChannel={() => {}} />,
  interact: async () => {
    const input = document.querySelector<HTMLInputElement>('[cmdk-input]')
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
    if (input && setValue) {
      setValue.call(input, 're')
      input.dispatchEvent(new Event('input', { bubbles: true }))
    }
    await new Promise((resolve) => requestAnimationFrame(resolve))
  }
})
