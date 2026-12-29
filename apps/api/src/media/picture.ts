import sharp from 'sharp'
import { MASTER, MASTER_WIDTH, WIDTHS } from './storage.js'

export const MAX_BYTES = 10 * 1024 * 1024, MAX_PIXELS = 40_000_000, MAX_SIDE = 12_000
export type PictureFault = 'NOT_AN_IMAGE' | 'TOO_LARGE'
export class PictureError extends Error { constructor(readonly fault: PictureFault) { super(fault) } }
sharp.cache(false) // pictures are read once; a cache would only hold memory

const open = (b: Buffer) => sharp(b, { limitInputPixels: MAX_PIXELS, failOn: 'error' })

/** From the first bytes. The decoder is given nothing else: it also knows SVG, PDF and other formats with programs inside. */
function kindOf(b: Buffer): 'jpeg' | 'png' | 'webp' | null {
  if (b.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'jpeg'
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png'
  return b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP' ? 'webp' : null
}

/** Reads only the header. */
export async function inspect(b: Buffer): Promise<{ mime: string }> {
  if (b.length > MAX_BYTES) throw new PictureError('TOO_LARGE') // also for files that do not come through the web
  const kind = kindOf(b)
  if (!kind) throw new PictureError('NOT_AN_IMAGE')
  // Without the limit here: the size is judged below, so that the person learns the real reason.
  const m = await sharp(b, { limitInputPixels: false }).metadata().catch(() => { throw new PictureError('NOT_AN_IMAGE') })
  if (m.format !== kind || !m.width || !m.height) throw new PictureError('NOT_AN_IMAGE')
  if (m.width * m.height > MAX_PIXELS || Math.max(m.width, m.height) > MAX_SIDE) throw new PictureError('TOO_LARGE')
  return { mime: `image/${kind}` }
}

/** A slow or full computer is not a fault of the picture: the job tries again instead of giving it up for ever. */
export const isOurFault = (e: Error) => /timeout|memory|allocat|too many open files|no space|thread/i.test(e.message)

export interface Made { width: number; height: number; widths: number[]; files: { name: number | string; data: Buffer }[] }
/** Decodes everything and writes it anew. What is not a pixel, such as the place of the camera, is left behind. */
export async function remake(b: Buffer): Promise<Made> {
  await inspect(b)
  const { data, info } = await open(b).timeout({ seconds: 30 }).autoOrient().toColourspace('srgb').resize({ width: MASTER_WIDTH, withoutEnlargement: true }).raw({ depth: 'uchar' }).toBuffer({ resolveWithObject: true })
    .catch((e: Error) => { throw isOurFault(e) ? e : new PictureError('NOT_AN_IMAGE') })
  const master = () => sharp(data, { raw: { width: info.width, height: info.height, channels: info.channels } }), widths = WIDTHS.filter((w) => w < info.width)
  const files: Made['files'] = [{ name: MASTER, data: await master().webp({ quality: 88 }).toBuffer() }]
  for (const w of widths) files.push({ name: w, data: await master().resize({ width: w }).webp({ quality: 80 }).toBuffer() })
  return { width: info.width, height: info.height, widths, files }
}
