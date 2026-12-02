import { useMemo, useState } from 'react'
import { ScrollView, View } from 'react-native'
import { useLocalSearchParams } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { BellOff, ChevronLeft, Hash, Plus } from 'lucide-react-native'
import { BOTS_GROUPS_RUNTIME_CAPABILITY } from '../../../src/shared/bot-runtime-capabilities'
import type { BotGroup } from '../../../src/shared/bots/bot-group'
import { useHostProtocolGates } from '../components/host-connection/host-protocol-gates-context'
import { MobileOfflineState, MobileStateView } from '../components/feedback/MobileStateView'
import { NavBar } from '../components/nav-bar/NavBar'
import { NavBarButton } from '../components/nav-bar/NavBarButton'
import { MobileBotFaceStack } from '../bots/MobileBotFaceStack'
import { MobileBotGroupMembers } from '../bots/MobileBotGroupMembers'
import { MobileBotRowView } from '../bots/MobileBotHomeRow'
import { HOST_LIST_TARGET, NO_HOST_LIST_INPUT } from '../host-screen/catalog/host-list-queries'
import { useHostProfile } from '../host-catalog/use-host-profile'
import { useHostDisplay } from '../host-descriptors/use-host-display'
import { MobileHomeSectionHeading } from '../home/MobileHomeSectionHeading'
import { useSharedNow } from '../hooks/use-now'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { firstParam } from '../navigation/route-param-reader'
import { useRouteHandoff } from '../navigation/route-handoff'
import { useHostQuery } from '../query/host-query'
import { spacing } from '../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../theme/themed-styles'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import { useForceReconnect, useHostClient } from '../transport/connection/host-client-hooks'
import { formatTimeAgo } from '../worktree/agent-lineage/agent-row-display'
import { echolChannelRoute } from './echol-channel-route'
import { echolChannelRows, type EcholChannelRow } from './echol-channel-rows'
import { echolChannelsQuery } from './echol-channels-query'

/** Echol on the phone: the paired computer's bot groups as Slack-style channels, newest activity first. */
export function MobileEcholScreen() {
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const t = useMobileTranslation()
  const router = useRouteHandoff()
  const insets = useSafeAreaInsets()
  const forceReconnect = useForceReconnect()
  const now = useSharedNow(30_000)
  const hostId = firstParam(useLocalSearchParams<{ hostId?: string | string[] }>().hostId) ?? ''
  const { client, state } = useHostClient(hostId)
  const connected = client !== null && state === 'connected'
  const { hostCapabilities } = useHostProtocolGates()
  const supported = hostCapabilities?.includes(BOTS_GROUPS_RUNTIME_CAPABILITY) === true
  const hostName = useHostDisplay(useHostProfile(hostId)).title
  const read = useHostQuery(
    echolChannelsQuery,
    { hostId, client },
    HOST_LIST_TARGET,
    NO_HOST_LIST_INPUT,
    { enabled: supported }
  )
  const [creating, setCreating] = useState(false)
  const ownerName = t('bots.groups.you', 'You')
  const rows = useMemo(
    () =>
      read.data
        ? echolChannelRows({
            groups: read.data.groups,
            bots: read.data.bots,
            meta: read.data.meta,
            ownerName
          })
        : null,
    [read.data, ownerName]
  )
  const open = (group: Pick<BotGroup, 'id'>) => router.push(echolChannelRoute(hostId, group.id))
  const canCreate = connected && supported && (read.data?.bots.length ?? 0) > 0
  const starred = rows?.filter((row) => row.starred) ?? []
  const others = rows?.filter((row) => !row.starred) ?? []
  const drawRow = (row: EcholChannelRow, at: number) => (
    <MobileBotRowView
      key={row.group.id}
      avatar={<MobileBotFaceStack faces={row.faces} />}
      title={t('echol.channelName', '# {{name}}', { name: row.group.name })}
      titleTrailing={row.muted ? <BellOff size={12} color={colors.textMuted} /> : null}
      unread={row.unread}
      preview={row.preview}
      age={row.latestAt === null ? null : formatTimeAgo(row.latestAt, now)}
      dimmed={row.muted}
      divider={at > 0}
      onPress={() => open(row.group)}
    />
  )
  const body = !supported ? (
    <MobileStateView
      icon={Hash}
      title={t('echol.updateNeeded', 'Update Orca on {{host}} to use Echol', { host: hostName })}
    />
  ) : !rows ? (
    connected ? (
      read.isError ? (
        <MobileStateView
          title={t('echol.loadFailed', 'Couldn’t load channels')}
          action={{ label: t('echol.retry', 'Retry'), onPress: () => void read.refetch() }}
        />
      ) : (
        <MobileStateView loading title={t('echol.loading', 'Loading channels…')} />
      )
    ) : (
      <MobileOfflineState
        hostName={hostName}
        onReconnect={forceReconnect ? () => void forceReconnect(hostId) : null}
      />
    )
  ) : rows.length === 0 ? (
    <MobileStateView
      icon={Hash}
      title={t('echol.emptyTitle', 'No channels yet')}
      message={t(
        'echol.emptyMessage',
        'A channel brings your bots into one conversation. Ask once, every member answers.'
      )}
      action={
        canCreate
          ? { label: t('echol.newChannel', 'New channel'), onPress: () => setCreating(true) }
          : null
      }
    />
  ) : (
    <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + spacing.xl }}>
      {starred.length > 0 ? (
        <>
          <MobileHomeSectionHeading
            title={t('echol.starred', 'Starred')}
            first
            count={starred.length}
          />
          {starred.map(drawRow)}
        </>
      ) : null}
      {others.length > 0 ? (
        <>
          <MobileHomeSectionHeading
            title={t('echol.channels', 'Channels')}
            first={starred.length === 0}
            count={others.length}
          />
          {others.map(drawRow)}
        </>
      ) : null}
    </ScrollView>
  )
  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <NavBar
        leading={
          <NavBarButton
            icon={ChevronLeft}
            accessibilityLabel={t('echol.back', 'Back')}
            onPress={() => router.back()}
          />
        }
        title={t('echol.title', 'Echol')}
        subtitle={hostName}
        trailing={
          canCreate ? (
            <NavBarButton
              icon={Plus}
              accessibilityLabel={t('echol.newChannel', 'New channel')}
              onPress={() => setCreating(true)}
            />
          ) : null
        }
      />
      {body}
      {creating && client && read.data ? (
        <MobileBotGroupMembers
          bots={read.data.bots}
          client={client}
          hostName={hostName}
          onClose={() => setCreating(false)}
          onSaved={(group) => {
            setCreating(false)
            void read.refetch()
            open(group)
          }}
        />
      ) : null}
    </View>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  screen: { flex: 1, backgroundColor: colors.bgBase }
}))
