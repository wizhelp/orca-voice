import { constants } from 'node:fs'
import { lstat, open, readdir } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { Bot, Avatar } from './protocol'

// Only regular files in the local bot's own folder or Orca's installed assets.
// Never follow an avatar path supplied in bot.json.
async function bytes(path: string, limit: number) {
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
  try {
    const stat = await file.stat()
    if (!stat.isFile() || stat.size > limit) throw Error('Unsupported file')
    return await file.readFile()
  } finally {
    await file.close()
  }
}

export async function avatar(
  bot: Bot,
  assets: string,
  bots = join(homedir(), '.orca', 'bots')
): Promise<Avatar | null> {
  if (bot.paired || !bot.name || /[\\/\0]/.test(bot.name) || /^\.\.?$/.test(bot.name)) return null
  try {
    const folder = join(bots, bot.name)
    if (!(await lstat(folder)).isDirectory()) return null
    const config = JSON.parse((await bytes(join(folder, 'bot.json'), 128 * 1024)).toString())
    if (config.id !== bot.id || config.name !== bot.name || typeof config.avatar !== 'string')
      return null
    const value = config.avatar
    const mascot = /^mascot:([A-Z]\d)$/.exec(value)
    if (mascot) {
      // The build hash changes across Orca releases. Only load a matching installed mascot.
      const name = (await readdir(assets)).find(
        (file) => file.startsWith(mascot[1] + '-') && /^[A-Z]\d-[\w-]+\.svg$/.test(file)
      )
      if (!name) return null
      const svg = await bytes(join(assets, name), 256 * 1024)
      return { image: 'data:image/svg+xml;base64,' + svg.toString('base64') }
    }
    if (value.startsWith('upload:')) {
      const png = await bytes(join(folder, 'avatar.png'), 2 * 1024 * 1024)
      if (
        png.length < 24 ||
        png.readUInt32BE(0) !== 0x89504e47 ||
        png.readUInt32BE(4) !== 0x0d0a1a0a ||
        png.readUInt32BE(16) > 2000 ||
        png.readUInt32BE(20) > 2000
      )
        return null
      return { image: 'data:image/png;base64,' + png.toString('base64') }
    }
    if (
      value.length <= 32 &&
      /[\p{Extended_Pictographic}\p{Regional_Indicator}\u20e3]/u.test(value) &&
      /^[\p{Extended_Pictographic}\p{Emoji_Component}\p{Regional_Indicator}]+$/u.test(value)
    )
      return { emoji: value }
  } catch {
    // Older versions, missing files and unavailable assets use the robot.
  }
  return null
}
