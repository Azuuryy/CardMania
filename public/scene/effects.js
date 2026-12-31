import { motion } from './motion.js'

// One mixer per tab. Card samples share a small WAV, with one sound every 250 ms.
let ctx,
  fx,
  music,
  track,
  stopTimer,
  cards,
  song,
  inGame = false,
  preview = false
let levels = { sound: true, effectsVolume: 75, music: false, musicVolume: 30 }
const last = new Map()
const enabled = () => levels.sound && levels.effectsVolume > 0
const playing = () => (inGame || preview) && levels.music && levels.musicVolume > 0
async function decode(url) {
  const response = await fetch(url)
  if (!response.ok) throw Error('Audio indisponible')
  return ctx.decodeAudioData(await response.arrayBuffer())
}
function sync() {
  if (!ctx) return
  fx.gain.setTargetAtTime(enabled() ? levels.effectsVolume / 100 : 0, ctx.currentTime, 0.008)
  music.gain.setTargetAtTime(playing() ? levels.musicVolume / 100 : 0, ctx.currentTime, 0.06)
  clearTimeout(stopTimer)
  if (!playing() && track) {
    stopTimer = setTimeout(() => {
      track.stop()
      track = null
    }, 240)
  }
  if (document.hidden) return
  if (enabled() && !cards) {
    cards = decode('/audio/cards.wav').catch(() => {
      cards = null
      return null
    })
  }
  if (!playing() || track) return
  if (!song) {
    song = decode('/audio/derniere-donne.mp3')
      .then((buffer) => {
        song = buffer
        sync()
      })
      .catch(() => {
        song = null
      })
  } else if (song.duration) {
    track = ctx.createBufferSource()
    track.buffer = song
    track.loop = true
    track.connect(music)
    track.start()
  }
}
function unlock() {
  if (document.hidden || !window.AudioContext || (!enabled() && !playing())) return
  if (!ctx) {
    try {
      ctx = new AudioContext()
      fx = ctx.createGain()
      music = ctx.createGain()
      music.gain.value = 0
      fx.connect(ctx.destination)
      music.connect(ctx.destination)
      sync()
    } catch {
      ctx = null
      return
    }
  }
  if (ctx.state !== 'running') ctx.resume().catch(() => {})
}
for (const event of ['pointerdown', 'keydown', 'click']) document.addEventListener(event, unlock, true)
document.addEventListener('visibilitychange', () => {
  if (!ctx) return
  if (document.hidden) ctx.suspend().catch(() => {})
  else {
    unlock()
    sync()
  }
})

export function setAudio(values, listen = false) {
  levels = values
  preview = listen
  if (listen) unlock()
  sync()
}
export function tableAudio(active) {
  inGame = active
  if (active && navigator.userActivation?.hasBeenActive) unlock()
  sync()
}
function canPlay() {
  return ctx && enabled() && !document.hidden
}
function tone(from, to, length, volume, delay = 0, type = 'sine') {
  if (!canPlay()) return
  const voice = ctx.createOscillator(),
    gain = ctx.createGain(),
    t = ctx.currentTime + delay
  voice.type = type
  voice.frequency.setValueAtTime(from, t)
  voice.frequency.exponentialRampToValueAtTime(to, t + length)
  gain.gain.setValueAtTime(0, t)
  gain.gain.linearRampToValueAtTime(volume, t + 0.005)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length)
  voice.connect(gain).connect(fx)
  voice.start(t)
  voice.stop(t + length)
}
// Sample index, speed, gain and minimum interval. Browsing a long hand stays quiet.
const cues = {
  hover: [0, 1.42, 0.14, 58],
  up: [0, 1.18, 0.63, 25],
  down: [1, 0.92, 0.54, 25],
  slide: [3, 1.18, 0.6, 75],
  draw: [4, 1.2, 0.98, 36],
  land: [2, 0.94, 0.62, 48],
  deal: [1, 1.16, 0.41, 42],
}
export function cardSound(name) {
  if (!canPlay() || !cards) return
  const [index, speed, volume, interval] = cues[name]
  const at = performance.now()
  if (at - (last.get(name) ?? -Infinity) < interval) return
  last.set(name, at)
  cards.then((buffer) => {
    if (!buffer || !canPlay() || performance.now() - at > 180) return
    const sample = ctx.createBufferSource(),
      gain = ctx.createGain()
    sample.buffer = buffer
    sample.playbackRate.value = speed * (0.955 + Math.random() * 0.09)
    gain.gain.value = volume
    sample.connect(gain).connect(fx)
    sample.start(0, index * 0.25, 0.24)
  })
}
export function clickSound(turn = false) {
  if (turn) {
    tone(523, 523, 0.15, 0.058)
    tone(784, 784, 0.25, 0.048, 0.095)
  } else tone(415, 195, 0.063, 0.029)
}
// Cues describe the operation that actually fired, independent of the game's card names.
export function actionSound(ops) {
  if (!canPlay()) return
  if (ops.includes('reverse')) {
    tone(270, 750, 0.17, 0.08, 0, 'triangle')
    tone(750, 270, 0.21, 0.08, 0.105, 'triangle')
  } else if (ops.includes('skip')) {
    tone(440, 340, 0.1, 0.085, 0, 'triangle')
    tone(260, 175, 0.15, 0.085, 0.09, 'triangle')
  } else if (ops.includes('stackDraw') || ops.includes('nextDraw')) {
    const n = ops.includes('stackDraw') ? 3 : 2
    for (let i = 0; i < n; i++) tone(300 + i * 90, 105 + i * 45, 0.17, 0.095, i * 0.084)
  } else if (ops.includes('choose')) {
    for (const [i, hz] of [523, 659, 784].entries()) tone(hz, hz, 0.24, 0.046, i * 0.062)
  } else if (ops.includes('again')) {
    tone(392, 523, 0.12, 0.064)
    tone(523, 784, 0.17, 0.06, 0.085)
  } else if (ops.includes('peek')) {
    tone(560, 1120, 0.24, 0.048)
  } else if (ops.length) tone(420, 570, 0.16, 0.045)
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
  cardSound('land')
  tone(164, 64, 0.105, 0.096)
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
  setTimeout(() => e.remove(), 1250)
}
export function shake(el) {
  if (motion.full)
    el.animate(
      ['0 0', '-6px 3px', '5px -3px', '-2px 1px', '0 0'].map((translate) => ({ translate })),
      { duration: 280 },
    )
}
