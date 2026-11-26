// Echol's keyboard layer: mounted once in the app shell, on every page, so the quick switcher opens anywhere.
import React, { useState } from 'react'
import { EcholCreateChannelDialog } from './EcholCreateChannelDialog'
import { EcholQuickSwitcher } from './EcholQuickSwitcher'
import { openEchol } from './echol-navigation'
import { echolSwitcherChannelKey, rememberEcholSwitcherPick } from './echol-switcher-recents'
import { setEcholQuickSwitcherOpen, useEcholQuickSwitcherOpen } from './echol-switcher-open-state'
import { useEcholSwitcherChords } from './use-echol-switcher-chords'

export function EcholKeyboardLayer(): React.JSX.Element {
  useEcholSwitcherChords()
  const open = useEcholQuickSwitcherOpen()
  const [creating, setCreating] = useState(false)
  const [createName, setCreateName] = useState('')
  return (
    <>
      <EcholQuickSwitcher
        open={open}
        onOpenChange={setEcholQuickSwitcherOpen}
        onCreateChannel={(name) => {
          setCreateName(name)
          setCreating(true)
        }}
      />
      <EcholCreateChannelDialog
        open={creating}
        onOpenChange={setCreating}
        initialName={createName}
        onCreated={(channelId) => {
          setCreating(false)
          rememberEcholSwitcherPick(echolSwitcherChannelKey(channelId))
          openEchol(channelId)
        }}
      />
    </>
  )
}
