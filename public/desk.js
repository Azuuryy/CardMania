import { paintAt, ink } from './policy.js'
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
export function orderBar(mode, colors) {
  return `<div class="order-bar" role="group" aria-label="Trier ma main">${[
    ['rank', 'Valeur', 'arrow-down-1-0'],
    ['suit', colors ? 'Couleur' : 'Famille', 'shapes'],
  ]
    .map(
      ([key, title, icon]) =>
        `<button type="button" aria-pressed="${mode === key}" data-action="sort-${key}" title="Trier par ${title.toLowerCase()} · recliquer pour rétablir l’ordre initial">${glyph(icon)}${title}</button>`,
    )
    .join('')}</div>`
}
export function announceEffect(view) {
  const felt = document.querySelector('#play .felt')
  if (!felt || !view.trace?.length || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const rule = view.cfg.rules.find((r) => !r.off && view.trace.includes(r.name))
  if (!rule) return
  const label = document.createElement('div')
  label.className = 'impact'
  const op = rule.then[0]?.op
  const suit = view.pile.at(-1)?.suit ?? 0
  label.style.setProperty('--flash', view.cfg.colors ? paintAt(view.cfg, suit) : '#ffe263')
  label.style.setProperty('--ink', ink(label.style.getPropertyValue('--flash')))
  label.dataset.effect = op
  const pulse = document.createElement('span')
  pulse.className = 'shockwave'
  for (let i = 0; i < 16; i++) {
    const spark = document.createElement('i')
    spark.style.setProperty('--angle', i * 22.5 + 'deg')
    pulse.append(spark)
  }
  pulse.style.setProperty('--flash', view.cfg.colors ? paintAt(view.cfg, suit) : '#ffe263')
  felt.append(pulse)
  pulse.onanimationend = (e) => {
    if (e.target === pulse) pulse.remove()
  }
  label.innerHTML = glyph(rule.icon || effectIcon[op] || 'zap')
  label.append(document.createTextNode(view.trace.join(' · ')))
  felt.append(label)
  label.onanimationend = (e) => {
    if (e.target === label) label.remove()
  }
}
