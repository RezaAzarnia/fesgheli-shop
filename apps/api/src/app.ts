import { createServer } from 'node:http'
import { ValidationPipe, VersioningType } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { ExpressAdapter, type NestExpressApplication } from '@nestjs/platform-express'
import { DocumentBuilder, type OpenAPIObject, SwaggerModule } from '@nestjs/swagger'
import type { NextFunction, Request, Response } from 'express'
import helmet from 'helmet'
import { Logger } from 'nestjs-pino'
import { isAdminPath } from './access/access.js'
import { AppModule, type AppOptions } from './app.module.js'
import { requestLog } from './common/logger.js'
import { sendProblem, validationProblem } from './common/problem.js'
import { onlyThroughProxy, trustProxy } from './common/proxy.js'
import { startupLogger } from './common/startup-logger.js'
import { answerConnect, answerUnreadable } from './common/unreadable.js'
import type { Env } from './config/env.js'
import { baselineLimit } from './rate-limit/rate-limit.guard.js'
import { RateLimiter } from './rate-limit/rate-limiter.js'

const DOCS = '/api/docs'

/** Node checks connection deadlines only every 30 s by default, which lets slow clients hold sockets. */
class HardenedAdapter extends ExpressAdapter {
  constructor(private readonly requestTimeout: number) { super() }
  override initHttpServer() {
    const headersTimeout = Math.min(10_000, this.requestTimeout)
    this.httpServer = createServer({ requestTimeout: this.requestTimeout, headersTimeout, keepAliveTimeout: 65_000, connectionsCheckingInterval: 500, maxHeaderSize: 16_384, requireHostHeader: false }, this.getInstance())
  }
}

export async function createApp(env: Env, options: AppOptions = {}): Promise<NestExpressApplication> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule.forRoot(env, options), new HardenedAdapter(env.REQUEST_TIMEOUT_MS + 5_000), { logger: startupLogger, bufferLogs: true, bodyParser: false, abortOnError: false })
  app.useLogger(app.get(Logger))
  app.enableShutdownHooks()
  app.disable('x-powered-by')
  app.set('trust proxy', trustProxy(env))
  app.set('query parser', 'simple') // no nested objects from the query string

  // First of all: whatever refuses a request later, it has an id and a log line.
  const log = requestLog(env, options.logStream)
  app.use(log)
  const server = app.getHttpServer()
  server.on('clientError', answerUnreadable(log.logger))
  server.on('connect', answerConnect(log.logger))
  server.on('checkExpectation', app.getHttpAdapter().getInstance()) // otherwise Node answers 417 itself, without a trace

  app.use(helmet({
    contentSecurityPolicy: { useDefaults: false, directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"], baseUri: ["'none'"], formAction: ["'none'"] } },
    strictTransportSecurity: env.NODE_ENV === 'production' ? { maxAge: 31_536_000, includeSubDomains: true } : false,
    xFrameOptions: { action: 'deny' },
    referrerPolicy: { policy: 'no-referrer' },
  }))
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.set({ 'Cache-Control': 'no-store', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()' })
    next()
  })
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.httpVersion === '1.1' && !req.headers.host) return sendProblem(res, 400, 'BAD_REQUEST', 'The Host header is missing')
    if (req.headers.expect && req.headers.expect.toLowerCase() !== '100-continue') return sendProblem(res, 417, 'EXPECTATION_FAILED', 'This expectation is not supported')
    next()
  })
  app.use(onlyThroughProxy(env))
  // The shop's address may not read admin answers, and the other way round.
  app.enableCors((req: Request, cb: (e: null, o: object) => void) => cb(null, {
    origin: isAdminPath(req.path) ? env.ADMIN_ORIGINS : env.CORS_ORIGINS,
    credentials: true, methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'], allowedHeaders: ['Content-Type', 'Idempotency-Key', 'X-CSRF-Token'],
    exposedHeaders: ['X-Request-Id', 'Retry-After', 'RateLimit-Remaining', 'RateLimit-Reset'], maxAge: 600,
  }))
  app.use(baselineLimit(app.get(RateLimiter), env.RATE_LIMIT_PER_MINUTE, env.SHOP_READS_PER_10_SECONDS))
  app.use((req: Request, res: Response, next: NextFunction) => {
    const hasBody = req.headers['transfer-encoding'] !== undefined || Number(req.headers['content-length'] ?? 0) > 0
    // The only routes that take a file. They read the body themselves, after the guard.
    if (req.method === 'POST' && /^\/api\/v1\/admin\/(?:media|excel\/products\/(?:check|apply))\/?$/i.test(req.path)) return next()
    if (hasBody && !req.is('application/json')) return sendProblem(res, 415, 'UNSUPPORTED_MEDIA_TYPE', 'Send application/json')
    next()
  })
  app.useBodyParser('json', { limit: env.BODY_LIMIT_KB * 1024, strict: true })

  app.setGlobalPrefix('api', { exclude: ['health/live', 'health/ready'] })
  app.enableVersioning({ type: VersioningType.URI })
  app.useGlobalPipes(new ValidationPipe({
    whitelist: true, forbidNonWhitelisted: true, forbidUnknownValues: true, transform: true, stopAtFirstError: true,
    transformOptions: { enableImplicitConversion: false }, validationError: { target: false, value: false }, exceptionFactory: validationProblem,
  }))

  if (env.SWAGGER_ENABLED) {
    app.use(DOCS, (_req: Request, res: Response, next: NextFunction) => {
      res.set('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'")
      next()
    })
    SwaggerModule.setup(DOCS, app, buildOpenApi(app), { useGlobalPrefix: false })
  }
  return app
}

export function buildOpenApi(app: NestExpressApplication): OpenAPIObject {
  return SwaggerModule.createDocument(app, new DocumentBuilder().setTitle('Fesgheli API').setVersion('1').build())
}
