// Pure geometry of the table, in pixels of the scene. No DOM here: it is tested under Node.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))

export function layout({
  hand = 0,
  players = 2,
  me = 0,
  stock = false,
  tray = false,
  empty = false,
  slots = 0,
  dock = 60,
  // Hands of team-mates laid open above their portrait: { seat: number of cards }.
  mates = {},
  width,
  height,
}) {
  // A phone on its side has no height to spare: the controls move to a column on the right.
  const flat = height < 430 && width >= 560
  const W = width - (flat ? 196 : 0),
    H = height,
    narrow = W < 700
  const wide = narrow && !flat ? W * (hand > 12 ? 0.19 : 0.215) : W * 0.1
  const cw = clamp(Math.min(wide, H * (flat ? 0.235 : narrow ? 0.13 : 0.155)), 46, 134),
    ch = cw * 1.4
  const pad = narrow ? 10 : 28
  let rows = 1,
    per = hand,
    room = 0
  for (; rows <= 4; rows++) {
    per = Math.ceil(hand / rows)
    room = (W - pad * 2 - cw) / Math.max(1, per - 1)
    if (rows === 4 || room >= (rows < 3 ? 23 : 18)) break
  }
  const step = hand > 1 ? Math.min(cw * (narrow ? 0.66 : 0.8), room) : 0
  const rowGap = ch * (rows > 2 ? 0.36 : 0.5)
  const arc = (rows > 1 ? 6 : 15) * Math.min(1, (per * step) / 700)
  const base = H - ch / 2 - arc - (narrow || flat ? 8 : 14)
  const top = me < 0 ? H - 8 : base - ch / 2 - (rows - 1) * rowGap
  const lift = narrow || flat ? 14 : 22
  const dockY = flat ? 0 : Math.max(0, top - lift - dock)
  const cx = W / 2
  const feltW = Math.min(W * (narrow ? 0.92 : 0.82), 1180)
  const floor = flat ? top - 31 : dockY - (narrow ? 39 : 49)
  const table = { W, cx, flat, narrow, cw, players, me, felt: { w: feltW } }
  const fans = mateFans(table, mates, floor)
  const feltY = Math.max(flat ? 34 : narrow ? 60 : 76, fans.y)
  const felt = {
    w: feltW,
    y: feltY,
    h: Math.max(80, floor - feltY),
  }
  const beside = tray && !narrow
  const below = tray && narrow
  const open = fans.y > 0
  // On a phone on its side, the piles leave the middle to the portrait and its open hand.
  const aside = flat && open && !tray && !slots
  const cy = felt.y + felt.h * (below ? 0.31 : open && !flat ? 0.53 : 0.49)
  let scale = clamp(
    Math.min(narrow ? 1.1 : 1.02, (felt.h * (below ? 0.44 : open ? 0.62 : 0.7)) / ch),
    0.4,
    1.1,
  )
  // On short landscape screens the two portraits share the felt with the piles.
  if (flat) scale = Math.min(scale, Math.max(0.4, (felt.h - (aside ? 30 : 62)) / ch))
  const need = slots ? cw * 1.14 * slots : cw * (stock ? 3 : 1.6)
  scale = Math.min(scale, (felt.w * (beside ? 0.5 : 0.84)) / need)
  const px = aside
    ? cx + felt.w * 0.3
    : cx - (beside ? felt.w * 0.18 : 0) + (stock ? cw * scale * (narrow ? 0.5 : beside ? 0.6 : 0) : 0)
  return {
    W,
    H,
    flat,
    narrow,
    cw,
    ch,
    hand,
    players,
    me,
    rows,
    per,
    step,
    rowGap,
    arc,
    base,
    top,
    dockY,
    felt,
    cx,
    cy,
    px,
    scale,
    slots,
    fans: fans.list,
    stock: { x: px - cw * scale * (aside ? 1.3 : narrow ? 1.45 : 1.75), y: cy, s: scale * 0.92 },
    // With nothing left in the middle, the lists may use the whole felt.
    tray:
      below && empty
        ? { x: cx - felt.w * 0.4, y: felt.y + 44, w: felt.w * 0.8, h: Math.max(60, felt.h - 78) }
        : beside
          ? { x: cx + felt.w * 0.1, y: felt.y + 30, w: felt.w * 0.34, h: felt.h - 60 }
          : { x: cx - felt.w * 0.42, y: felt.y + felt.h * 0.57, w: felt.w * 0.84, h: felt.h * 0.36 },
  }
}
// The felt moves down to leave room for the open hands. Cards shrink before the felt gets too small.
const gapAbove = (L) => (L.flat ? 22 : 32)
function mateFans(L, mates, floor) {
  const list = {}
  const seats = Object.keys(mates).filter((i) => mates[i] > 0)
  if (!seats.length) return { list, y: 0 }
  const { W, cw, flat, narrow } = L
  const least = flat ? 80 : narrow ? 110 : 150
  const down = gapAbove(L) + (flat ? 8 : 12) + 6
  const box = { ...L, mates, felt: { ...L.felt, y: 0, h: 0 } }
  const at = Object.fromEntries(Array.from({ length: L.players }, (_, i) => [i, seat(box, i)]))
  const shape = (w) => {
    let rise = 0
    for (const i of seats) {
      const { side, compact } = at[i]
      let half = side ? Math.min(100, W * 0.22) : Math.min(at[i].x, W - at[i].x) - 5
      for (const j in at) {
        if (j === i || +j === L.me || at[j].side || side) continue
        const d = Math.abs(at[j].x - at[i].x)
        if (mates[j]) half = Math.min(half, d / 2 - 4)
        else if (!compact) half = Math.min(half, d - 48)
      }
      half = Math.max(half, w / 2)
      const n = mates[i]
      let rows = 1
      const room = (r) => (half * 2 - w) / Math.max(1, Math.ceil(n / r) - 1)
      while (rows < (flat ? 1 : 3) && room(rows) < Math.max(11, w * 0.26)) rows++
      list[i] = {
        w,
        rows,
        per: Math.ceil(n / rows),
        n,
        step: Math.min(w * 0.62, room(rows)),
        x: side ? Math.min(W - half - 5, Math.max(half + 5, at[i].x)) : at[i].x,
      }
      if (!side) rise = Math.max(rise, w * (1.76 + (rows - 1) * 0.62) + down)
    }
    return rise
  }
  let w = flat ? Math.min(54, cw * 0.62) : Math.min(80, Math.max(40, cw * (narrow ? 0.68 : 0.6)))
  let y = shape(w)
  while (y > floor - least && w > 26) y = shape((w = Math.max(26, w - 2)))
  return { list, y }
}
export function mateSlot(L, i, k) {
  const { w, rows, per, n, step, x } = L.fans[i]
  const row = Math.floor(k / per),
    count = Math.min(per, n - row * per)
  const u = count > 1 ? ((k % per) / (count - 1)) * 2 - 1 : 0
  return {
    x: x + ((k % per) - (count - 1) / 2) * step,
    y: seat(L, i).y - gapAbove(L) - w * 0.8 - (rows - 1 - row) * w * 0.62 + u * u * w * 0.1,
    r: u * 4,
    s: w / L.cw,
  }
}
export function mateAt(L, x, y) {
  for (const i in L.fans) {
    const { w, n } = L.fans[i]
    for (let k = n - 1; k >= 0; k--) {
      const c = mateSlot(L, +i, k)
      if (Math.abs(x - c.x) <= w / 2 && Math.abs(y - c.y) <= w * 0.7) return { seat: +i, k }
    }
  }
  return null
}
const inRow = (L, row) => Math.min(L.per, L.hand - row * L.per)
// A temporary hand fits between the opposing seats and the local player's badge.
export function inspectionFan(L, count) {
  const { felt, flat, narrow, cw, cx } = L
  const gap = flat ? 4 : 12
  const width = Math.max(100, felt.w - (flat ? 80 : narrow ? 24 : 110))
  const height = Math.max(56, felt.h - (flat ? 74 : narrow ? 108 : 120))
  const centerY = felt.y + felt.h / 2 + (flat ? 2 : 15)
  const rows = Math.max(
    1,
    Math.min(4, Math.ceil(count / Math.max(8, Math.floor(width / 28))), Math.floor(height / 100)),
  )
  const per = Math.ceil(count / rows)
  const card = Math.min(cw * 1.12, height / (1.55 + (rows - 1) * 0.86), width / 2.5)
  const step = Math.min(card * 0.78, (width - card) / Math.max(1, per - 1))
  const first = centerY - (rows - 1) * card * 0.43
  const caption = first - card * 0.7 - gap - 15
  const at = (i) => {
    const row = Math.floor(i / per)
    const n = Math.min(per, count - row * per)
    const col = (i % per) - (n - 1) / 2
    const u = n > 1 ? (col * 2) / (n - 1) : 0
    return {
      x: cx + col * step,
      y: first + row * card * 0.86 + u * u * card * 0.12,
      r: u * 9,
      s: card / cw,
    }
  }
  return { caption, at }
}
export function slot(L, i) {
  const row = Math.floor(i / L.per),
    count = inRow(L, row),
    col = i % L.per
  const u = count > 1 ? (col / (count - 1)) * 2 - 1 : 0
  return {
    x: L.cx + (col - (count - 1) / 2) * L.step,
    y: L.base - (L.rows - 1 - row) * L.rowGap + u * u * L.arc,
    r: u * (L.arc * 0.55),
    row,
  }
}
export function rowAt(L, y) {
  const first = L.base - L.ch / 2 - (L.rows - 1) * L.rowGap
  return clamp(Math.floor((y - first) / L.rowGap), 0, L.rows - 1)
}
// Hit areas follow the resting fan, never the animated cards, so a raised card cannot flicker.
export function hit(L, x, y, near = false) {
  if (!L.hand || (!near && (y < L.top - 14 || x > L.W))) return null
  const row = rowAt(L, y),
    count = inRow(L, row)
  if (count < 1) return null
  const left = L.cx - ((count - 1) / 2) * L.step - L.cw / 2
  if (!near && (x < left - 6 || x > left + (count - 1) * L.step + L.cw + 6)) return null
  return row * L.per + clamp(Math.floor((x - left) / (L.step || L.cw)), 0, count - 1)
}
export function insertion(L, x, y) {
  const row = rowAt(L, y),
    count = Math.max(1, inRow(L, row))
  const first = L.cx - ((count - 1) / 2) * L.step
  return clamp(row * L.per + clamp(Math.round((x - first) / (L.step || 1)), 0, count - 1), 0, L.hand - 1)
}
export function seat(L, i) {
  const n = L.players,
    k = (i - L.me + n) % n
  if (k === 0) return { x: L.cx, y: L.felt.y + L.felt.h, compact: false }
  const { felt, cx, narrow, flat } = L,
    others = n - 1
  const edge = narrow && !flat
  const double = L.me < 0 && edge && others >= 7
  const perSide = double ? 2 : others > 1 ? 1 : 0
  const north = others - perSide * 2
  const y = felt.y - (flat ? 8 : 12)
  const compact = north > 1 && (edge || flat)
  const distance = Math.min(k, n - k)
  if (distance <= perSide) {
    const x = edge ? 28 : Math.max(28, cx - felt.w / 2 - 4)
    const west = k < n / 2
    const offset = double ? felt.h * (distance === 1 ? 0.77 : 0.15) : edge ? 22 : felt.h / 2
    return { x: west ? x : 2 * cx - x, y: felt.y + offset, compact, side: west ? 'west' : 'east' }
  }
  const span = edge ? L.W - (double ? 98 : 140) : felt.w * 0.74
  const spread =
    north > 1 ? Math.min(Object.keys(L.fans || L.mates || {}).length ? 230 : 150, span / (north - 1)) : 0
  return { x: cx + (k - perSide - 1 - (north - 1) / 2) * spread, y, compact }
}
export function place(L, j) {
  const gap = Math.min(L.cw * L.scale * 1.14, (L.felt.w * 0.86) / Math.max(1, L.slots))
  return { x: L.px + (j - (L.slots - 1) / 2) * gap, y: L.cy, s: L.scale }
}
// In a trick, each card stops halfway towards the player who put it down.
export function trick(L, i) {
  const k = (i - L.me + L.players) % L.players
  const a = Math.PI / 2 + (k / L.players) * Math.PI * 2
  const w = L.cw * L.scale
  return {
    x: L.cx + Math.cos(a) * Math.min(w * 1.25, L.felt.w * 0.3),
    y: L.cy + Math.sin(a) * Math.min(w * 0.62, L.felt.h * 0.2),
    r: Math.cos(a) * 9,
    s: L.scale * (L.players > 4 ? 0.74 : 0.84),
  }
}
