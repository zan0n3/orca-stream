import { useState } from 'react'
import { BOT_AVATAR_COLORS } from '../../../../shared/bots/bot-avatar-color'
import { connectorAskerInitials } from '../../../../shared/connectors/connector-message-asker-view'

// The mascot picker's light swatches, so the owner's tile sits beside the bots' in the same family.
const TILE_COLORS = BOT_AVATAR_COLORS.filter(
  (_, index) => index === 0 || (index >= 2 && index <= 7)
)
const TILE_INK = BOT_AVATAR_COLORS.at(-1)

function tileColor(name: string): string {
  let hash = 0
  for (const char of name) {
    hash = (hash * 31 + (char.codePointAt(0) ?? 0)) >>> 0
  }
  return TILE_COLORS[hash % TILE_COLORS.length] ?? TILE_COLORS[0]
}

/** The owner's face on their own messages: their picture, else their initials on a colored tile. */
export function EcholMessageOwnerAvatar({
  name,
  avatarUrl
}: {
  name: string
  avatarUrl: string | null
}): React.JSX.Element {
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  if (avatarUrl && failedUrl !== avatarUrl) {
    return (
      <img
        src={avatarUrl}
        alt=""
        aria-hidden
        draggable={false}
        className="size-9 max-w-none shrink-0 rounded-md object-cover"
        onError={() => setFailedUrl(avatarUrl)}
      />
    )
  }
  return (
    <span
      aria-hidden
      style={{ backgroundColor: tileColor(name), color: TILE_INK }}
      className="flex size-9 shrink-0 items-center justify-center rounded-md text-sm font-bold"
    >
      {connectorAskerInitials(name)}
    </span>
  )
}
