// @vitest-environment happy-dom
import '@testing-library/jest-dom/vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { TooltipProvider } from '@/components/ui/tooltip'
import type { TwitchChatMessage } from '../../../../shared/twitch-chat-types'
import type { TwitchModState } from '../../../../shared/twitch-chat-moderation'
import { TwitchModProvider } from './TwitchModProvider'
import { TwitchModToolbar } from './TwitchModToolbar'
import {
  TwitchModChatterName,
  TwitchModMessageActions,
  TwitchModMessageAuthor
} from './TwitchModMessageActions'

vi.mock('@/i18n/i18n', () => ({
  translate: (_key: string, fallback: string, args?: Record<string, unknown>) =>
    fallback.replace(/{{(\w+)}}/g, (_, key: string) => String(args?.[key]))
}))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const modState: TwitchModState = {
  modes: {
    slowModeSeconds: 30,
    followerModeMinutes: null,
    emoteMode: true,
    subscriberMode: false,
    uniqueChatMode: false
  },
  shieldActive: false,
  blockedTerms: [{ id: 't1', text: 'spoiler' }],
  needsReauth: false
}

const message = (login: string, text: string): TwitchChatMessage => ({
  id: `${login}-1`,
  login,
  displayName: login,
  text,
  isAction: false,
  sentAt: 1,
  color: null
})

let moderate: ReturnType<typeof vi.fn>

beforeEach(() => {
  moderate = vi.fn(async () => ({ ok: true, message: 'Done.' }))
  Object.assign(window, {
    api: {
      twitchChat: {
        getAuthState: async () => ({ state: 'signed-in', login: 'streamer' }),
        onAuthChanged: () => () => {},
        getSnapshot: async () => ({
          revision: 1,
          channel: 'streamer',
          status: 'connected',
          messages: [message('troll', 'buy followers')]
        }),
        onChanged: () => () => {},
        getModState: async () => modState,
        moderate
      }
    }
  })
})
afterEach(cleanup)

function desk() {
  return render(
    <TooltipProvider>
      <TwitchModProvider>
        <TwitchModToolbar />
        <div className="group relative">
          <TwitchModMessageActions message={message('troll', 'buy followers')} />
        </div>
        <TwitchModMessageActions message={message('streamer', 'welcome')} />
        <TwitchModChatterName login="troll" />
      </TwitchModProvider>
    </TooltipProvider>
  )
}

it('shows the channel’s chat modes once signed in', async () => {
  desk()
  const emote = await screen.findByRole('button', { name: 'Emote only' })
  await waitFor(() => expect(emote).toHaveAttribute('aria-pressed', 'true'))
  expect(screen.getByRole('button', { name: 'Blocked terms (1)' })).toBeEnabled()
})

it('runs quick actions on other people’s messages only', async () => {
  desk()
  const remove = await screen.findByRole('button', { name: 'Delete message' })
  // Why await each: buttons stay disabled until Twitch answers, so a double click cannot double-act.
  await act(async () => {
    fireEvent.click(remove)
  })
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Time out for 10 minutes' }))
  })
  expect(moderate).toHaveBeenCalledWith({ type: 'delete-message', messageId: 'troll-1' })
  expect(moderate).toHaveBeenCalledWith({ type: 'timeout', login: 'troll', seconds: 600 })
  // Why one: the streamer's own message gets no actions.
  expect(screen.getAllByRole('button', { name: 'More mod actions' })).toHaveLength(1)
})

it('turns a chat mode off from the toolbar', async () => {
  desk()
  const emote = await screen.findByRole('button', { name: 'Emote only' })
  await waitFor(() => expect(emote).toBeEnabled())
  fireEvent.click(emote)
  expect(moderate).toHaveBeenCalledWith({
    type: 'chat-settings',
    settings: { emoteMode: false }
  })
})

it('confirms before clearing chat', async () => {
  desk()
  fireEvent.click(await screen.findByRole('button', { name: 'Clear chat' }))
  expect(moderate).not.toHaveBeenCalled()
  const dialog = await screen.findByRole('dialog')
  await act(async () => {
    fireEvent.click(
      [...dialog.querySelectorAll('button')].find((b) => b.textContent === 'Clear chat')!
    )
  })
  expect(moderate).toHaveBeenCalledWith({ type: 'clear-chat' })
})

it('opens the user card from a chatter name and bans from it', async () => {
  desk()
  fireEvent.click(await screen.findByRole('button', { name: 'troll' }))
  expect(await screen.findByText('buy followers')).toBeInTheDocument()
  fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'spam' } })
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Ban troll' }))
  })
  expect(moderate).toHaveBeenCalledWith({ type: 'ban', login: 'troll', reason: 'spam' })
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
})

it('opens the user card from a message author and times them out', async () => {
  render(
    <TooltipProvider>
      <TwitchModProvider>
        <TwitchModMessageAuthor
          message={{ ...message('troll', 'buy followers'), displayName: 'Troll' }}
        />
        <TwitchModMessageAuthor message={message('streamer', 'welcome')} />
      </TwitchModProvider>
    </TooltipProvider>
  )
  expect(screen.queryByRole('button', { name: 'streamer' })).not.toBeInTheDocument()
  fireEvent.click(await screen.findByRole('button', { name: 'Troll' }))
  await act(async () => {
    fireEvent.click(await screen.findByRole('button', { name: '10m' }))
  })
  expect(moderate).toHaveBeenCalledWith(
    expect.objectContaining({ type: 'timeout', login: 'troll', seconds: 600 })
  )
})

it('renders no mod controls while signed out', async () => {
  window.api.twitchChat.getAuthState = async () => ({ state: 'signed-out', error: null })
  desk()
  await act(async () => {})
  expect(screen.queryByRole('button', { name: 'Clear chat' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'troll' })).not.toBeInTheDocument()
})
