// Where Echol's search reads: each room's recent posts (`bots.groups.read`), and the members' own
// replies from the session search index when the owner turned it on. Bot replies live in member
// chats, not in room posts, so only the index finds their words.
import { callBotRpc } from '@/lib/bot-hosts'
import { useAppStore } from '@/store'
import { selectFolderWorkspaces } from '@/store/workspaces/catalog/workspace-record-fields'
import {
  botGroupRoomMembers,
  findBotGroupRoomOfSession,
  type BotGroup,
  type BotGroupMessage
} from '../../../../shared/bots/bot-group'
import type { Bot } from '../../../../shared/bot-types'
import { SESSION_SEARCH_LIMIT_MAX } from '../../../../shared/ai-vault/search/ai-vault-search-limit'
import { AI_VAULT_SCOPE_PATHS_MAX_COUNT } from '../../../../shared/ai-vault/contracts/ai-vault-types'
import { folderWorkspaceKey } from '../../../../shared/workspace/identity/workspace-scope'
import { matchEcholRoomMessages, type EcholSearchHit } from './echol-alerts-search-match'

type RoomPage = { stamp: string; messages: Promise<BotGroupMessage[]> }

// A typing burst asks every room again; a room's page is reread only once the room has news.
const pages = new Map<string, RoomPage>()

function roomStamp(group: BotGroup): string {
  return `${group.revision}:${group.latest?.at ?? 0}`
}

function readRoom(group: BotGroup, threadId: string | null): Promise<BotGroupMessage[]> {
  const key = `${group.hostId}\0${group.id}\0${threadId ?? ''}`
  const stamp = roomStamp(group)
  const kept = pages.get(key)
  if (kept?.stamp === stamp) {
    return kept.messages
  }
  const messages = callBotRpc<{ messages: BotGroupMessage[] }>(group, 'bots.groups.read', {
    groupId: group.id,
    ...(threadId ? { threadId } : {})
  }).then((page) => page.messages)
  const entry = { stamp, messages }
  pages.set(key, entry)
  messages.catch(() => {
    if (pages.get(key) === entry) {
      pages.delete(key)
    }
  })
  return messages
}

/** Member replies the session index found, as hits in their rooms; none while the index is off. */
async function indexedReplyHits(
  groups: readonly BotGroup[],
  bots: readonly Bot[],
  query: string
): Promise<EcholSearchHit[]> {
  const homes = new Set(groups.map((group) => group.folderWorkspaceId))
  const scopePaths = (selectFolderWorkspaces(useAppStore.getState()) ?? [])
    .filter((folder) => homes.has(folder.id))
    .map((folder) => folder.folderPath)
    .slice(0, AI_VAULT_SCOPE_PATHS_MAX_COUNT)
  if (scopePaths.length === 0) {
    return []
  }
  const response = await window.api.aiVault.searchSessions({
    query,
    scope: 'conversation',
    limit: SESSION_SEARCH_LIMIT_MAX,
    filters: { scopePaths }
  })
  if (response.kind !== 'results') {
    return []
  }
  const homeKeys = new Set<string>(
    groups.map((group) => folderWorkspaceKey(group.folderWorkspaceId))
  )
  return response.hits.flatMap((hit) => {
    const session = hit.structuredSession
    const evidence = hit.evidence
    if (!session || !evidence || !homeKeys.has(session.workspaceId)) {
      return []
    }
    const room = findBotGroupRoomOfSession(groups, session.sessionId)
    if (!room) {
      return []
    }
    const botId = botGroupRoomMembers(room.group)
      .flat()
      .find((member) => member.sessionId === session.sessionId)?.botId
    const at = evidence.timestamp ? Date.parse(evidence.timestamp) : Number.NaN
    return [
      {
        channelId: room.group.id,
        threadId: room.threadId ?? null,
        key: `index:${session.sessionId}:${evidence.snippet}`,
        authorName:
          evidence.role === 'user'
            ? null
            : (bots.find((bot) => bot.id === botId)?.name ?? hit.title),
        snippet: evidence.snippet,
        at: Number.isFinite(at) ? at : null
      }
    ]
  })
}

/** Every match across these channels' rooms. Fails only when no room could be read. */
export async function searchEcholRooms(
  groups: readonly BotGroup[],
  bots: readonly Bot[],
  query: string
): Promise<EcholSearchHit[]> {
  const rooms = groups.flatMap((group) => [
    { group, threadId: null },
    ...(group.threads ?? []).map((thread) => ({ group, threadId: thread.id }))
  ])
  const [read, indexed] = await Promise.all([
    Promise.allSettled(
      rooms.map(async ({ group, threadId }) =>
        matchEcholRoomMessages(group.id, threadId, await readRoom(group, threadId), query)
      )
    ),
    indexedReplyHits(groups, bots, query).catch(() => [])
  ])
  if (rooms.length > 0 && read.every((result) => result.status === 'rejected')) {
    throw new Error('echol_search_unavailable')
  }
  return [
    ...read.flatMap((result) => (result.status === 'fulfilled' ? result.value : [])),
    ...indexed
  ]
}
