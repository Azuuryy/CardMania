const ink = '#161420',
  yellow = '#ffda47',
  red = '#ff564f',
  lilac = '#b098ff',
  mint = '#5de1b6',
  white = '#fffbee'
const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('')
const svg = (box, content) =>
  `<svg viewBox="${box}" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" stroke-linecap="round" stroke-linejoin="round">${content}</svg>`
const g = (x, y, a, s, content) =>
  `<g transform="translate(${x} ${y}) rotate(${a}) scale(${s})">${content}</g>`
const path = (d, fill = ink, stroke = 'none', w = 3) =>
  `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${w}"/>`
const line = (d, c = ink, w = 4) => path(d, 'none', c, w)
const circle = (x, y, r, c, stroke = 'none', w = 3) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" stroke="${stroke}" stroke-width="${w}"/>`
const rect = (x, y, w, h, r, c, stroke = ink, sw = 4) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}" stroke="${stroke}" stroke-width="${sw}"/>`
const spade =
  'M0-57 C-13-34-54-18-54 9 A29 29 0 0 0-7 32 Q-9 47-22 54 L22 54 Q9 46 7 32 A29 29 0 0 0 54 9 C54-18 13-34 0-57Z'
const heart = 'M0 50 Q-56 12-56-15 C-56-48-21-60 0-32 C21-60 56-48 56-15 Q56 12 0 50'
const star = 'M0-56L17-20L56-14L28 14L34 52L0 34L-34 52L-28 14L-56-14L-17-20Z'
const sparkle = (x, y, s, c, a = 0) =>
  g(x, y, a, s, path('M0-26Q3-3 21 0Q3 3 0 26Q-3 3-21 0Q-3-3 0-26', c))
const crown = () =>
  path('M-54-33L-23-12L0-44L23-12L54-33L41 17Q0 9-41 17Z', yellow, ink, 4) +
  path('M-43 13Q0 5 43 13L41 25Q0 18-41 25Z', '#ff9e26', ink, 4) +
  circle(-54, -33, 6, yellow, ink) +
  circle(54, -33, 6, yellow, ink) +
  circle(0, -44, 7, yellow, ink) +
  path('M0-21L9-9L0 3L-9-9Z', red, ink)
function face(c) {
  return (
    `<g fill="${c}"><ellipse cx="-11" cy="-6" rx="4.3" ry="9"/><ellipse cx="11" cy="-6" rx="4.3" ry="9"/></g>` +
    line('M-18 8Q0 30 18 8M-20 11L-15 6M15 6L20 11', c, 3.8)
  )
}
function chip(color, mid) {
  return (
    circle(0, 6, 45, ink, ink, 4) +
    circle(0, 0, 45, color, ink, 4) +
    repeat(8, (i) => g(0, 0, 45 * i, 1, path('M-7-43H7L5-30H-5Z', white))) +
    circle(0, 0, 31, color, ink, 3) +
    circle(0, 0, 24, 'none', ink, 1.4) +
    g(0, 0, 0, 0.32, path(mid, ink))
  )
}
const card = (bg, main, corner = '') =>
  rect(-87, -115, 180, 254, 19, ink) +
  rect(-90, -125, 180, 254, 18, bg) +
  main +
  g(-68, -88, 0, 1, corner) +
  g(68, 92, 180, 1, corner)
function mark(rank, suit, c) {
  return (
    `<text fill="${c}" font-weight="950" font-size="29" text-anchor="middle">${rank}</text>` +
    g(0, 16, 0, 0.19, path(suit, c))
  )
}
const ace = card(
  white,
  g(0, 14, 0, 1.29, path(spade) + g(0, 7, 0, 1, face(white))) + g(-12, -57, -14, 0.62, crown()),
  mark('A', spade, ink),
)
const king = card(
  '#ff817d',
  g(0, 0, 0, 1.16, path(heart, '#fa3839', ink, 4) + path('M-41-14Q-39-29-24-30', 'none', white, 6)),
  mark('K', heart, ink),
)
const jack = card(
  lilac,
  g(0, 0, 0, 1.2, path(star, yellow, ink, 4) + g(0, 3, 0, 0.82, face(ink))),
  mark('J', star, ink),
)
export function hero() {
  return svg(
    '0 0 620 400',
    `<ellipse cx="311" cy="359" rx="194" ry="14" fill="#080810" opacity=".55"/>` +
      line('M89 151L52 140M94 133L66 104M112 120L97 91', white, 5) +
      line('M493 114L515 85M508 127L544 111', white, 5) +
      sparkle(183, 54, 0.85, yellow, 9) +
      sparkle(206, 36, 0.32, white) +
      sparkle(552, 264, 1.03, yellow, 8) +
      sparkle(572, 242, 0.38, white) +
      sparkle(56, 265, 0.63, lilac, -10) +
      sparkle(433, 344, 0.5, white) +
      g(194, 204, -24, 0.96, king) +
      g(440, 193, 21, 0.98, jack) +
      g(300, 178, -5, 1.08, ace) +
      g(147, 314, -20, 1.06, chip(yellow, spade)) +
      g(490, 295, 14, 0.86, chip(mint, star)) +
      g(399, 32, 19, 0.32, path(heart, red)) +
      g(87, 228, -15, 0.7, path('M0-16L11 0L0 16L-11 0Z', mint)) +
      circle(510, 178, 4, white) +
      circle(253, 354, 5, lilac) +
      circle(127, 75, 4, red) +
      circle(65, 305, 3, yellow),
  )
}
const sun = card(
  '#ffe383',
  rect(-77, -112, 154, 228, 12, 'none', ink, 2) +
    repeat(16, (i) => g(0, 0, 22.5 * i, 1, line('M0-45V-63', ink, 4))) +
    circle(0, 0, 37, '#ff9348', ink, 4) +
    face(ink) +
    sparkle(-50, -80, 0.6, ink) +
    sparkle(50, 80, 0.6, ink),
)
const moon = card(
  '#393064',
  rect(-77, -112, 154, 228, 12, 'none', lilac, 2) +
    path('M8-58A60 60 0 1 0 51 32Q-35 42 8-58', white, ink, 4) +
    sparkle(37, -34, 1, yellow) +
    sparkle(-50, -76, 0.55, white) +
    sparkle(44, 78, 0.4, white),
)
const prism = (color, n) =>
  card(
    color,
    `<ellipse rx="65" ry="91" fill="${white}" transform="rotate(25)"/><text y="38" font-weight="1000" font-size="112" text-anchor="middle" fill="${color}" stroke="${ink}" stroke-width="4">${n}</text>`,
    g(0, -3, 0, 0.25, path(star, white)),
  )
const die =
  rect(-42, -40, 87, 91, 16, ink) +
  rect(-44, -45, 88, 88, 15, white) +
  circle(-23, -24, 8, ink) +
  circle(22, 22, 8, ink) +
  circle(0, 0, 8, ink) +
  circle(-23, 22, 8, ink) +
  circle(22, -24, 8, ink)
export function tile(key) {
  const designs = {
    president: g(92, 125, -21, 0.64, king) + g(187, 121, 15, 0.65, ace) + g(132, 61, -10, 0.93, crown()),
    tarot: g(98, 100, -15, 0.65, moon) + g(181, 110, 15, 0.65, sun) + sparkle(223, 16, 0.5, ink),
    prisme:
      g(80, 124, -26, 0.6, prism('#519dff', '4')) +
      g(197, 119, 24, 0.6, prism(yellow, '2')) +
      g(136, 102, -6, 0.68, prism('#61d6a5', '7')),
    libre:
      g(124, 109, -14, 0.64, card('#8b77ff', g(0, 0, 0, 0.95, path(spade, white)))) +
      g(189, 76, 15, 1.06, die) +
      g(78, 116, -12, 1, chip(red, star)) +
      g(157, 129, 12, 0.87, chip(yellow, spade)),
  }
  return svg(
    '0 0 272 143',
    sparkle(25, 55, 0.55, ink, 10) + sparkle(246, 84, 0.58, ink, -10) + designs[key],
  )
}
export const logo = svg(
  '0 0 48 46',
  g(16, 23, -19, 1, rect(-12, -17, 24, 34, 4, yellow, ink, 2)) +
    g(30, 23, 11, 1, rect(-14, -19, 28, 38, 5, yellow, ink, 2.4) + g(0, 0, 0, 0.16, path(spade))),
)
export const colors = ['#ffda47', '#bba4ff', '#ff8276', '#69dfbe', '#80bfff', '#ffacd3']
export const avatar = (i) =>
  svg('0 0 44 44', circle(22, 22, 22, colors[i]) + g(22, 23, i % 2 ? 7 : -7, 0.72, face(ink)))
const icons = {
  plus: 'M12 5V19M5 12H19',
  enter: 'M14 4H20V20H14M3 12H15M10 7L15 12L10 17',
  down: 'M6 9L12 15L18 9',
  arrow: 'M6 18L18 6M6 6H18V18',
  close: 'M6 6L18 18M6 18L18 6',
  users:
    'M15 20V18C15 13 3 13 3 18V20M12.5 8A3.5 3.5 0 1 1 5.5 8A3.5 3.5 0 1 1 12.5 8M16 5Q21 8 16 11M18 15Q22 16 21 20',
  help: 'M22 12A10 10 0 1 1 2 12A10 10 0 1 1 22 12M9 9A3 3 0 1 1 14 11Q12 12 12 14M12 17V17.1',
  cards: 'M10 4H20V20H10ZM6 5L2 7L6 19',
  edit: 'M4 20L5 15L17 3L21 7L9 19ZM14 6L18 10',
  copy: 'M9 9H20V21H9ZM15 5V3H4V15H5',
  sound: 'M3 9H7L12 5V19L7 15H3ZM16 9Q19 12 16 15M19 5Q25 12 19 19',
  mute: 'M3 9H7L12 5V19L7 15H3ZM16 10L21 15M21 10L16 15',
  send: 'M3 4L22 12L3 20L6 12ZM6 12H21',
  back: 'M20 12H4M11 5L4 12L11 19',
  save: 'M6 3H18V21L12 17L6 21Z',
  play: 'M6 4L20 12L6 20Z',
  check: 'M4 12L10 18L20 6',
  search: 'M18 10A8 8 0 1 1 2 10A8 8 0 1 1 18 10M16 16L22 22',
  settings:
    'M3 7H8M12 7H21M3 17H13M17 17H21M12 7A2 2 0 1 1 8 7A2 2 0 1 1 12 7M17 17A2 2 0 1 1 13 17A2 2 0 1 1 17 17',
}
export const icon = (name) => svg('0 0 24 24', line(icons[name], 'currentColor', 2))
