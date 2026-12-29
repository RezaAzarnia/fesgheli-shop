import type { Request } from 'express'
import { AppError } from './problem.js'

/**
 * For the few routes that take a file. Called in the service, after the guard: a stranger cannot make the server hold megabytes.
 * A file somewhat too large is received to its end and thrown away: a browser that is still sending would show a broken connection, not the answer.
 */
export function readBody(req: Request, o: { types: string[]; expected: string; max: number }): Promise<Buffer> {
  const large = () => new AppError(413, 'BODY_TOO_LARGE', 'The request body is too large'), ignored = 5 * o.max
  if (!req.is(o.types)) throw new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', o.expected)
  if (Number(req.headers['content-length'] ?? 0) > ignored) throw large()
  return new Promise((done, fail) => {
    const parts: Buffer[] = []
    let size = 0
    const take = (b: Buffer) => { size += b.length; if (size <= o.max) parts.push(b); else parts.length = 0; if (size > ignored) { req.off('data', take); req.resume(); fail(large()) } }
    req.on('data', take).once('end', () => (size > o.max ? fail(large()) : done(Buffer.concat(parts)))).once('error', fail).once('close', () => fail(new AppError(400, 'BAD_REQUEST', 'The upload was interrupted')))
  })
}
