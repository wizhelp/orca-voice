import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { play } from './playback'

export type Audio = { samples: Float32Array; sampleRate: number }
export interface Platform {
  present(seconds: number): Promise<boolean>
  play: typeof play
}

export function inUse(root: string, hid: string, uid: number, seconds: number) {
  const idle = /"HIDIdleTime"\s*=\s*(\d+)/.exec(hid)
  const sessions = root
    .split('\n')
    .find((line) => line.includes('"IOConsoleUsers"'))
    ?.match(/\{[^{}]*\}/g)
  return Boolean(
    /"IOConsoleLocked"\s*=\s*No\b/.test(root) &&
    sessions?.some(
      (s) =>
        s.includes('"kCGSSessionOnConsoleKey"=Yes') &&
        s.includes('"kCGSessionLoginDoneKey"=Yes') &&
        /"kCGSSessionUserIDKey"=(\d+)/.exec(s)?.[1] === String(uid) &&
        !s.includes('ScreenIsLocked"=Yes')
    ) &&
    idle &&
    Number(idle[1]) / 1e9 < seconds
  )
}

const exec = promisify(execFile)
const registry = async (...args: string[]) =>
  (await exec('/usr/sbin/ioreg', args, { timeout: 1500 })).stdout

export const platform: Platform = {
  async present(seconds) {
    if (process.platform !== 'darwin' || !process.getuid) return false
    try {
      const [root, hid] = await Promise.all([
        registry('-n', 'Root', '-d1'),
        registry('-r', '-c', 'IOHIDSystem', '-d1')
      ])
      return inUse(root, hid, process.getuid(), seconds)
    } catch {
      return false
    }
  },
  play
}
