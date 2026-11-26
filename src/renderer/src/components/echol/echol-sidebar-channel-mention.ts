import type { EcholChannelSummary } from '../../../../shared/echol/echol-types'

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** Whether the channel's unseen newest message @-mentions the owner by name, Slack's mention pill. */
export function echolChannelMentionsOwner(
  channel: Pick<EcholChannelSummary, 'unread' | 'latest'>,
  ownerName: string
): boolean {
  const name = ownerName.trim()
  if (!channel.unread || !channel.latest || !name) {
    return false
  }
  // A name ends at a non-word character, so "@Sam" never matches "@Samantha".
  return new RegExp(`(^|[^\\w@])@${escapeRegExp(name)}(?![\\w-])`, 'iu').test(channel.latest.text)
}
