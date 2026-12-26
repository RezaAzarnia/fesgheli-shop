import type { Socket } from 'node:net'
import type { Logger } from 'pino'
import { newRequestId } from './logger.js'

const ANSWER: Record<string, [number, string]> = { HPE_HEADER_OVERFLOW: [431, 'Request Header Fields Too Large'], ERR_HTTP_REQUEST_TIMEOUT: [408, 'Request Timeout'] }

/** Requests that Node cannot parse never reach the application. They get the usual answer, an id and a log line, without their content. */
export const answerUnreadable = (log: Logger) => (err: Error & { code?: string }, socket: Socket & { _httpMessage?: unknown }) => {
  if (err.code === 'ECONNRESET' || !socket.writable) return void socket.destroy()
  // An answer is already on its way on this connection: a second one would corrupt it.
  if (socket._httpMessage) return void socket.destroy()
  const [status, text] = ANSWER[err.code ?? ''] ?? [400, 'Bad Request']
  const id = newRequestId()
  log.warn({ requestId: id, statusCode: status, reason: err.code ?? 'unknown', ip: socket.remoteAddress }, 'unreadable request refused')
  socket.end(`HTTP/1.1 ${status} ${text}\r\nX-Request-Id: ${id}\r\nCache-Control: no-store\r\nContent-Length: 0\r\nConnection: close\r\n\r\n`)
}
