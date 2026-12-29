import { api, ApiError } from './api'
import type { Media } from './types'

const SIDE = 2400, TYPES = ['image/jpeg', 'image/png', 'image/webp']
/** A phone makes pictures of ten megabytes. What the server would shrink anyway is not sent. */
async function smaller(file: File): Promise<Blob> {
  const known = TYPES.includes(file.type)
  if (known && file.size < 1_500_000) return file
  const img = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => null)
  if (!img) { if (known) return file; throw new ApiError(415, 'UNSUPPORTED_MEDIA_TYPE') } // the server names the fault of a damaged one
  const k = Math.min(1, SIDE / Math.max(img.width, img.height)), c = document.createElement('canvas')
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k)
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height); img.close()
  const out = await new Promise<Blob | null>((done) => c.toBlob(done, 'image/webp', 0.92))
  return out && TYPES.includes(out.type) && (!known || out.size < file.size) ? out : file
}
export const FAILURES: Record<string, string> = { NOT_AN_IMAGE: 'این فایل عکس نیست یا خراب است.', TOO_LARGE: 'عکس بزرگ‌تر از اندازه‌ی مجاز است.', NOT_PROCESSED: 'سرور نتوانست عکس را آماده کند. دوباره بفرستید.' }

/** Sends the picture and waits until the worker has made its sizes. */
export async function upload(file: File, live: () => boolean): Promise<Media> {
  const body = await smaller(file)
  let m = await api<Media>('/admin/media', { method: 'POST', file: body, timeout: 40_000 })
  for (let i = 0; m.status === 'PENDING' && live() && i < 90; i++) {
    await new Promise((r) => setTimeout(r, i < 10 ? 400 : 1000))
    m = await api<Media>(`/admin/media/${m.id}`)
  }
  return m
}
