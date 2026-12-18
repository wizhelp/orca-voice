import { test, assert } from 'orca/testing'
import { copyFile, mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { avatar } from './avatar'

const local = { id: 'sample', name: 'Builder', paired: false }

async function fixture(check: (folder: string, root: string) => Promise<void>) {
  const root = await mkdtemp(join(tmpdir(), 'voice-test-'))
  try {
    const folder = join(root, local.name)
    await mkdir(folder)
    await check(folder, root)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
}

test('avatar lookup supports local emoji and installed mascots but rejects paired or mismatched bots', () =>
  fixture(async (folder, root) => {
    const config = join(folder, 'bot.json')
    await writeFile(config, JSON.stringify({ ...local, avatar: '🦊' }))
    assert.deepEqual(await avatar(local, root, root), { emoji: '🦊' })
    assert.equal(await avatar({ ...local, paired: true }, root, root), null)
    assert.equal(await avatar({ ...local, id: 'other' }, root, root), null)
    await writeFile(config, JSON.stringify({ ...local, avatar: 'mascot:Z9' }))
    assert.equal(await avatar(local, root, root), null)
    await writeFile(join(root, 'Z9-sample.svg'), '<svg/>')
    const result = await avatar(local, root, root)
    assert(result && 'image' in result && result.image.startsWith('data:image/svg+xml;'))
  }))

test('avatar lookup ignores paths, symlinks, invalid images and oversized metadata', () =>
  fixture(async (folder, root) => {
    const config = join(folder, 'bot.json')
    const lookup = () => avatar(local, root, root)
    await writeFile(config, JSON.stringify({ ...local, avatar: '../picture' }))
    assert.equal(await lookup(), null)
    await writeFile(config, JSON.stringify({ ...local, avatar: 'upload:sample' }))
    await writeFile(join(folder, 'avatar.png'), 'Not a picture')
    assert.equal(await lookup(), null)
    await writeFile(config, JSON.stringify({ ...local, avatar: '🤖', extra: ' '.repeat(130 * 1024) }))
    assert.equal(await lookup(), null)
    const alias = 'Linked'
    await writeFile(config, JSON.stringify({ ...local, name: alias, avatar: '🤖' }))
    await symlink(folder, join(root, alias))
    assert.equal(await avatar({ ...local, name: alias }, root, root), null)
  }))

test('uploaded avatars use the local PNG and reject linked files', () =>
  fixture(async (folder, root) => {
    const config = join(folder, 'bot.json')
    await writeFile(config, JSON.stringify({ ...local, avatar: 'upload:sample' }))
    const path = join(folder, 'avatar.png')
    await copyFile(new URL('../docs/listing/icon.png', import.meta.url), path)
    const result = await avatar(local, root, root)
    assert(result && 'image' in result && result.image.startsWith('data:image/png;'))
    await rm(path)
    await symlink(new URL('../docs/listing/icon.png', import.meta.url), path)
    const linked = await avatar(local, root, root)
    assert(!linked)
  }))
