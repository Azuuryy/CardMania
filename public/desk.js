export const emblems = {
  zap: 'Éclair',
  eye: 'Observation',
  'repeat-2': 'Inversion',
  ban: 'Interdit',
  'rotate-ccw': 'Écho',
  'layers-plus': 'Cumul',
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
  peek: 'eye',
  reverse: 'repeat-2',
  again: 'rotate-ccw',
  skip: 'ban',
  choose: 'palette',
  stackDraw: 'layers-plus',
  tokens: 'coins',
  points: 'gem',
}
// Browsers keep the sprite for a day: change the number when the server changes it.
export const sprite = '/icons.svg?v=2'
export function glyph(name) {
  if (
    !Object.hasOwn(emblems, name) &&
    ![
      'arrow-down-1-0',
      'megaphone',
      'shapes',
      'shuffle',
      'hand',
      'eraser',
      'hash',
      'flag',
      'inbox',
      'hand-coins',
      'trophy',
      'crown',
      'star',
      'users',
      'circle-stop',
      'arrow-right',
      'arrow-left',
      'layers',
    ].includes(name)
  )
    return ''
  return `<svg class="glyph" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><use href="${sprite}#${name}"/></svg>`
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
