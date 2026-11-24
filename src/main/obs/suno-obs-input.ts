import type { ObsSession } from './obs-websocket-session'

export const SUNO_OBS_INPUT = 'Orca Suno track'
const HIDE_COVER_FILTER = 'Hide cover art'

export function obsList(response: Record<string, unknown>, key: string): unknown[] {
  const value = response[key]
  return Array.isArray(value) ? value : []
}

export function obsStringField(value: unknown, key: string): string | null {
  if (typeof value !== 'object' || value === null || !(key in value)) {
    return null
  }
  const field: unknown = Reflect.get(value, key)
  return typeof field === 'string' ? field : null
}

/** Points the Suno media source at a file, creating it in every scene first; true when it was created. */
export async function loadSunoInput(session: ObsSession, filePath: string): Promise<boolean> {
  const inputSettings = {
    local_file: filePath,
    is_local_file: true,
    looping: false,
    restart_on_activate: false,
    close_when_inactive: false
  }
  const inputs = obsList(await session.request('GetInputList'), 'inputs')
  const created = !inputs.some((input) => obsStringField(input, 'inputName') === SUNO_OBS_INPUT)
  if (created) {
    const sceneName = obsStringField(await session.request('GetCurrentProgramScene'), 'sceneName')
    await session.request('CreateInput', {
      sceneName,
      inputName: SUNO_OBS_INPUT,
      inputKind: 'ffmpeg_source',
      inputSettings
    })
    // Why monitor too: the streamer hears what viewers hear without OBS capturing it twice.
    await session.request('SetInputAudioMonitorType', {
      inputName: SUNO_OBS_INPUT,
      monitorType: 'OBS_MONITORING_TYPE_MONITOR_AND_OUTPUT'
    })
  } else {
    await session.request('SetInputSettings', { inputName: SUNO_OBS_INPUT, inputSettings })
  }
  await hideCoverArt(session)
  // Why every scene: a media source only plays in the program scene, and a scene switch mid-song must not cut it.
  for (const scene of obsList(await session.request('GetSceneList'), 'scenes')) {
    const sceneName = obsStringField(scene, 'sceneName')
    if (!sceneName) {
      continue
    }
    const items = obsList(await session.request('GetSceneItemList', { sceneName }), 'sceneItems')
    if (!items.some((item) => obsStringField(item, 'sourceName') === SUNO_OBS_INPUT)) {
      await session.request('CreateSceneItem', { sceneName, sourceName: SUNO_OBS_INPUT })
    }
  }
  return created
}

// Why: OBS autoplays a media source's file when it opens, so a finished song would replay at the next launch.
export async function unloadSunoInput(session: ObsSession): Promise<void> {
  await session.request('SetInputSettings', {
    inputName: SUNO_OBS_INPUT,
    inputSettings: { local_file: '' }
  })
}

// Why: Suno MP3s embed a cover image that ffmpeg_source draws as video; the stream only wants the audio.
async function hideCoverArt(session: ObsSession): Promise<void> {
  const filters = obsList(
    await session.request('GetSourceFilterList', { sourceName: SUNO_OBS_INPUT }),
    'filters'
  )
  if (filters.some((filter) => obsStringField(filter, 'filterName') === HIDE_COVER_FILTER)) {
    return
  }
  await session.request('CreateSourceFilter', {
    sourceName: SUNO_OBS_INPUT,
    filterName: HIDE_COVER_FILTER,
    filterKind: 'color_filter_v2',
    filterSettings: { opacity: 0 }
  })
}
