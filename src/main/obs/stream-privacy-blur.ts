import type { StreamPrivacyState } from '../../shared/stream-privacy'
import type { ObsSession } from './obs-websocket-session'
import { payloadField, payloadString } from '../../shared/stream-payload-fields'

// Why two scale filters: OBS has no built-in blur; shrinking then stretching back blurs without
// moving the source, which a single scale filter would do on items without a bounding box.
const BLUR_DOWN_FILTER = 'Orca privacy blur'
const BLUR_UP_FILTER = 'Orca privacy blur (restore size)'
const BLUR_RESOLUTION = '192x108'

// Why kinds, not names: blur whatever shows the screen (Linux, macOS, Windows captures) without setup.
const SCREEN_CAPTURE_KINDS = new Set([
  'pipewire-screen-capture-source',
  'pipewire-desktop-capture-source',
  'pipewire-window-capture-source',
  'xshm_input',
  'xcomposite_input',
  'display_capture',
  'screen_capture',
  'window_capture',
  'monitor_capture',
  'game_capture'
])

type StreamPrivacyBlurOptions = {
  openSession: () => Promise<ObsSession>
  onChange: (state: StreamPrivacyState) => void
}

function screenCaptureInputs(response: Record<string, unknown>): string[] {
  const inputs = Array.isArray(response.inputs) ? response.inputs : []
  return inputs.flatMap((input: unknown) => {
    const name = payloadString(input, 'inputName')
    const kind = payloadString(input, 'unversionedInputKind') ?? payloadString(input, 'inputKind')
    return name && kind && SCREEN_CAPTURE_KINDS.has(kind) ? [name] : []
  })
}

/** Blurs every screen/window capture in OBS while on; the streamer's own monitor stays sharp. */
export class StreamPrivacyBlur {
  private state: StreamPrivacyState = { enabled: false, busy: false, error: null }
  private queue: Promise<void> = Promise.resolve()

  constructor(private readonly options: StreamPrivacyBlurOptions) {}

  getState(): StreamPrivacyState {
    return this.state
  }

  // Why serialized: a double-pressed toggle must land in press order, never interleaved filter flips.
  setEnabled(enabled: boolean | 'toggle'): Promise<StreamPrivacyState> {
    // Why resolve 'toggle' in the queue: two quick presses must flip twice, not both read the same state.
    const run = this.queue.then(() =>
      this.apply(enabled === 'toggle' ? !this.state.enabled : enabled)
    )
    this.queue = run.catch(() => {})
    return run.then(() => this.state)
  }

  private async apply(enabled: boolean): Promise<void> {
    this.setState({ ...this.state, busy: true, error: null })
    let session: ObsSession | null = null
    try {
      session = await this.options.openSession()
      const [inputsResponse, sceneResponse, canvas] = enabled
        ? await Promise.all([
            session.request('GetInputList'),
            session.request('GetCurrentProgramScene'),
            session.request('GetVideoSettings')
          ])
        : [await session.request('GetInputList'), null, null]
      const sources = screenCaptureInputs(inputsResponse)
      if (sources.length === 0) {
        throw new Error('OBS has no screen or window capture source to blur.')
      }
      const scene = sceneResponse ? payloadString(sceneResponse, 'sceneName') : null
      // Why hoist scene items: avoids repeating GetSceneItemList for every screen-capture source.
      const sceneItems =
        enabled && scene
          ? await session
              .request('GetSceneItemList', { sceneName: scene })
              .then((items) => (Array.isArray(items.sceneItems) ? items.sceneItems : []))
          : []
      const activeSession = session
      await Promise.all(
        sources.map(async (source) => {
          await this.ensureFilters(activeSession, source)
          if (enabled && canvas) {
            await this.sizeRestoreFilter(activeSession, sceneItems, source, canvas)
          }
          // Why this order: the stretch filter alone is a no-op, so the source never flashes small.
          const order = enabled
            ? [BLUR_UP_FILTER, BLUR_DOWN_FILTER]
            : [BLUR_DOWN_FILTER, BLUR_UP_FILTER]
          for (const filterName of order) {
            await activeSession.request('SetSourceFilterEnabled', {
              sourceName: source,
              filterName,
              filterEnabled: enabled
            })
          }
        })
      )
      this.setState({ enabled, busy: false, error: null })
    } catch (error) {
      this.setState({
        ...this.state,
        busy: false,
        error: error instanceof Error ? error.message : String(error)
      })
    } finally {
      session?.close()
    }
  }

  private async ensureFilters(session: ObsSession, source: string): Promise<void> {
    const response = await session.request('GetSourceFilterList', { sourceName: source })
    const filters = Array.isArray(response.filters) ? response.filters : []
    const existing = new Set(filters.map((filter: unknown) => payloadString(filter, 'filterName')))
    // Why area then bilinear: averaging on the way down is what makes it a blur, not sparkly pixels.
    const wanted: [string, string, string][] = [
      [BLUR_DOWN_FILTER, BLUR_RESOLUTION, 'area'],
      [BLUR_UP_FILTER, '', 'bilinear']
    ]
    for (const [filterName, resolution, sampling] of wanted) {
      if (existing.has(filterName)) {
        continue
      }
      await session.request('CreateSourceFilter', {
        sourceName: source,
        filterName,
        filterKind: 'scale_filter',
        filterSettings: { sampling, resolution }
      })
      await session.request('SetSourceFilterEnabled', {
        sourceName: source,
        filterName,
        filterEnabled: false
      })
    }
  }

  // Why at enable time: the true size is only readable while the blur is off, and monitors change.
  private async sizeRestoreFilter(
    session: ObsSession,
    sceneItems: unknown[],
    source: string,
    canvas: Record<string, unknown>
  ): Promise<void> {
    let width = Number(canvas.baseWidth)
    let height = Number(canvas.baseHeight)
    if (sceneItems.length > 0) {
      const item = sceneItems.find(
        (entry: unknown) => payloadString(entry, 'sourceName') === source
      )
      const transform = payloadField(item, 'sceneItemTransform')
      const sourceWidth = Number(payloadField(transform, 'sourceWidth') ?? 0)
      const sourceHeight = Number(payloadField(transform, 'sourceHeight') ?? 0)
      if (
        sourceWidth > 0 &&
        sourceHeight > 0 &&
        `${sourceWidth}x${sourceHeight}` !== BLUR_RESOLUTION
      ) {
        width = sourceWidth
        height = sourceHeight
      }
    }
    if (!(width > 0 && height > 0)) {
      return
    }
    await session.request('SetSourceFilterSettings', {
      sourceName: source,
      filterName: BLUR_UP_FILTER,
      filterSettings: {
        sampling: 'bilinear',
        resolution: `${Math.round(width)}x${Math.round(height)}`
      }
    })
  }

  private setState(state: StreamPrivacyState): void {
    this.state = state
    this.options.onChange(state)
  }
}
