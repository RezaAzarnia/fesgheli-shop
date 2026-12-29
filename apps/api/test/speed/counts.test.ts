import { describe, expect, it } from 'vitest'
import { countFacets } from '../../src/shop/facets.js'
import { AGES } from '../../src/shop/filters.js'
import type { ShopQueryDto } from '../../src/shop/shop.dto.js'
import { build } from '../../src/shop/snapshot.js'

// Here and not among the other tests: it measures time, and beside three other test workers it measured how busy the machine was
// (run 42: 21 ms on a slow machine for what took 4 to 10 ms before, with the same code). The limits are the same.
describe('size', () => {
  const lists = (n: number) => ({
    goods: Array.from({ length: n }, (_, i): [number, string | null, string | null, string[], string[], [number, number, string, string, number | null, number | null][]] => [i, (['GIRLS', 'BOYS', 'UNISEX', null] as const)[i % 4]!, `b-${i % 20}`, [`c-${i % 12}`, `c-${i % 7}`], [`FABRIC:${i % 8}`, `SEASON:${i % 4}`], Array.from({ length: 5 }, (_x, k) => [1000 * (1 + (i * 7 + k) % 90), i % 4, `z-${(i + k) % 10}`, `f-${(i + k) % 8}`, k * 3, k * 3 + 3])]),
    categories: Array.from({ length: 12 }, (_, i): [string, string, number] => [`c-${i}`, `c-${i}`, i]), brands: Array.from({ length: 20 }, (_, i): [string, string] => [`b-${i}`, `b-${i}`]), attributes: [], sizes: [], colors: [],
  })
  it.each([5_000, 50_000])('%i products: memory in a fixed measure for each variant, counted in a few milliseconds', (n) => {
    const s = build(lists(n), 0), bytes = Object.values(s).reduce((sum: number, x) => sum + (ArrayBuffer.isView(x) ? x.byteLength : 0), 0), q = { facets: 'true', gender: 'GIRLS', age: [AGES[1]], minPriceIrr: '5000', inStock: 'true' } as ShopQueryDto, times: number[] = []
    for (let i = 0; i < 40; i++) { const t = performance.now(); countFacets(s, q, null); times.push(performance.now() - t) }
    const half = times.sort((a, b) => a - b)[20]!; process.stdout.write(`counts in memory, ${n} products: ${(bytes / 1e6).toFixed(2)} MB, half of the counts in ${half.toFixed(1)} ms\n`); expect(bytes).toBeLessThan(n * 5 * 40); expect(half).toBeLessThan(n / 250)
  })
})
