import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { useAppStore } from '@/store'
import type {
  SunoCreateJob,
  SunoSongDraft,
  SunoStreamState,
  SunoTrack
} from '../../../../shared/suno-music'

function errorMessage(error: unknown): string {
  // Why strip: Electron prefixes IPC rejections with "Error invoking remote method '…': Error: ".
  const message = error instanceof Error ? error.message : String(error)
  return message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
}

async function importSunoLink(link: string): Promise<boolean> {
  try {
    const track = await window.api.sunoMusic.importLink(link)
    toast.success(
      translate('auto.components.right.sidebar.SunoPanel.imported', 'Added “{{title}}”', {
        title: track.title
      })
    )
    return true
  } catch (error) {
    toast.error(errorMessage(error))
    return false
  }
}

export function useSunoTracks(): {
  tracks: SunoTrack[]
  loading: boolean
  importing: boolean
  refresh: () => void
  importLink: (link: string) => Promise<boolean>
} {
  const [tracks, setTracks] = useState<SunoTrack[]>([])
  const [loading, setLoading] = useState(true)
  const [importing, setImporting] = useState(false)

  const refresh = useCallback(() => {
    setLoading(true)
    window.api.sunoMusic
      .listTracks()
      .then(setTracks)
      .catch((error: unknown) => toast.error(errorMessage(error)))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    refresh()
    // Why focus: songs saved from the browser or file manager should appear without a manual refresh.
    window.addEventListener('focus', refresh)
    return () => window.removeEventListener('focus', refresh)
  }, [refresh])

  const importLink = useCallback(
    async (link: string): Promise<boolean> => {
      setImporting(true)
      const imported = await importSunoLink(link)
      if (imported) {
        refresh()
      }
      setImporting(false)
      return imported
    },
    [refresh]
  )

  return { tracks, loading, importing, refresh, importLink }
}

const IDLE_STREAM: SunoStreamState = { playing: null, busy: false, error: null, queue: [] }

// Why: a main process from before the queue existed sends state without one.
function withQueue(state: SunoStreamState): SunoStreamState {
  return Array.isArray(state.queue) ? state : { ...state, queue: [] }
}

export type SunoStreamControls = {
  state: SunoStreamState
  play: (fileName: string) => void
  stop: () => void
  /** False until Orca restarts with the queue-aware main process. */
  canQueue: boolean
  enqueue: (fileName: string) => void
  skip: () => void
  removeFromQueue: (id: string) => void
  moveInQueue: (id: string, offset: number) => void
}

export function useSunoStream(): SunoStreamControls {
  const [state, setState] = useState<SunoStreamState>(IDLE_STREAM)

  useEffect(() => {
    let cancelled = false
    const unsubscribe = window.api.sunoMusic.onStreamChanged((next) => setState(withQueue(next)))
    void window.api.sunoMusic.getStreamState().then((next) => {
      if (!cancelled) {
        setState(withQueue(next))
      }
    })
    return () => {
      cancelled = true
      unsubscribe()
    }
  }, [])

  const run = useCallback((action: () => Promise<SunoStreamState>) => {
    void action().catch((error: unknown) => {
      toast.error(errorMessage(error))
    })
  }, [])
  const api = window.api.sunoMusic
  const canQueue = typeof api.enqueueOnStream === 'function'

  return {
    state,
    canQueue,
    play: useCallback((fileName: string) => run(() => api.playOnStream(fileName)), [api, run]),
    stop: useCallback(() => run(() => api.stopOnStream()), [api, run]),
    enqueue: useCallback(
      (fileName: string) => run(() => api.enqueueOnStream(fileName)),
      [api, run]
    ),
    skip: useCallback(() => run(() => api.skipOnStream()), [api, run]),
    removeFromQueue: useCallback(
      (id: string) => run(() => api.removeFromStreamQueue(id)),
      [api, run]
    ),
    moveInQueue: useCallback(
      (id: string, offset: number) => run(() => api.moveInStreamQueue(id, offset)),
      [api, run]
    )
  }
}

/** Local-only preview: plays in Orca, never touches OBS. */
export function useSunoPreview(): {
  file: string | null
  url: string | null
  open: (fileName: string) => void
  close: () => void
} {
  const [preview, setPreview] = useState<{ file: string; url: string } | null>(null)
  const urlRef = useRef<string | null>(null)
  const requestIdRef = useRef(0)

  const release = useCallback(() => {
    if (urlRef.current) {
      URL.revokeObjectURL(urlRef.current)
      urlRef.current = null
    }
  }, [])

  const open = useCallback(
    (fileName: string) => {
      const requestId = ++requestIdRef.current
      void window.api.sunoMusic
        .readTrack(fileName)
        .then((bytes) => {
          if (requestId !== requestIdRef.current) {
            return
          }
          release()
          const blobPart =
            bytes.buffer instanceof ArrayBuffer
              ? new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength)
              : new Uint8Array(bytes)
          const url = URL.createObjectURL(new Blob([blobPart]))
          urlRef.current = url
          setPreview({ file: fileName, url })
        })
        .catch((error: unknown) => {
          if (requestId === requestIdRef.current) {
            toast.error(errorMessage(error))
          }
        })
    },
    [release]
  )

  const close = useCallback(() => {
    requestIdRef.current += 1
    release()
    setPreview(null)
  }, [release])

  useEffect(
    () => () => {
      requestIdRef.current += 1
      release()
    },
    [release]
  )

  return { file: preview?.file ?? null, url: preview?.url ?? null, open, close }
}

export { errorMessage as sunoErrorMessage }

const IDLE_JOB: SunoCreateJob = { phase: 'idle', title: '', clips: [], error: null }
const SUNO_CREATE_URL = 'https://suno.com/create'

/** The song being made on suno.com in the Orca browser tab, plus actions on its takes. */
export function useSunoJob(onDownloaded: () => void): {
  job: SunoCreateJob
  create: (draft: SunoSongDraft) => Promise<void>
  togglePlay: (clipId: string) => void
  download: (clipId: string) => void
} {
  const [job, setJob] = useState<SunoCreateJob>(IDLE_JOB)

  useEffect(() => {
    let cancelled = false
    const unsubscribe = window.api.sunoMusic.onJobChanged(setJob)
    void window.api.sunoMusic.getJob().then((next) => {
      if (!cancelled) {
        setJob(next)
      }
    })
    return () => {
      cancelled = true
      unsubscribe()
    }
  }, [])

  const create = useCallback(async (draft: SunoSongDraft): Promise<void> => {
    try {
      if (!(await window.api.sunoMusic.hasSunoTab())) {
        // Why a real tab: Suno needs the user's signed-in browser session and a place to solve captchas.
        await useAppStore.getState().openBrowserProfileTabInActiveWorkspace(SUNO_CREATE_URL, null)
        for (let i = 0; i < 40 && !(await window.api.sunoMusic.hasSunoTab()); i++) {
          await new Promise((resolve) => setTimeout(resolve, 500))
        }
      }
      await window.api.sunoMusic.createOnSuno(draft)
    } catch (error) {
      toast.error(errorMessage(error))
    }
  }, [])

  const togglePlay = useCallback((clipId: string) => {
    void window.api.sunoMusic.togglePlayOnSuno(clipId).catch((error: unknown) => {
      toast.error(errorMessage(error))
    })
  }, [])

  const download = useCallback(
    (clipId: string) => {
      void window.api.sunoMusic
        .downloadFromSuno(clipId)
        .then((track) => {
          toast.success(
            translate('auto.components.right.sidebar.SunoPanel.imported', 'Added “{{title}}”', {
              title: track.title
            })
          )
          onDownloaded()
        })
        .catch((error: unknown) => toast.error(errorMessage(error)))
    },
    [onDownloaded]
  )

  return { job, create, togglePlay, download }
}
