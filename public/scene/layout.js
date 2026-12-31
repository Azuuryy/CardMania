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
  const top = base - ch / 2 - (rows - 1) * rowGap
  const lift = narrow || flat ? 14 : 22
  const dockY = flat ? 0 : Math.max(0, top - lift - dock)
  const feltY = flat ? 34 : narrow ? 60 : 76
  const felt = {
    w: Math.min(W * (narrow ? 0.92 : 0.82), 1180),
    y: feltY,
    h: Math.max(80, (flat ? top : dockY) - feltY - (flat ? 31 : narrow ? 39 : 49)),
  }
  const cx = W / 2
  const beside = tray && !narrow
  const below = tray && narrow
  const cy = felt.y + felt.h * (below ? 0.31 : 0.49)
  let scale = clamp(Math.min(narrow ? 1.1 : 1.02, (felt.h * (below ? 0.44 : 0.7)) / ch), 0.4, 1.1)
  // On short landscape screens the two portraits share the felt with the piles.
  if (flat) scale = Math.min(scale, Math.max(0.4, (felt.h - 62) / ch))
  const need = slots ? cw * 1.14 * slots : cw * (stock ? 3 : 1.6)
  scale = Math.min(scale, (felt.w * (beside ? 0.5 : 0.84)) / need)
  const px =
    cx - (beside ? felt.w * 0.18 : 0) + (stock ? cw * scale * (narrow ? 0.5 : beside ? 0.6 : 0) : 0)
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
    stock: { x: px - cw * scale * (narrow ? 1.45 : 1.75), y: cy, s: scale * 0.92 },
    // With nothing left in the middle, the lists may use the whole felt.
    tray:
      below && empty
        ? { x: cx - felt.w * 0.4, y: felt.y + 44, w: felt.w * 0.8, h: Math.max(60, felt.h - 78) }
        : beside
          ? { x: cx + felt.w * 0.1, y: felt.y + 30, w: felt.w * 0.34, h: felt.h - 60 }
          : { x: cx - felt.w * 0.42, y: felt.y + felt.h * 0.57, w: felt.w * 0.84, h: felt.h * 0.36 },
  }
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
  const sides = others > 1
  const north = others - (sides ? 2 : 0)
  const y = felt.y - (flat ? 8 : 12)
  const edge = narrow && !flat
  const compact = north > 1 && (edge || flat)
  if (sides && (k === 1 || k === n - 1)) {
    const x = edge ? 28 : Math.max(28, cx - felt.w / 2 - 4)
    return {
      x: k === 1 ? x : 2 * cx - x,
      y: edge ? felt.y + 22 : felt.y + felt.h / 2,
      compact,
      side: k === 1 ? 'west' : 'east',
    }
  }
  const spread = north > 1 ? Math.min(150, (edge ? L.W - 140 : felt.w * 0.74) / (north - 1)) : 0
  return { x: cx + (k - (sides ? 2 : 1) - (north - 1) / 2) * spread, y, compact }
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
