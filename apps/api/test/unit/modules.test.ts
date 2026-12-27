import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, posix } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'

const SRC = fileURLToPath(new URL('../../src', import.meta.url))
/** Programs of their own: they put the whole application together, so nothing else may import them. */
const isProgram = (file: string) => file.endsWith('-cli.ts')

/** Folder → folders it imports from, with one example. Files directly in src put the modules together and belong to none. */
export function graph(files: Map<string, string>) {
  const edges = new Map<string, Map<string, string>>()
  for (const [file, text] of files) {
    const from = file.split('/')[0]!
    if (!file.includes('/') || isProgram(file)) continue
    for (const m of text.matchAll(/(?:from|import)\s*\(?\s*'(\.[^']+)'/g)) {
      const to = posix.normalize(posix.join(posix.dirname(file), m[1]!)), folder = to.includes('/') ? to.split('/')[0]! : `(root) ${to}`
      if (folder !== from) edges.set(from, (edges.get(from) ?? new Map<string, string>()).set(folder, file))
    }
  }
  return edges
}
/** Every circle, as "a > b > a". */
export function circles(edges: Map<string, Map<string, string>>): string[] {
  const found = new Set<string>()
  const walk = (at: string, path: string[]) => {
    const i = path.indexOf(at)
    if (i >= 0) { const c = path.slice(i), k = c.indexOf([...c].sort()[0]!); found.add([...c.slice(k), ...c.slice(0, k), c[k]].join(' > ')); return }
    for (const next of edges.get(at)?.keys() ?? []) walk(next, [...path, at])
  }
  for (const n of edges.keys()) walk(n, [])
  return [...found].sort()
}
const read = (dir: string, base = ''): [string, string][] => readdirSync(dir).flatMap((n) => {
  const p = join(dir, n), name = base + n
  if (name === 'generated') return []
  return statSync(p).isDirectory() ? read(p, `${name}/`) : n.endsWith('.ts') ? [[name, readFileSync(p, 'utf8')] as [string, string]] : []
})

it('modules do not depend on each other in a circle, and none on the files that put them together', () => {
  const edges = graph(new Map(read(SRC)))
  expect(edges.size).toBeGreaterThan(8)
  expect(circles(edges)).toEqual([])
  expect([...edges].flatMap(([a, to]) => [...to].filter(([b]) => b.startsWith('(root)')).map(([b, file]) => `${a} > ${b} in ${file}`))).toEqual([])
})
it('a circle is noticed, also a long one', () => {
  const g = graph(new Map([['a/x.ts', "import { y } from '../b/y.js'"], ['b/y.ts', "export { z } from '../c/z.js'"], ['c/z.ts', "const q = await import('../a/x.js')"], ['c/w-cli.ts', "import '../b/y.js'"]]))
  expect(circles(g)).toEqual(['a > b > c > a'])
})
