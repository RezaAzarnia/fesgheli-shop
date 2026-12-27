import { Module } from '@nestjs/common'
import { expect, it, vi } from 'vitest'
import { startApp } from '../helpers/app.js'

const fail = () => { throw new Error('connect failed: redis://:SECRETVALUE@127.0.0.1:6381, call 09123456789') }
@Module({ providers: [{ provide: 'broken', useFactory: fail }] })
class BrokenModule {}

it('a start that fails says why, without the password in the message', async () => {
  const printed: string[] = []
  const spies = [process.stdout, process.stderr].map((s) => vi.spyOn(s, 'write').mockImplementation((text) => { printed.push(String(text)); return true }))
  try { await expect(startApp({}, { imports: [BrokenModule] })).rejects.toThrow('connect failed') } finally { spies.forEach((s) => s.mockRestore()) }
  expect(printed.join('')).toContain('connect failed')
  expect(printed.join('')).not.toMatch(/SECRETVALUE|0912/)
})
