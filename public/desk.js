export const emblems = {
  zap: 'Éclair',
  'repeat-2': 'Inversion',
  ban: 'Interdit',
  'rotate-ccw': 'Écho',
  'layers-plus': 'Pioche',
  palette: 'Palette',
  flame: 'Flamme',
  snowflake: 'Glace',
  crown: 'Couronne',
  gem: 'Gemme',
  bomb: 'Bombe',
  ghost: 'Fantôme',
  sparkles: 'Étincelles',
  shield: 'Bouclier',
  swords: 'Épées',
  heart: 'Cœur',
  moon: 'Lune',
  sun: 'Soleil',
  'dice-5': 'Dé',
  coins: 'Jetons',
}
export const effectIcon = {
  reverse: 'repeat-2',
  again: 'rotate-ccw',
  skip: 'ban',
  choose: 'palette',
  nextDraw: 'layers-plus',
  tokens: 'coins',
  points: 'gem',
}
export function glyph(name) {
  if (!Object.hasOwn(emblems, name) && !['arrow-down-1-0', 'shapes', 'shuffle'].includes(name)) return ''
  return `<svg class="glyph" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><use href="/icons.svg#${name}"/></svg>`
}
export function ordered(hand, mode) {
  if (Array.isArray(mode)) {
    const pos = new Map(mode.map((id, i) => [id, i]))
    return [...hand].sort((a, b) => (pos.get(a.id) ?? mode.length) - (pos.get(b.id) ?? mode.length))
  }
  const rank = (a, b) => b.rank - a.rank
  const suit = (a, b) => a.suit - b.suit
  if (mode === 'rank') return [...hand].sort((a, b) => rank(a, b) || suit(a, b))
  if (mode === 'suit') return [...hand].sort((a, b) => suit(a, b) || rank(a, b))
  return hand
}
