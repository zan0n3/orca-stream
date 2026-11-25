import * as z from 'zod'
import type { EcholChannelMeta } from '../../../src/shared/echol/echol-types'
import { settingsField, settingsMember } from '../settings/mobile-settings-projection'
import { bindDeferredRpcOperation, defineRpcOperation } from '../transport/rpc/rpc-operation'
import type { RpcCompatibleReader } from '../transport/rpc/rpc-operation-contract'

// Each field on its own, so one bad value never hides a channel's other facts.
const EcholChannelMetaSchema = z.object({
  topic: z.string().optional().catch(undefined),
  starred: z.boolean().optional().catch(undefined),
  muted: z.boolean().optional().catch(undefined),
  lastReadAt: z.number().optional().catch(undefined)
})
const EcholChannelsSchema = z.record(z.string(), EcholChannelMetaSchema.catch({}))

export type EcholChannelsMeta = Readonly<Record<string, EcholChannelMeta>>

// A desktop without Echol lists no `echolChannels`: every channel then reads as plain.
const echolChannelsReader: RpcCompatibleReader<unknown, 'echol-channels', EcholChannelsMeta> = (
  raw
) => {
  const settings = raw == null ? undefined : settingsMember(raw)
  const parsed = EcholChannelsSchema.safeParse(
    settings == null ? undefined : settingsField(settings, 'echolChannels')
  )
  return {
    compatible: true,
    variant: 'echol-channels',
    value: parsed.success ? parsed.data : {},
    salvage: { droppedPaths: [], droppedCount: 0 }
  }
}

/** The desktop's Echol facts per channel (topic, starred, muted, last read), read-only on the phone. */
export const echolChannelsSettingsRead = bindDeferredRpcOperation(
  defineRpcOperation({
    name: 'settings.echol-channels-or-skip',
    method: 'settings.get',
    acceptance: 'success-result-or-skip',
    barrier: 'after-caller-barrier',
    read: echolChannelsReader
  })
)
