/**
 * A name as it is shown and stored: Persian letters and digits instead of the Arabic ones some keyboards give, one space between words,
 * a half-space only between letters or digits, and nothing invisible. Two names that look alike become the same text.
 * Invisible characters go first: what stands around them may then become one letter.
 */
export const cleanName = (s: string) => s
  .replace(/(?!\u200c)[\p{Cs}\p{Default_Ignorable_Code_Point}\u0640\u2800]/gu, '')
  .replace(/[\ufb50-\ufdff\ufe70-\ufefc]/g, (c) => c.normalize('NFKC')).normalize('NFC')
  .replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/ۀ/g, 'ه\u0654').replace(/[٠-٩]/g, (d) => String.fromCharCode(d.charCodeAt(0) + 0x90))
  .replace(/[\s\p{Cc}\u200c]+/gu, (run) => (/^\u200c+$/.test(run) ? '\u200c' : ' ')) // one pass: the time grows with the length, never with its square
  .replace(/(?<![\p{L}\p{M}\p{N}])\u200c|\u200c(?![\p{L}\p{N}])/gu, '').replace(/^ | $/g, '').normalize('NFC')
