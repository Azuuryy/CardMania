import { motion } from './motion.js'

export const audio = { on: true }
let ctx
export function tone(from, to, time, gain = 0.05, type = 'triangle') {
  if (!audio.on || !window.AudioContext || !navigator.userActivation?.hasBeenActive) return
  ctx ??= new AudioContext()
  const o = ctx.createOscillator(),
    g = ctx.createGain(),
    t = ctx.currentTime
  o.type = type
  o.frequency.setValueAtTime(from, t)
  o.frequency.exponentialRampToValueAtTime(to, t + time)
  g.gain.setValueAtTime(gain, t)
  g.gain.exponentialRampToValueAtTime(0.0001, t + time)
  o.connect(g).connect(ctx.destination)
  o.start()
  o.stop(t + time)
}
export function puff(fx, x, y, colour, n, reach) {
  if (!motion.full) return
  for (let i = 0; i < n; i++) {
    const e = document.createElement('i'),
      a = (i / n) * Math.PI * 2 + 0.3
    e.className = 'puff'
    e.style.cssText = `left:${x}px;top:${y}px;background:${colour}`
    fx.append(e)
    e.animate(
      [
        { transform: 'translate(-50%,-50%) scale(1)' },
        { transform: `translate(${Math.cos(a) * reach}px,${Math.sin(a) * reach * 0.8}px) scale(0)` },
      ],
      { duration: 420 + (i % 3) * 90, easing: 'cubic-bezier(.1,.8,.3,1)' },
    ).onfinish = () => e.remove()
  }
}
export function thud(felt) {
  tone(190, 60, 0.13, 0.12, 'sine')
  if (motion.full)
    felt.animate([{ translate: '0 0' }, { translate: '0 4px' }, { translate: '0 0' }], {
      duration: 170,
      easing: 'ease-out',
    })
}
export function shout(fx, text, y) {
  const e = document.createElement('div')
  e.className = 'impact'
  e.textContent = text
  e.style.top = y + 'px'
  fx.append(e)
  tone(330, 880, 0.22, 0.06, 'square')
  setTimeout(() => e.remove(), 1250)
}
export function shake(el) {
  if (motion.full)
    el.animate(
      ['0 0', '-6px 3px', '5px -3px', '-2px 1px', '0 0'].map((translate) => ({ translate })),
      { duration: 280 },
    )
}
