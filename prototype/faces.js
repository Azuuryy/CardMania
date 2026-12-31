import { paintAt, definitions } from '/engine/policy.js'
import { effectIcon } from '/engine/desk.js'

const ink = '#161420',
  white = '#fffbee',
  red = '#ff4b45',
  yellow = '#ffda47'
const g = (x, y, a, s, c) => `<g transform="translate(${x} ${y}) rotate(${a}) scale(${s})">${c}</g>`
const p = (d, fill, sw = 0) =>
  `<path d="${d}" fill="${fill}" stroke="${ink}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round"/>`
const shapes = {
  '♠': 'M0-57C-13-34-54-18-54 9A29 29 0 0 0-7 32Q-9 47-22 54L22 54Q9 46 7 32A29 29 0 0 0 54 9C54-18 13-34 0-57Z',
  '♥': 'M0 50Q-56 12-56-15C-56-48-21-60 0-32C21-60 56-48 56-15Q56 12 0 50Z',
  '♣': 'M-9 22A27 27 0 1 1-24-14A27 27 0 1 1 24-14A27 27 0 1 1 9 22Q10 44 22 53H-22Q-10 44-9 22Z',
  '♦': 'M0-58Q16-24 46 0Q16 24 0 58Q-16 24-46 0Q-16-24 0-58Z',
}
const star = 'M0-56L17-20L56-14L28 14L34 52L0 34L-34 52L-28 14L-56-14L-17-20Z'
const smile = (c, wink) =>
  `<g fill="${c}"><ellipse cx="-13" cy="-5" rx="5" ry="10"/>${wink ? '' : '<ellipse cx="13" cy="-5" rx="5" ry="10"/>'}</g>` +
  `<path d="M-19 11Q0 32 19 11${wink ? 'M6-4Q13-10 21-4' : ''}" fill="none" stroke="${c}" stroke-width="4.5" stroke-linecap="round"/>`
const crown =
  p('M-34 12L-40-20L-19-5L0-30L19-5L40-20L34 12Z', yellow, 5) + `<circle cy="-2" r="5" fill="${red}"/>`
const tiara =
  p('M-32 10Q-30-6-16-8Q-10-28 0-30Q10-28 16-8Q30-6 32 10Q0 0-32 10Z', '#ffacd3', 5) +
  `<circle cy="-12" r="5" fill="${white}"/>`
const cap =
  p('M-36 10Q-30-24 6-24Q30-20 36 10Q0-2-36 10Z', '#80bfff', 5) +
  p('M16-18Q30-46 50-44Q46-22 22-10Z', '#69dfbe', 5)
const hats = { V: cap, D: tiara, R: crown }
const text = (x, y, size, t, fill, sw = 0, extra = '') =>
  `<text x="${x}" y="${y}" font-size="${size}" font-weight="1000" text-anchor="middle" fill="${fill}" stroke="${ink}" stroke-width="${sw}" stroke-linejoin="round" paint-order="stroke" ${extra}>${t}</text>`
const frame = (bg, body) =>
  `<svg viewBox="0 0 100 140" aria-hidden="true"><rect x="2" y="2" width="96" height="136" rx="11" fill="${bg}" stroke="${ink}" stroke-width="4"/>${body}</svg>`
const twice = (c) => c + `<g transform="rotate(180 50 70)">${c}</g>`

function classic(c) {
  const isRed = c.symbol === '♥' || c.symbol === '♦'
  const tone = isRed ? red : ink
  const shape = shapes[c.symbol] || star
  // The index stays inside the left quarter: it is all that shows in a packed hand.
  const corner =
    `<text x="7" y="28" font-size="${c.value.length > 1 ? 25 : 28}" letter-spacing="${c.value.length > 1 ? -3 : 0}" font-weight="1000" fill="${tone}">${c.value}</text>` +
    g(16, 42, 0, 0.17, p(shape, tone))
  const face = 'VDRA'.includes(c.value)
  const middle =
    g(
      54,
      78,
      0,
      face ? 0.66 : 0.62,
      p(shape, tone, isRed ? 5 : 0) +
        (face ? g(0, 6, 0, 0.95, smile(isRed ? ink : white, c.value === 'V')) : ''),
    ) +
    (face
      ? hats[c.value]
        ? g(56, 43, 7, 0.66, hats[c.value])
        : ''
      : text(54, 91, c.value.length > 1 ? 33 : 38, c.value, white, isRed ? 7 : 0))
  return frame(white, twice(corner) + middle)
}
export function rulesOf(c, cfg) {
  return cfg.rules.filter(
    (r) =>
      !r.off &&
      r.on === 'play' &&
      r.when.some(
        (v) =>
          !v.not &&
          ((v.test === 'card' && v.value === c.actionId) ||
            (v.test === 'value' && v.value === c.value) ||
            (v.test === 'wild' && c.type === 'wild')),
      ),
  )
}
function coloured(c, cfg) {
  const rules = rulesOf(c, cfg),
    effect = rules.flatMap((r) => r.then)[0]
  const def = definitions(cfg).find((a) => a.id === c.actionId)
  const wild = c.type === 'wild'
  const name =
    rules.find((r) => r.icon)?.icon || def?.icon || effectIcon[effect?.op] || (def ? 'zap' : '')
  const use = (x, y, s) =>
    ['#161420', white]
      .map(
        (col, i) =>
          `<svg x="${x - s / 2}" y="${y - s / 2 + (i ? 0 : s * 0.04)}" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="${col}" stroke-width="${i ? 2.6 : 6}" stroke-linecap="round" stroke-linejoin="round" overflow="visible"><use href="/icons.svg#${name}"/></svg>`,
      )
      .join('')
  const plus = effect?.op === 'nextDraw' ? '+' + effect.value : ''
  const small = plus || (name ? '' : c.value)
  const corner = small ? text(18, 28, 23, small, white, 6) : use(18, 20, 17)
  const big = small
    ? text(50, plus ? 88 : 95, plus ? 50 : 70, small, white, 10, 'transform="rotate(-6 50 70)"')
    : use(50, 70, 48)
  const quarters = ['M50 70L-20 0H120Z', 'M50 70L120 0V140Z', 'M50 70L120 140H-20Z', 'M50 70L-20 140V0Z']
  const bg = wild
    ? `<clipPath id="w${c.id}"><rect x="4" y="4" width="92" height="132" rx="9"/></clipPath><g clip-path="url(#w${c.id})">${quarters.map((d, i) => `<path d="${d}" fill="${paintAt(cfg, i)}"/>`).join('')}<circle class="flood" cx="50" cy="70" r="88"/></g>`
    : ''
  const plate = `<ellipse cx="50" cy="70" rx="35" ry="49" transform="rotate(24 50 70)" fill="${wild ? ink : '#fff'}" opacity="${wild ? 1 : 0.32}"/>`
  return frame(wild ? ink : paintAt(cfg, c.suit), bg + plate + twice(corner) + big)
}
export const front = (c, cfg) => (cfg.colors ? coloured(c, cfg) : classic(c))
export const back = `<svg viewBox="0 0 100 140" aria-hidden="true"><rect x="2" y="2" width="96" height="136" rx="11" fill="${white}" stroke="${ink}" stroke-width="4"/><rect class="back-fill" x="10" y="10" width="80" height="120" rx="6" stroke="${ink}" stroke-width="3"/>${[
  [24, 28],
  [76, 28],
  [24, 112],
  [76, 112],
]
  .map(([x, y]) =>
    g(x, y, 45, 1, `<rect x="-5" y="-5" width="10" height="10" fill="${white}" opacity=".55"/>`),
  )
  .join('')}${g(50, 70, 0, 0.52, p(shapes['♠'], white, 7) + g(0, 7, 0, 0.95, smile(ink)))}</svg>`
export const describe = (c, cfg) =>
  [
    c.value,
    c.type === 'wild' ? 'Joker' : c.symbol,
    ...(cfg.colors ? rulesOf(c, cfg).map((r) => r.name) : []),
  ]
    .filter(Boolean)
    .join(' ')
