import { mkdir, opendir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { dirname, join, resolve, sep } from 'node:path'
import { setTimeout } from 'node:timers/promises'

/** Every access to files of pictures goes through this (ADR 0011). Another place for them means another implementation, nothing else. */
export interface MediaStorage {
  /** The file is there completely or not at all. Writing the same key again replaces it. */
  put(key: string, data: Buffer): Promise<void>
  /** null: there is no such file. */
  get(key: string): Promise<Buffer | null>
  exists(key: string): Promise<boolean>
  /** Deleting what is not there is no error. */
  delete(key: string): Promise<void>
  /** Only for the daily cleaning. */
  list(): AsyncIterable<{ key: string; modifiedAt: Date }>
}
export const MEDIA_STORAGE = Symbol('MEDIA_STORAGE')

const ID = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}'
export const MASTER = 'master', WIDTHS = [320, 640, 1080, 1600] as const, MASTER_WIDTH = 2400
const KEY = new RegExp(`^(?:incoming/(${ID})|products/(${ID})/(?:${[...WIDTHS, MASTER].join('|')})\\.webp)$`)
export const incomingKey = (id: string) => `incoming/${id}`
export const pictureKey = (id: string, name: number | string) => `products/${id}/${name}.webp`
/** The picture a file belongs to; null for a name that this program never makes. */
export function pictureOf(key: string): string | null { const m = KEY.exec(key); return m ? (m[1] ?? m[2]!) : null }

const missing = (e: unknown) => (e as NodeJS.ErrnoException).code === 'ENOENT'

/** Windows refuses to replace a file while another program, usually the virus scanner, has it open for a moment. Linux has no such rule: there the first try counts. */
async function replace(part: string, to: string) {
  for (let i = 1; ; i++) {
    try { return await rename(part, to) } catch (e) {
      if (process.platform !== 'win32' || i === 10 || !['EPERM', 'EACCES', 'EBUSY'].includes((e as NodeJS.ErrnoException).code ?? '')) throw e
      await setTimeout(i * 20)
    }
  }
}

export class FolderStorage implements MediaStorage {
  private readonly root: string
  constructor(root: string) { this.root = resolve(root) }

  /** Only names of the known shape: a key can never lead out of the folder. */
  private path(key: string) {
    if (!pictureOf(key)) throw new Error('not a key of a picture')
    return join(this.root, ...key.split('/'))
  }
  async put(key: string, data: Buffer) {
    const to = this.path(key), part = `${to}.${process.pid}-${performance.now()}.part`
    await mkdir(dirname(to), { recursive: true })
    try { await writeFile(part, data, { flag: 'wx' }); await replace(part, to) } catch (e) { await rm(part, { force: true }); throw e }
  }
  async get(key: string) { try { return await readFile(this.path(key)) } catch (e) { if (missing(e)) return null; throw e } }
  async exists(key: string) { try { return (await stat(this.path(key))).isFile() } catch (e) { if (missing(e)) return false; throw e } }
  async delete(key: string) { await rm(this.path(key), { force: true }) }
  async *list() {
    let dir
    try { dir = await opendir(this.root, { recursive: true }) } catch (e) { if (missing(e)) return; throw e }
    for await (const f of dir) {
      if (!f.isFile()) continue
      const path = join(f.parentPath, f.name)
      try { yield { key: path.slice(this.root.length + 1).split(sep).join('/'), modifiedAt: (await stat(path)).mtime } } catch (e) { if (!missing(e)) throw e }
    }
  }
}
