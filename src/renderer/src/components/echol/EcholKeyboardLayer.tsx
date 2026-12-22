// Echol's keyboard layer: mounted once in the app shell, on every page, so the quick switcher opens anywhere.
import React, { Suspense, lazy, useState } from 'react'
import { openEchol } from './echol-navigation'
import { echolSwitcherChannelKey, rememberEcholSwitcherPick } from './echol-switcher-recents'
import { setEcholQuickSwitcherOpen, useEcholQuickSwitcherOpen } from './echol-switcher-open-state'
import { useEcholSwitcherChords } from './use-echol-switcher-chords'

const LazyEcholQuickSwitcher = lazy(() =>
  import('./EcholQuickSwitcher').then((mod) => ({ default: mod.EcholQuickSwitcher }))
)
const LazyEcholCreateChannelDialog = lazy(() =>
  import('./EcholCreateChannelDialog').then((mod) => ({ default: mod.EcholCreateChannelDialog }))
)

export function EcholKeyboardLayer(): React.JSX.Element | null {
  useEcholSwitcherChords()
  const open = useEcholQuickSwitcherOpen()
  const [creating, setCreating] = useState(false)
  const [createName, setCreateName] = useState('')
  if (!open && !creating) {
    return null
  }
  return (
    <Suspense fallback={null}>
      {open ? (
        <LazyEcholQuickSwitcher
          open={open}
          onOpenChange={setEcholQuickSwitcherOpen}
          onCreateChannel={(name) => {
            setCreateName(name)
            setCreating(true)
          }}
        />
      ) : null}
      {creating ? (
        <LazyEcholCreateChannelDialog
          open={creating}
          onOpenChange={setCreating}
          initialName={createName}
          onCreated={(channelId) => {
            setCreating(false)
            rememberEcholSwitcherPick(echolSwitcherChannelKey(channelId))
            openEchol(channelId)
          }}
        />
      ) : null}
    </Suspense>
  )
}
