import type { IncomingMessage } from 'node:http'
import type { Socket } from 'node:net'
import type { Logger } from 'pino'
import { newRequestId } from './logger.js'

type Conn = Socket & { _httpMessage?: unknown }
const ANSWER: Record<string, [number, string]> = { HPE_HEADER_OVERFLOW: [431, 'Request Header Fields Too Large'], ERR_HTTP_REQUEST_TIMEOUT: [408, 'Request Timeout'] }

/** Requests that never reach the application still get an id and a log line, without their content. */
function refuse(log: Logger, socket: Conn, status: number, text: string, reason: string) {
  const requestId = newRequestId()
  // An answer is already on its way on this connection: a second one would corrupt it, so the connection only closes.
  const answered = socket.writable && !socket._httpMessage
  log.warn({ requestId, reason, ip: socket.remoteAddress, ...(answered ? { statusCode: status } : {}) }, answered ? 'unreadable request refused' : 'unreadable request, connection closed')
  if (!answered) return void socket.destroy()
  socket.end(`HTTP/1.1 ${status} ${text}\r\nX-Request-Id: ${requestId}\r\nCache-Control: no-store\r\nContent-Length: 0\r\nConnection: close\r\n\r\n`)
}

/** Bytes that Node cannot parse. */
export const answerUnreadable = (log: Logger) => (err: Error & { code?: string }, socket: Conn) => {
  if (err.code === 'ECONNRESET') return void socket.destroy() // the client left; there is no request
  const [status, text] = ANSWER[err.code ?? ''] ?? [400, 'Bad Request']
  refuse(log, socket, status, text, err.code ?? 'unknown')
}

/** CONNECT asks for a proxy. Node hands it over outside the normal path and would close the connection without a word. */
export const answerConnect = (log: Logger) => (_req: IncomingMessage, socket: Conn) => {
  socket.on('error', () => socket.destroy())
  refuse(log, socket, 405, 'Method Not Allowed', 'CONNECT')
}
