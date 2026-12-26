/** One form for every way people type a mobile number: Persian and Arabic digits, spaces, 0, 98, +98, 0098. Null if it is not Iranian mobile. */
export function normalisePhone(input: string): string | null {
  const s = latinDigits(input).replace(/[\s\-().\u200c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '')
  const m = /^(?:\+98|0098|98|0)?(9\d{9})$/.exec(s)
  return m ? `+98${m[1]}` : null
}
export const latinDigits = (s: string) => s.replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0)).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
export const maskPhone = (p: string) => `${p.slice(0, 6)}***${p.slice(-4)}`
