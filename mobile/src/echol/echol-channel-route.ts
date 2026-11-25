import type { useMobileTranslation } from '../i18n/use-mobile-translation'

/** Marks a group room opened as an Echol channel, so it draws the channel's header. */
export const ECHOL_CHANNEL_PARAM = 'channel'

export function echolChannelRoute(hostId: string, groupId: string): string {
  return `/h/${encodeURIComponent(hostId)}/group/${encodeURIComponent(groupId)}?${ECHOL_CHANNEL_PARAM}=1`
}

/** A room's title: `# name` when opened as a channel, else the group's name or "Group" until read. */
export function echolRoomTitle(
  name: string | undefined,
  channel: boolean,
  t: ReturnType<typeof useMobileTranslation>
): string {
  if (name === undefined) {
    return t('bots.groups.group', 'Group')
  }
  return channel ? t('echol.channelName', '# {{name}}', { name }) : name
}
