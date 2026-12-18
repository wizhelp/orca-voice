import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

export type Audio = { samples: Float32Array; sampleRate: number }
export interface Platform {
  present(seconds: number): Promise<boolean>
  play(audio: Audio, volume: number, signal: AbortSignal): Promise<void>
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

function wav({ samples, sampleRate }: Audio) {
  const data = Buffer.alloc(44 + samples.length * 2)
  data.write('RIFF')
  data.writeUInt32LE(data.length - 8, 4)
  data.write('WAVEfmt ', 8)
  data.writeUInt32LE(16, 16)
  data.writeUInt16LE(1, 20)
  data.writeUInt16LE(1, 22)
  data.writeUInt32LE(sampleRate, 24)
  data.writeUInt32LE(sampleRate * 2, 28)
  data.writeUInt16LE(2, 32)
  data.writeUInt16LE(16, 34)
  data.write('data', 36)
  data.writeUInt32LE(data.length - 44, 40)
  samples.forEach((value, i) => data.writeInt16LE(32767 * Math.max(-1, Math.min(1, value)), 44 + 2 * i))
  return data
}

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
  async play(audio, volume, signal) {
    const dir = await mkdtemp(join(tmpdir(), 'voice-'))
    try {
      const path = join(dir, 'speech.wav')
      await writeFile(path, wav(audio), { mode: 0o600, signal })
      await exec('/usr/bin/afplay', ['-v', String(volume / 100), path], { signal, timeout: 60000 })
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  }
}
