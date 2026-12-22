import { closeInheritedTcpListeners } from './daemon-inherited-listener-cleanup'
import { setDaemonProcessName } from './daemon-process-name'

/** Names the daemon, then closes main's inherited listen sockets before any PTY child can inherit them. */
export async function prepareDaemonProcess(): Promise<void> {
  setDaemonProcessName()
  await closeInheritedTcpListeners()
}
