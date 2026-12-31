// One persistent element per card, moved by springs so an interrupted move keeps its speed.
export const sprites = new Map()
const system = matchMedia('(prefers-reduced-motion: reduce)')
const modes = ['system', 'full', 'reduced']
let mode = localStorage.getItem('motion')
if (!modes.includes(mode)) mode = 'system'
export const motion = {
  get mode() {
    return mode
  },
  get full() {
    return mode === 'full' || (mode === 'system' && !system.matches)
  },
  get systemReduced() {
    return system.matches
  },
  set(next) {
    if (!modes.includes(next)) return
    mode = next
    localStorage.setItem('motion', next)
    apply()
  },
}
const apply = () => (document.documentElement.dataset.motion = motion.full ? 'full' : 'reduced')
system.addEventListener('change', apply)
apply()

const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
let layer = null,
  spinner = null,
  ticking = false,
  last = 0
export const hooks = { land() {}, pointer: { x: 0, y: 0 } }
export function attach(cards, ringElement) {
  layer = cards
  spinner = ringElement
  sprites.clear()
  ring.drawn = ''
  if (!ticking) requestAnimationFrame(frame)
  ticking = true
}
export function detach() {
  layer = spinner = null
  sprites.clear()
}

export function sprite(id, at, faces) {
  const el = document.createElement('div')
  el.className = 'card'
  el.innerHTML = `<i class="shade"></i><div class="body"><div class="front">${faces.front || ''}</div><div class="rear">${faces.back}</div></div>`
  layer.append(el)
  const s = {
    id,
    el,
    shade: el.children[0],
    body: el.children[1],
    x: at.x,
    y: at.y,
    r: at.r || 0,
    s: at.s ?? 1,
    f: at.f ?? 0,
    q: 0,
    lean: 0,
    rx: 0,
    ry: 0,
    v: { x: 0, y: 0, r: 0, s: 0, f: 0, q: 0 },
    to: { x: at.x, y: at.y, r: 0, s: 1, f: 0 },
    z: 1,
    delay: 0,
    phase: Math.random() * 7,
  }
  sprites.set(id, s)
  return s
}
export function drop(s) {
  s.el.remove()
  if (sprites.get(s.id) === s) sprites.delete(s.id)
}
function snap(s) {
  if (!s.held) Object.assign(s, s.to)
  else {
    s.x = s.to.x
    s.y = s.to.y
  }
  Object.assign(s, { q: 0, lean: 0, rx: 0, ry: 0, delay: 0 })
  for (const k in s.v) s.v[k] = 0
}
export function settle() {
  // Resume from the current orientation without replaying turns accumulated offscreen.
  last = performance.now()
  ring.settle()
  for (const s of [...sprites.values()]) {
    s.landing = null
    snap(s)
    if (s.leaving) drop(s)
  }
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) settle()
})

// Turn direction: the ring drifts the way play goes, steps on each turn and flips over on a reversal.
const DRIFT = 16
export const ring = {
  dir: 1,
  angle: 0,
  speed: DRIFT,
  flip: 0,
  flipSpeed: 0,
  bump: 0,
  bumpSpeed: 0,
  running: true,
  drawn: '',
  set(dir, instant) {
    if (dir !== this.dir && !instant) {
      this.speed = dir * 620
      this.bumpSpeed = 3.2
    }
    this.dir = dir
    if (instant) {
      this.angle = 0
      this.settle()
    }
  },
  settle() {
    this.speed = this.running && motion.full ? this.dir * DRIFT : 0
    this.flip = this.dir < 0 ? 180 : 0
    this.flipSpeed = this.bump = this.bumpSpeed = 0
  },
  step() {
    this.speed += this.dir * 190
  },
}
function turnRing(dt, full) {
  const to = ring.dir < 0 ? 180 : 0
  if (!full) Object.assign(ring, { angle: 0, speed: 0, flip: to, flipSpeed: 0, bump: 0, bumpSpeed: 0 })
  else {
    const n = Math.max(1, Math.ceil(dt * 120)),
      h = dt / n
    for (let i = 0; i < n; i++) {
      ring.speed += ((ring.running ? ring.dir * DRIFT : 0) - ring.speed) * (1 - Math.exp(-h * 3.4))
      ring.angle = (ring.angle + ring.speed * h) % 360
      ring.flipSpeed += ((to - ring.flip) * 95 - ring.flipSpeed * 13) * h
      ring.flip += ring.flipSpeed * h
      ring.bumpSpeed += (-ring.bump * 210 - ring.bumpSpeed * 13) * h
      ring.bump += ring.bumpSpeed * h
    }
  }
  const t = `perspective(700px) scale(${(1 + ring.bump).toFixed(3)}) rotate(${ring.angle.toFixed(2)}deg) rotateY(${ring.flip.toFixed(2)}deg)`
  if (ring.drawn !== t) spinner.style.transform = ring.drawn = t
}

function spring(s, key, to, k, ratio, dt) {
  s.v[key] += ((to - s[key]) * k - s.v[key] * 2 * Math.sqrt(k) * ratio) * dt
  s[key] += s.v[key] * dt
}
function frame(now) {
  if (!layer?.isConnected) {
    ticking = false
    return
  }
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000))
  last = now
  const full = motion.full
  if (spinner) turnRing(dt, full)
  for (const s of [...sprites.values()]) {
    if (!full) snap(s)
    else if (s.delay > 0) {
      s.delay -= dt
      s.el.style.opacity = s.hideWait ? 0 : 1
      paint(s, now, full)
      continue
    } else {
      const n = Math.max(1, Math.ceil(dt * 120)),
        h = dt / n,
        k = s.held ? 900 : s.k || 190
      for (let i = 0; i < n; i++) {
        spring(s, 'x', s.to.x, k, s.held ? 0.85 : 0.78, h)
        spring(s, 'y', s.to.y, k, s.held ? 0.85 : 0.78, h)
        spring(s, 'r', s.to.r, 210, 0.6, h)
        spring(s, 's', s.to.s, 320, 0.52, h)
        spring(s, 'f', s.to.f, 130, 0.85, h)
        spring(s, 'q', 0, 520, 0.32, h)
      }
      const ease = 1 - Math.exp(-dt * 14),
        w = s.width || 1,
        p = hooks.pointer,
        near = s.hot || s.held
      s.lean += (clamp(s.v.x * 0.017, -24, 24) - s.lean) * ease
      s.ry += ((near ? clamp((p.x - s.x) / w, -0.7, 0.7) * 34 : 0) - s.ry) * ease
      s.rx += ((near ? clamp((s.y - p.y) / w, -0.8, 0.8) * 24 : 0) - s.rx) * ease
    }
    s.el.style.opacity = 1
    const gap = Math.hypot(s.x - s.to.x, s.y - s.to.y)
    if (s.landing && gap < 9) {
      s.landing = null
      if (full) {
        s.v.q = 3.4
        s.v.s = -1.6
      }
      hooks.land(s)
    }
    if (gap < 9 && !s.held) delete s.el.dataset.flight
    if (s.leaving && gap < 14) {
      drop(s)
      continue
    }
    paint(s, now, full)
  }
  requestAnimationFrame(frame)
}
function paint(s, now, full) {
  const sway = full && s.sway && !s.held ? 1 : 0
  const t = now / 1000 + s.phase
  const r = s.r + s.lean + sway * Math.sin(t * 1.3) * 0.7
  const y = s.y + sway * Math.sin(t * 1.7) * 1.6
  const lift = Math.max(0, s.s - 1) * 60 + (s.held ? 10 : 0) + (s.landing ? 9 : 0)
  const a = `translate3d(${s.x.toFixed(2)}px,${y.toFixed(2)}px,0) translate(-50%,-50%) rotate(${r.toFixed(2)}deg) scale(${(s.s * (1 + s.q)).toFixed(3)},${(s.s * (1 - s.q)).toFixed(3)})`
  const b = `rotateX(${s.rx.toFixed(2)}deg) rotateY(${(s.ry + s.f).toFixed(2)}deg)`
  if (s.a !== a) s.el.style.transform = s.a = a
  if (s.b !== b) s.body.style.transform = s.b = b
  const turn = Math.max(0.05, Math.abs(Math.cos((s.f * Math.PI) / 180)))
  const c = `translate(${(lift * 0.25).toFixed(1)}px,${(4 + lift).toFixed(1)}px) scaleX(${turn.toFixed(2)})`
  if (s.c !== c) s.shade.style.transform = s.c = c
  const z = s.held ? 900 : s.landing || s.leaving ? 500 + s.z : s.z
  if (s.zz !== z) s.el.style.zIndex = s.zz = z
}
