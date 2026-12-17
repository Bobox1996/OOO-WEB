import type { TeamMember } from '@/types'

export type Member = Omit<TeamMember, 'created_at'> & { backupPortrait?: string }
export type Look = [hat: number, top: number, bottom: number]
export type Slot = 0 | 1 | 2
export type Action = 'Left' | 'Right' | 'Up' | 'Down' | 'KeyA' | 'KeyB'
export type Language = 'en' | 'zh'

export const categories = [
  { key: 'hat', label: 'Headwear', items: ['Club cap', 'Left Bank beret', 'Signal beanie', 'Stereo headphones'] },
  { key: 'top', label: 'Tops', items: ['Studio jersey', 'Racing blouson', 'Banker shirt', 'Sculpted shell'] },
  { key: 'bottom', label: 'Bottoms', items: ['Oatmeal track pants', 'Pleated walnut skirt', 'Utility trousers', 'Tailored shorts'] },
] as const

// Stable IDs keep the right sculpt and a visitor’s outfit after CMS edits and reordering.
const cast: Record<string, [number, Look]> = {
  '0f27c69d-2229-486c-a1c2-ad33fb9cb35d': [0, [0, 0, 0]],
  '82e517ff-cca8-4cf6-98ae-1d0e0acbfc56': [1, [0, 1, 1]],
  'dc071172-e7ac-495c-aad4-4efc75e54baa': [2, [0, 2, 3]],
  'fea1b03c-b1b1-4703-9cfe-4e6ca60eb970': [3, [0, 3, 2]],
  'bd4f103a-4686-4f3f-adc5-57a8558c556c': [4, [0, 1, 3]],
  'f60f3737-ae91-4722-ba8c-fcf7efbd1575': [5, [0, 3, 0]],
  'ef0cac7f-5f89-414d-81c0-8fa8589c48bf': [6, [0, 2, 1]],
}

export function costume(id: string) {
  // New records can still use the fitting room before a custom sculpt is added.
  const [model, initial] = cast[id] ?? [1, [0, 0, 2]]
  return { model, initial }
}

export function readLook(id: string): Look {
  try {
    const look: unknown = JSON.parse(localStorage.getItem('ooo:look:' + id) || 'null')
    if (Array.isArray(look) && look.length === 3 &&
      look.every((v, i) => Number.isInteger(v) && v >= 0 && v <= (i ? 3 : 4))) return look as Look
  } catch { /* Storage is optional in embedded/private browsing. */ }
  return costume(id).initial
}

export function inLanguage(text: string | null, lang: Language) {
  const clean = (text || '').replace(/[\u200B\uFEFF]/g, '').trim()
  const paragraphs = clean.split(/\n\s*\n/)
  const firstChinese = paragraphs.findIndex(p => /[\u3400-\u9fff]/.test(p))
  if (firstChinese <= 0) return clean
  return (lang === 'en' ? paragraphs.slice(0, firstChinese) : paragraphs.slice(firstChinese)).join('\n\n')
}

// The CMS uses hard line breaks for both sentence boundaries and soft wraps.
// Flow short previews on narrow displays, leaving the full text untouched.
export function preview(text: string, lang: Language) {
  if (!text) return ''
  if (lang === 'zh') return text.replace(/\n+(?=是)/g, '').replace(/(?<=[\u3400-\u9fff])\n+/g, '，')
  return text.trim().replace(/ *\n+(?=we\b)/g, ', ')
    .replace(/(?<=[a-z]) *\n+(?=[A-Z])/g, '. ').replace(/\n+/g, ' ').replace(/([a-z])$/, '$1.')
}

export function names(member: Member) {
  const full = (member.first_name + ' ' + member.last_name).replace(/\u200B/g, '').trim()
  const separator = full.search(/[\u3400-\u9fff]/)
  return separator > 0 ? [full.slice(0, separator).trim(), full.slice(separator)] : [full, '']
}

export function mod(x: number, total: number) {
  return (x % total + total) % total
}

export function distance(index: number, cursor: number, total: number) {
  return mod(index - cursor + total / 2, total) - total / 2
}

// Tilt the floor circle towards the viewer. Slightly redistribute its angles
// to keep the two figures nearest each edge visually separate.
export function orbit(index: number, cursor: number, total: number) {
  const phase = distance(index, cursor, total) * 2 * Math.PI / total
  const angle = phase - .085 * Math.sin(phase)
  const depth = (1 - Math.cos(angle)) / 2
  return {
    x: Math.sin(angle),
    depth,
    size: .38 + .266 * (1 - depth) ** 2 + .354 * Math.exp(-9 * depth),
    opacity: 1 - .39 * depth - .22 * (1 - Math.exp(-10 * depth)),
  }
}
