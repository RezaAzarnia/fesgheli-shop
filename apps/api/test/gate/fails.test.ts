import { expect, it } from 'vitest'

// Not part of the test suites. CI runs it only for a commit whose message contains the words for the gate proof, and must turn red.
it('fails on purpose', () => expect('gate').toBe('closed'))
