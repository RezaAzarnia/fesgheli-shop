import { expect, it } from 'vitest'
import { ipSubject } from '../../src/rate-limit/rate-limiter.js'

it.each([
  ['1.2.3.4', '1.2.3.4'], ['::ffff:1.2.3.4', '1.2.3.4'], [undefined, 'unknown'],
  ['2001:db8:1:2:3:4:5:6', '2001:db8:1:2::/64'], ['2001:0db8:1:2::9', '2001:db8:1:2::/64'], ['2001:db8::1', '2001:db8:0:0::/64'], ['fe80::1%eth0', 'fe80:0:0:0::/64'],
])('%s counts as %s', (ip, subject) => expect(ipSubject(ip)).toBe(subject))
