import { describe, expect, it } from 'vitest'
import { checkWork, newPuzzle, PUZZLE_MS, zeroBits } from '../../src/auth/proof.js'
import { solve } from '../helpers/auth.js'

const secret = 'not-a-real-one', phone = '+989120000000', now = 1_800_000_000_000
const puzzle = newPuzzle(secret, phone, 8, now), solution = solve(puzzle, 8)
/** The first number that does not solve it. */
const wrong = String([...Array(1_000).keys()].find((n) => zeroBits(puzzle, String(n)) < 8))

describe('sign-in puzzle', () => {
  it('a solved puzzle counts with its bits', () => expect(checkWork(secret, phone, puzzle, solution, now)).toMatchObject({ bits: 8 }))
  it.each([
    ['a wrong solution', puzzle, wrong, phone, now],
    ['no solution', puzzle, undefined, phone, now],
    ['no puzzle', undefined, solution, phone, now],
    ['another number', puzzle, solution, '+989120000001', now],
    ['too late', puzzle, solution, phone, now + PUZZLE_MS],
    ['made easier by the browser', puzzle.replace('.8.', '.0.'), solution, phone, now],
    ['made younger by the browser', puzzle.replace(String(now), String(now + PUZZLE_MS)), solution, phone, now + PUZZLE_MS + 1],
    ['nonsense', '....', '0', phone, now],
  ])('does not count: %s', (_n, p, s, who, at) => expect(checkWork(secret, who, p, s, at)).toBeNull())
  it('does not count when it was made with another secret', () => expect(checkWork('another', phone, puzzle, solution, now)).toBeNull())
})
