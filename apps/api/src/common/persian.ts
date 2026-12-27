/**
 * A name as it is shown and stored: Persian letters instead of the Arabic ones some keyboards give, one space between words,
 * a half-space only between two letters, and nothing invisible. The database refuses names that are not like this.
 * Invisible characters go first: what stands around them may then become one letter.
 */
export const cleanName = (s: string) => s
  .replace(/[\p{Cs}\u00ad\u061c\u0640\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]|\u200d|[\ufe00-\ufe0f]/gu, '').normalize('NFC')
  .replace(/[يى]/g, 'ی').replace(/ك/g, 'ک')
  .replace(/\u200c+/g, '\u200c').replace(/[\s\p{Cc}\u200c]*[\s\p{Cc}][\s\p{Cc}\u200c]*/gu, ' ').replace(/^[ \u200c]+|[ \u200c]+$/g, '')
