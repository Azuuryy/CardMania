// The table itself: cards that persist, gestures, every game at two sizes, motion settings.
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { AsyncLocalStorage } from 'node:async_hooks'
import assert from 'node:assert/strict'
import { presets } from '../public/games.js'
import { canBot } from '../public/rules.js'
import { required } from '../public/teams.js'

const server = spawn(process.execPath, ['server.js'], {
  env: { ...process.env, PORT: '0', HOST: '127.0.0.1', CARDMANIA_DB: ':memory:' },
})
const [output] = await once(server.stdout, 'data')
const url = 'http://127.0.0.1:' + output.toString().trim().split(' ').at(-1)
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' })
const errors = []
// Each parallel scenario owns its browser contexts, including the other seats in a room.
const contexts = new AsyncLocalStorage()

async function open(width, height, options = {}, path = '/') {
  const context = await browser.newContext({ viewport: { width, height }, ...options })
  contexts.getStore().push(context)
  const p = await context.newPage()
  p.setDefaultTimeout(process.env.CI ? 12000 : 5000)
  p.on('pageerror', (e) => errors.push(e.stack))
  if (options.fast)
    await p.addInitScript(() => {
      const wait = window.setTimeout
      window.setTimeout = (fn, ms, ...rest) => wait(fn, ms / 25, ...rest)
    })
  await p.goto(url + path)
  return p
}
const press = (p, action) => p.locator(`[data-action="${action}"]`).first().click()
const submit = (p) => p.locator('dialog button[type=submit]').click()
const still = (p) =>
  p.waitForFunction(
    () => document.querySelector('.hand-card') && !document.querySelector('.scene [data-flight]'),
    null,
    { polling: 50 },
  )
const ids = (p) =>
  p.locator('.hand-card').evaluateAll((nodes) => nodes.map((el) => Number(el.dataset.piece)))
const spot = (p, i) =>
  p
    .locator('.hand-card')
    .nth(i)
    .evaluate((el) => {
      const b = el.getBoundingClientRect()
      return { x: b.x + b.width / 2 - el.offsetWidth / 2 + 9, y: b.y + b.height / 2 }
    })
async function room(key, sizes) {
  const users = []
  for (const [i, size] of sizes.entries()) {
    const p = await open(...size)
    if (!i) await p.locator('.tile.' + key).click()
    else await p.goto(users[0].url())
    await submit(p)
    await p.locator('header .code b').waitFor()
    if (i) await users[0].locator('.seat strong').nth(i).waitFor()
    users.push(p)
  }
  await press(users[0], 'start')
  for (const p of users) await still(p)
  return users
}

// Three identical cards per player allow a self-cut followed by another player's cut.
async function interrupt() {
  const people = []
  for (const [w, h] of [
    [1280, 860],
    [1024, 760],
    [390, 844],
  ]) {
    const p = await open(w, h, { reducedMotion: 'reduce' })
    if (!people.length) await p.locator('.tile.president').click()
    else await p.goto(people[0].url())
    await p.fill('dialog input[name=name]', 'Joueur ' + people.length)
    await submit(p)
    await p.locator('header .code b').waitFor()
    people.push(p)
  }
  const [a, b, c] = people
  await a.locator('.seat strong').nth(2).waitFor()
  await press(a, 'rules')
  const cmd = (key) =>
    a
      .locator('[data-cmd="' + key + '"]')
      .first()
      .click()
  await cmd('turns')
  assert.equal(await a.locator('[name=selfCut]').count(), 0)
  await a.selectOption('[name=interrupt]', 'origin')
  const selfCut = a.getByRole('checkbox', { name: 'Autoriser la coupe sur sa propre carte' })
  assert.equal(await selfCut.isChecked(), false)
  await selfCut.press('Space')
  assert.ok(await selfCut.isChecked())
  await a.selectOption('[name=cutMatch]', 'face')
  await cmd('tab:deck')
  await a.fill('[name="add:ranks"]', 'X ')
  while ((await a.locator('[data-list=ranks] .token').count()) > 1)
    await a.locator('[data-list=ranks] .token').first().press('Delete')
  await a.fill('[name="add:ranks"]', '9 ')
  await a.locator('[data-value=X]').press('Delete')
  while (await a.locator('[data-cmd="suit:1"]').count()) {
    await cmd('suit:1')
    await cmd('suit-drop')
  }
  await a.fill('[name=copies]', '9')
  await cmd('play')
  await press(a, 'start')
  for (const p of people) await still(p)
  assert.equal((await ids(a)).length, 3)
  await a.locator('.hand-card').first().press('Enter')
  await press(a, 'play')
  await a.getByRole('button', { name: 'Couper', exact: true }).waitFor()
  await a.locator('.hand-card').first().press('Enter')
  await press(a, 'play')
  await c.locator('.chair[data-seat="0"] .badge', { hasText: /^1$/ }).waitFor()
  await c.getByRole('button', { name: 'Couper', exact: true }).waitFor()
  await still(c)
  assert.ok(await c.locator('[data-action=pass]').isDisabled())
  const at = await spot(c, 0)
  await c.mouse.move(at.x, at.y)
  await c.mouse.down()
  await c.mouse.move(190, 310, { steps: 6 })
  await c.mouse.up()
  for (const p of people) {
    await p.locator('.chair[data-seat="2"] .badge', { hasText: /^2$/ }).waitFor({ state: 'attached' })
    await p.locator('.chair[data-seat="1"][aria-current=true]').waitFor({ state: 'attached' })
  }
  await b.locator('.table-info').getByText('9 obligatoire', { exact: true }).waitFor()
  assert.ok(await b.locator('[data-action=pass]').isDisabled())
  await b.reload()
  await b.locator('.table-info').getByText('9 obligatoire', { exact: true }).waitFor()
  await b.locator('.hand-card').first().press('Enter')
  await press(b, 'play')
  await c.locator('.chair.self[aria-current=true]').waitFor({ state: 'attached' })
}

async function resumeRing() {
  const p = await open(1280, 800, { reducedMotion: 'no-preference' }, '/?proto=club')
  await still(p)
  const result = await p.evaluate(async () => {
    const { ring } = await import('/scene/motion.js')
    ring.set(-1, true)
    const normal = ring.speed
    ring.angle = 74
    ring.set(1, false)
    ring.set(-1, false)
    for (let i = 0; i < 10; i++) ring.step()
    document.dispatchEvent(new Event('visibilitychange'))
    return { normal, speed: ring.speed, angle: ring.angle, flip: ring.flip, impulse: ring.bumpSpeed }
  })
  assert.equal(result.speed, result.normal)
  assert.equal(result.angle, 74)
  assert.equal(result.flip, 180)
  assert.equal(result.impulse, 0)
}

async function keyboardPlay() {
  const p = await open(1280, 800, { reducedMotion: 'reduce' }, '/?proto=club')
  await still(p)
  const before = await ids(p)
  await p.locator('.hand-card').nth(2).press('Enter')
  await p.locator('[data-action=play]').press('Enter')
  assert.equal(await p.evaluate(() => document.activeElement.dataset.piece), String(before[3]))
}

async function wheelFocus() {
  const p = await open(1280, 800, { reducedMotion: 'reduce' }, '/?proto=club')
  await still(p)
  const before = await ids(p)
  await p.locator('.hand-card').last().press('Enter')
  await p.locator('[data-action=play]').press('Enter')
  await p.locator('.wheel').waitFor()
  const focused = () => p.evaluate(() => document.activeElement.dataset.action)
  assert.equal(await focused(), 'color-0')
  await p.keyboard.press('ArrowRight')
  assert.equal(await focused(), 'color-1')
  await p.keyboard.press('Enter')
  await p.locator('.wheel').waitFor({ state: 'hidden' })
  assert.equal(await p.evaluate(() => document.activeElement.dataset.piece), String(before.at(-2)))
}

async function chatDuringDrop() {
  const [a, b] = await room('president', [
    [1280, 800],
    [960, 800],
  ])
  await b.locator('header [data-action=panel]').click()
  await b.fill('#msg', 'Pendant la pose')
  // Keep the play on the wire until the unrelated chat snapshot has arrived.
  await a.evaluate(async () => {
    const { sprites } = await import('/scene/motion.js')
    const send = WebSocket.prototype.send
    WebSocket.prototype.send = function (data) {
      if (JSON.parse(data).op !== 'act') return send.call(this, data)
      WebSocket.prototype.send = send
      window.releasePlay = () => send.call(this, data)
      window.dropped = sprites.get(JSON.parse(data).ids[0])
    }
  })
  const at = await spot(a, 0)
  await a.mouse.move(at.x, at.y)
  await a.mouse.down()
  await a.mouse.move(620, 300, { steps: 5 })
  await a.mouse.up()
  const target = () => a.evaluate(() => ({ ...window.dropped.to }))
  const pending = await target()
  await b.press('#msg', 'Enter')
  await a.locator('.unread', { hasText: '1' }).waitFor()
  assert.deepEqual(await target(), pending)
  await a.evaluate(() => window.releasePlay())
  await a.locator('.on-table').first().waitFor()
  assert.equal((await ids(a)).length, 25)
}

async function persistence() {
  const [a, b] = await room('president', [
    [1280, 800],
    [390, 844],
  ])
  const checkTurn = async (active, waiting) => {
    await active.locator('.scene.my-turn .self[aria-current="true"]').waitFor()
    await waiting.locator('.scene:not(.my-turn) .chairs .chair[aria-current="true"] .portrait').waitFor()
    for (const page of [active, waiting])
      assert.equal(await page.locator('.chair[aria-current="true"]').count(), 1)
  }
  await checkTurn(a, b)
  // Everyone sits at the bottom of their own screen, with the other player opposite.
  assert.equal(await a.locator('.chair.self').getAttribute('data-seat'), '0')
  assert.equal(await b.locator('.chair.self').getAttribute('data-seat'), '1')
  const facing = await b.locator('.chair[data-seat="0"] .portrait').boundingBox()
  const own = await b.locator('.hand-card').first().boundingBox()
  assert.ok(facing.y < 150 && own.y > 500)

  await a.evaluate(() => (window.first = document.querySelector('.hand-card')))
  await a.locator('.hand-card').first().press('Enter')
  assert.equal(await a.locator('.hand-card').first().getAttribute('aria-pressed'), 'true')
  await b.locator('header [data-action=panel]').click()
  await b.fill('#msg', 'Coucou <b>toi</b>')
  await b.press('#msg', 'Enter')
  await a.locator('.unread', { hasText: '1' }).waitFor()
  assert.ok(await a.evaluate(() => window.first === document.querySelector('.hand-card')))
  assert.equal(await a.locator('.hand-card').first().getAttribute('aria-pressed'), 'true')
  await a.locator('header [data-action=panel]').click()
  assert.equal(await a.locator('.unread').count(), 0)
  assert.equal(await a.locator('.chat p').innerText(), (await b.locator('.chat p').innerText()).trim())
  assert.equal(await a.locator('.chat p b').count(), 1)

  // Typing survives a move by somebody else.
  await b.fill('#msg', 'brouillon')
  await a.locator('header [data-action=panel]').click()
  await press(a, 'play')
  await b.locator('.on-table').first().waitFor()
  await checkTurn(b, a)
  assert.equal(await b.locator('#msg').inputValue(), 'brouillon')
  assert.ok(await b.evaluate(() => document.activeElement.id === 'msg'))

  // Reloading in the middle of a round shows the hand at once, without dealing it again.
  await a.reload()
  await a.locator('.hand-card').first().waitFor()
  assert.equal(await a.locator('.scene [data-flight]').count(), 0)
  assert.equal(await a.locator('.hand-card').count(), 25)

  // A state that arrives while a card is held leaves it in the hand of the player.
  await a.mouse.move(4, 70)
  const from = await spot(a, 3)
  const held = (await ids(a))[3]
  await a.mouse.move(from.x, from.y)
  await a.mouse.down()
  await a.mouse.move(640, 330, { steps: 6 })
  await b.locator('header [data-action=panel]').click()
  await press(b, 'pass')
  await a.locator('.chair.self.playing').waitFor()
  await a.waitForTimeout(250)
  await checkTurn(a, b)
  const now = await a.locator(`.hand-card[data-piece="${held}"]`).boundingBox()
  assert.ok(Math.abs(now.x + now.width / 2 - 640) < 14 && Math.abs(now.y + now.height / 2 - 330) < 14)
  await a.keyboard.press('Escape')
  await a.mouse.up()
  await still(a)
  assert.equal((await ids(a))[3], held)
}

async function gestures() {
  const p = await open(1280, 900, {}, '/?proto=club')
  await still(p)
  const before = await ids(p)
  const card = p.locator('.hand-card')
  await card.nth(1).focus()
  await p.keyboard.press('ArrowRight')
  await p.keyboard.press('Alt+ArrowRight')
  assert.deepEqual(
    await ids(p),
    [0, 1, 3, 2, 4, 5, 6].map((i) => before[i]),
  )
  assert.equal(await p.evaluate(() => Number(document.activeElement.dataset.piece)), before[2])
  await p.keyboard.press('Enter')
  assert.equal(
    await p.locator('.hand-card[aria-pressed=true]').getAttribute('data-piece'),
    String(before[2]),
  )
  await p.keyboard.press('Enter')
  // The blue 7 does not fit on the red 9: it comes back and the reason is given.
  const at = await spot(p, 1)
  await p.mouse.move(at.x, at.y)
  await p.mouse.down()
  await p.mouse.move(700, 350, { steps: 5 })
  await p.mouse.up()
  await p.locator('#toast', { hasText: 'Même couleur' }).waitFor()
  await still(p)
  assert.equal(await p.locator('.hand-card').count(), 7)

  const t = await open(375, 812, { hasTouch: true, isMobile: true }, '/?proto=club')
  await still(t)
  const cdp = await t.context().newCDPSession(t)
  const touch = (type, x, y) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
  const order = await ids(t)
  const start = await spot(t, 1),
    end = await spot(t, 4)
  await touch('touchStart', start.x, start.y)
  for (let i = 1; i <= 6; i++) await touch('touchMove', start.x + ((end.x - start.x) * i) / 6, start.y)
  await touch('touchEnd')
  assert.equal(
    await t.locator('.hand-card[aria-pressed=true]').getAttribute('data-piece'),
    String(order[4]),
  )
  assert.deepEqual(await ids(t), order)
  await t.waitForTimeout(300)
  const red = await spot(t, 0)
  await touch('touchStart', red.x, red.y)
  for (let i = 1; i <= 8; i++) await touch('touchMove', red.x + 12 * i, red.y - 50 * i)
  await touch('touchEnd')
  await t.locator(`.on-table[data-piece="${order[0]}"]`).waitFor()
}

// Opens a game, checks both sizes, then lets a simple player finish the round against the robots.
async function game(key) {
  const cfg = presets[key]
  const p = await open(1440, 900, { reducedMotion: 'reduce', fast: true })
  await p.evaluate(() => localStorage.setItem('motionNotice', '1'))
  await p.locator('.tile.' + key).click()
  const local = (await p.locator('dialog [data-action=try]').count()) > 0
  if (local) await press(p, 'try')
  else {
    await submit(p)
    await p.locator('header .code b').waitFor()
    const need = required(cfg) || cfg.min
    for (let i = 1; i < need; i++) {
      const q = await open(800, 600)
      await q.goto(p.url())
      await submit(q)
      await p.locator('.seat strong').nth(i).waitFor()
    }
    await press(p, 'start')
  }
  await p.locator('.scene .moves').waitFor()
  for (const [width, height] of [
    [375, 812],
    [1440, 900],
  ]) {
    await p.setViewportSize({ width, height })
    // ResizeObserver measures the scene, then the animation frame positions its cards.
    // On a busy runner both steps can finish well after a fixed timeout.
    await p.waitForFunction(
      (narrow) => document.querySelector('.scene').classList.contains('narrow') === narrow,
      width < 700,
    )
    const issues = await p.evaluate(async () => {
      await document.fonts.ready
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      const out = []
      const root = document.documentElement
      if (root.scrollWidth > innerWidth || root.scrollHeight > innerHeight) out.push('défilement')
      for (const el of document.querySelectorAll('.scene button, header button, .hand-card')) {
        if (!el.offsetParent || getComputedStyle(el).visibility === 'hidden') continue
        const b = el.getBoundingClientRect(),
          name = el.dataset.action || el.dataset.piece || el.className
        if (b.left < 0 || b.right > innerWidth || b.top < 0 || b.bottom > innerHeight + 4)
          out.push('hors écran : ' + name)
        if (el.tagName === 'BUTTON' && (b.width < 43.5 || b.height < 43.5))
          out.push('trop petit : ' + name)
        if (el.closest('.dock')) {
          const top = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)
          if (!el.contains(top)) out.push('recouvert : ' + name)
        }
      }
      return out
    })
    assert.deepEqual(issues, [], `${cfg.title} en ${width}×${height}`)
  }
  if (!local || !canBot(cfg) || cfg.min === 1) return
  const done = await p.evaluate(async () => {
    const pause = (ms) => new Promise((r) => requestAnimationFrame(() => setTimeout(r, ms)))
    const all = (s) => [...document.querySelectorAll('.scene ' + s)]
    const ready = () => all('.moves button.main:enabled')
    const limit = performance.now() + 40000
    let turn = 0
    while (performance.now() < limit) {
      await pause(5)
      if (all('.moves [data-action=start]').length) return true
      if (!all('.chair.self.playing').length) continue
      turn++
      const slice = all('.wheel:not([hidden]) .color-pick')
      if (slice.length) {
        slice[turn % slice.length].dispatchEvent(new MouseEvent('click', { bubbles: true }))
        continue
      }
      const enabled = all('.moves button:enabled')
      const names = enabled.map((b) => b.dataset.action)
      const discard = all('[data-action=discard]')[0]
      if (discard) {
        for (const c of all('.hand-card')) {
          if (
            !['R', 'Exc', '1', '21'].includes(c.dataset.value) &&
            c.getAttribute('aria-pressed') !== 'true'
          )
            c.click()
          if (!discard.isConnected || all('[data-action=discard]:enabled').length) break
        }
        all('[data-action=discard]')[0]?.click()
        continue
      }
      if (names.includes('decline') && turn % 2) {
        all('[data-action=decline]')[0].click()
        continue
      }
      const needs = all('.moves button:disabled').length
      let played = false
      if (needs)
        for (const c of all('.hand-card[aria-disabled=false]:not(.dim)')) {
          c.click()
          const fresh = all('.moves button:enabled').filter((b) => !names.includes(b.dataset.action))
          if (fresh.length) {
            fresh.at(-1).click()
            played = true
            break
          }
          if (c.getAttribute('aria-pressed') === 'true') c.click()
        }
      if (played) continue
      const rest = all('.moves button:enabled').filter((b) => !/^(bet|collect)/.test(b.dataset.action))
      ;(ready()[0] && turn % 3 ? ready()[0] : rest[turn % Math.max(1, rest.length)])?.click()
    }
    return document.querySelector('.scene .dock').innerText + ' · ' + turn + ' coups'
  })
  assert.equal(done, true, cfg.title + ' doit finir')
}

async function settings() {
  const p = await open(1200, 800, { reducedMotion: 'reduce' }, '/?proto=club')
  await p.locator('.hand-card').nth(6).waitFor()
  assert.equal(await p.locator('html').getAttribute('data-motion'), 'reduced')
  const cue = () =>
    p.locator('.scene.my-turn').evaluate((node) => getComputedStyle(node, '::after').animationName)
  assert.equal(await cue(), 'none')
  const place = () =>
    p.evaluate(async () => {
      const el = document.querySelector('.hand-card'),
        seen = new Set()
      // The sway rounds to hundredths of a pixel. Sample long enough to span
      // an extremum even on a high-refresh display.
      const start = performance.now()
      for (let i = 0; i < 10 || performance.now() - start < 350; i++) {
        await new Promise(requestAnimationFrame)
        seen.add(el.style.transform)
      }
      return seen.size
    })
  await p.waitForTimeout(100)
  assert.equal(await place(), 1)
  await p.locator('.notice').waitFor()
  await press(p, 'motion-full')
  assert.equal(await p.locator('html').getAttribute('data-motion'), 'full')
  assert.equal(await cue(), 'turn-arrival')
  assert.ok((await place()) > 3)
  await p.reload()
  await still(p)
  assert.equal(await p.locator('.notice').count(), 0)
  assert.equal(await p.locator('html').getAttribute('data-motion'), 'full')
  await press(p, 'settings')
  await p.locator('dialog input[name=movement][value=reduced]').check()
  await p.locator('dialog input[value=pop]').check()
  await submit(p)
  await p.locator('.scene.pop').waitFor()
  await p.waitForTimeout(60)
  assert.equal(await place(), 1)
  // Rules, workshop and the way out stay within reach on a phone.
  await p.setViewportSize({ width: 320, height: 568 })
  for (const action of ['book', 'work', 'stop', 'settings'])
    assert.ok(await p.locator(`header [data-action=${action}]`).isVisible(), action)
}

// Robots play whole rounds straight into the scene, from live objects (practice) then from copies (room).
async function tricks() {
  const p = await open(1280, 800, {}, '/?proto=club')
  await p.locator('#play .hand-card').first().waitFor()
  const issues = await p.evaluate(async () => {
    const { mount } = await import('/scene/scene.js')
    const { sandbox } = await import('/table.js')
    const { presets } = await import('/games.js')
    const out = []
    let closed = 0,
      trumps = 0
    const old = document.querySelector('#play'),
      root = old.cloneNode(false)
    old.replaceWith(root)
    const scene = mount(root, { act() {}, select() {}, sort() {}, toast() {} })
    const kinds = (where, symbol) => {
      for (const el of root.querySelectorAll(where)) {
        const gold = !!el.querySelector('[data-kind=trump]')
        if (gold) trumps++
        if (gold !== (el.dataset.symbol === symbol))
          out.push(where + ' ' + el.dataset.value + el.dataset.symbol + ' atout : ' + gold)
      }
    }
    for (const copy of [false, true])
      for (let round = 0; round < 3; round++) {
        const g = sandbox(presets.belote, 'belote')
        const view = () => (copy ? structuredClone(g.view()) : g.view())
        const show = (fresh) => {
          const v = view()
          scene.update(v, { order: v.hand.map((c) => c.id), fresh })
        }
        show(true)
        let symbol
        for (let i = 0; i < 60 && g.r.phase === 'playing'; i++) {
          const before = g.r.pile.length
          g.robot()
          show(false)
          symbol ??= g.r.players.flatMap((x) => x.hand).find((c) => c.type === 'trump')?.symbol
          if (symbol) {
            kinds('.hand-card', symbol)
            kinds('.on-table:not([aria-hidden])', symbol)
          }
          if (before !== 3 || g.r.pile.length) continue
          closed++
          const n = root.querySelectorAll('.on-table:not([aria-hidden])').length
          if (n !== 4) out.push((copy ? 'salon' : 'essai') + ' : pli à ' + n + ' cartes')
        }
      }
    scene.destroy()
    if (closed < 40 || !trumps) out.push('trop peu de plis : ' + closed)
    return out
  })
  assert.deepEqual([...new Set(issues)].slice(0, 6), [])
}

// The server keeps the last 35 messages only: the badge must not rely on their number.
async function unread() {
  const [a, b] = await room('president', [
    [900, 700],
    [900, 700],
  ])
  const say = async (n) => {
    for (let i = 0; i < n; i++) {
      await b.fill('#msg', 'message ' + i)
      await b.press('#msg', 'Enter')
      await b.waitForFunction(() => !document.querySelector('#msg').value)
    }
  }
  const toggle = () => a.locator('header [data-action=panel]').click()
  await b.locator('header [data-action=panel]').click()
  await say(36)
  await b.fill('#msg', 'fin')
  await b.press('#msg', 'Enter')
  await a.locator('.unread', { hasText: /^37$/ }).waitFor()
  await toggle()
  await a.locator('.chat p', { hasText: 'fin' }).waitFor()
  await toggle()
  assert.equal(await a.locator('.unread').count(), 0)
  await b.fill('#msg', 'encore')
  await b.press('#msg', 'Enter')
  await a.locator('.unread', { hasText: /^1$/ }).waitFor()
}

// Variants may hold 8 contracts or 12 moves with long names: each must stay within reach.
// The hand of a team-mate: laid open above the portrait, raised when a card is chosen, played from there.
async function teammates() {
  const p = await open(1440, 900, {}, '/?proto=club')
  await p.locator('#play').waitFor({ state: 'attached' })
  for (const [width, height, format, key] of [
    [1440, 900, '2v2', 'prisme'],
    [1440, 900, '4v4', 'prisme'],
    [768, 1024, '3v3', 'prisme'],
    [390, 844, '2v2', 'prisme'],
    [390, 844, '4v4', 'prisme'],
    [320, 568, '3v3', 'prisme'],
    [844, 390, '2v2', 'prisme'],
    [1440, 900, '2v2', 'belote'],
  ]) {
    await p.setViewportSize({ width, height })
    const at = `${format} ${key} en ${width}×${height}`
    const result = await p.evaluate(
      async ([format, key]) => {
        const { mount } = await import('/scene/scene.js')
        const { sandbox } = await import('/table.js')
        const { presets } = await import('/games.js')
        window.mated?.destroy()
        const old = document.querySelector('#play'),
          root = old.cloneNode(false)
        root.className = 'scene'
        old.replaceWith(root)
        const scene = (window.mated = mount(root, { act() {}, select() {}, sort() {}, toast() {} }))
        const v = sandbox({ ...presets[key], teamFormat: format, shareHands: true }, key).view()
        const order = v.hand.map((c) => c.id)
        const wait = (ms) => new Promise((r) => setTimeout(r, ms))
        scene.update(v, { order })
        await wait(150)
        const mates = v.players.flatMap((x, i) => (x.shared ? [i] : []))
        const mate = mates[0],
          foe = v.players.findIndex((x, i) => i && !x.shared)
        const cards = () => [...root.querySelectorAll('.mate-card')]
        const rects = cards().map((el) => el.getBoundingClientRect())
        const out = {
          count: cards().length,
          expected: mates.reduce((n, i) => n + v.players[i].shared.length, 0),
          outside: rects.filter((r) => r.left < -4 || r.right > innerWidth + 4 || r.top < 40).length,
          backs: root.querySelectorAll(`.chair[data-seat="${mate}"] .backs`).length,
        }
        const chosen = v.players[mate].shared[2]
        v.players[mate].picked = [chosen.id]
        v.players[foe].picked = 2
        const el = root.querySelector(`[data-mate="${chosen.id}"]`)
        const before = el.getBoundingClientRect().y
        scene.refreshSeats({ ...v })
        await wait(700)
        out.raised = before - el.getBoundingClientRect().y
        out.chosen = cards()
          .filter((x) => x.classList.contains('chosen'))
          .map((x) => +x.dataset.mate)
        out.id = chosen.id
        out.up = [...root.querySelectorAll('.backs .up')].filter(
          (x) => x.getBoundingClientRect().width,
        ).length
        return out
      },
      [format, key],
    )
    assert.equal(result.count, result.expected, at)
    assert.equal(result.outside, 0, at + ' : hors écran')
    assert.equal(result.backs, 0, at)
    assert.deepEqual(result.chosen, [result.id], at)
    assert.ok(result.raised > 3, at + ' : levée de ' + result.raised)
    assert.equal(result.up, 2, at + ' : choix adverse')
    await p.screenshot({ path: `.test-output/mates-${width}-${format}-${key}.png` })
    // Pointing at a card makes it as readable as ours.
    const card = p.locator('.mate-card').first()
    const small = await card.boundingBox()
    await p.mouse.move(small.x + 6, small.y + small.height / 2)
    await p.waitForTimeout(500)
    const big = await card.boundingBox()
    assert.ok(big.width > small.width * 1.1 && big.y >= 40, at + ' : agrandie ' + big.width)
    await p.screenshot({ path: `.test-output/mates-${width}-${format}-${key}-zoom.png` })
    await p.mouse.move(width / 2, height / 2)
  }
}

// The announcement calls for attention once, when it becomes possible.
async function announcement() {
  const p = await open(1280, 800, {}, '/?proto=club')
  await p.locator('#play').waitFor({ state: 'attached' })
  await p.evaluate(async () => {
    window.notes = 0
    const start = OscillatorNode.prototype.start
    OscillatorNode.prototype.start = function (...args) {
      if (this.type === 'triangle') window.notes++
      return start.apply(this, args)
    }
    const { mount } = await import('/scene/scene.js')
    const { sandbox } = await import('/table.js')
    const { presets } = await import('/games.js')
    const cfg = {
      ...presets.prisme,
      announcement: { label: 'Une carte !', count: 1, penalty: 2, seconds: 5, audience: 'all' },
    }
    const old = document.querySelector('#play'),
      root = old.cloneNode(false)
    root.className = 'scene'
    old.replaceWith(root)
    const scene = mount(root, { act() {}, select() {}, sort() {}, toast() {} })
    const v = sandbox(cfg, 'prisme').view()
    const top = v.pile.at(-1)
    const two = [0, 1].map((i) => ({ ...top, id: 900 + i, owner: undefined }))
    window.show = (hand, extra = {}) => {
      const players = v.players.map((x, i) => (i ? x : { ...x, count: hand.length }))
      scene.update({ ...v, hand, players, ...extra }, { order: hand.map((c) => c.id) })
    }
    window.two = two
    window.many = v.hand
    window.show(v.hand)
  })
  await p.locator('.felt').click({ force: true })
  const arm = p.locator('.arm-call')
  assert.equal(await arm.count(), 0)
  await p.evaluate(() => window.show(window.two))
  await arm.waitFor()
  assert.equal(await p.evaluate(() => window.notes), 2)
  const names = () =>
    arm.evaluate((el) => el.getAnimations({ subtree: true }).map((a) => a.animationName))
  assert.ok((await names()).includes('call-ready'))
  await p.screenshot({ path: '.test-output/annonce-1280.png' })
  // Preparing it, or any other refresh, stays quiet.
  await p.evaluate(() => window.show(window.two, { armed: true }))
  assert.equal(await arm.getAttribute('aria-pressed'), 'true')
  assert.ok(!(await names()).includes('call-ready'))
  await p.evaluate(() => window.show(window.two))
  assert.equal(await p.evaluate(() => window.notes), 2)
  // Next opportunity, next signal.
  await p.evaluate(() => window.show(window.two, { turn: 1 }))
  assert.equal(await arm.count(), 0)
  await p.evaluate(() => window.show(window.two))
  assert.equal(await p.evaluate(() => window.notes), 4)
  for (const [width, height] of [
    [320, 568],
    [844, 390],
  ]) {
    await p.setViewportSize({ width, height })
    await p.locator(height < 430 ? '#play.flat' : '#play.narrow:not(.flat)').waitFor()
    // Check the hit target at entry and at both extremes of the pulse, even on a slow runner.
    for (const ms of [0, 200, 600, 780, 1245]) {
      const box = await arm.evaluate((el, time) => {
        for (const animation of el.getAnimations({ subtree: true })) {
          animation.pause()
          animation.currentTime = time
        }
        const { x, y, width, height } = el.getBoundingClientRect()
        return { x, y, width, height }
      }, ms)
      assert.ok(
        box.height >= 44 &&
          box.width >= 44 &&
          box.x >= 0 &&
          box.x + box.width <= width &&
          box.y >= 0 &&
          box.y + box.height <= height,
        `annonce en ${width}×${height} à ${ms} ms · ${JSON.stringify(box)}`,
      )
    }
    await p.screenshot({ path: `.test-output/annonce-${width}.png` })
  }
  await p.evaluate(async () => (await import('/scene/motion.js')).motion.set('reduced'))
  assert.ok(!(await names()).includes('call-ready'))
}

// The plate only says who we are. News appears on the table, then leaves the cards visible.
async function callouts() {
  const p = await open(1280, 800, {}, '/?proto=club')
  await p.locator('#play').waitFor({ state: 'attached' })
  await p.evaluate(async () => {
    const { mount } = await import('/scene/scene.js')
    const { sandbox } = await import('/table.js')
    const { presets } = await import('/games.js')
    const cfg = { ...presets.prisme, announcement: { label: 'Une carte !', count: 1, penalty: 2 } }
    const old = document.querySelector('#play'),
      root = old.cloneNode(false)
    root.className = 'scene'
    old.replaceWith(root)
    const scene = mount(root, { act() {}, select() {}, sort() {}, toast() {} })
    const v = sandbox(cfg, 'prisme').view()
    window.top1 = v.pile.at(-1)
    window.show = (extra = {}, selected = []) => {
      const next = { ...v, ...extra }
      scene.update(next, { order: next.hand.map((c) => c.id), selected })
    }
    window.show({ turn: 1 })
  })
  const says = (text) => p.locator('.impact').getByText(text, { exact: true }).waitFor()
  const quiet = () => p.waitForFunction(() => !document.querySelector('.impact'))
  const plate = async () =>
    assert.equal(
      await p.locator('.home-seat').innerText(),
      await p.locator('.home-seat .self').innerText(),
    )
  // Somebody else's turn is shown by their seat.
  assert.equal(await p.locator('.impact').count(), 0)
  for (const [width, height] of [
    [1280, 800],
    [390, 844],
    [320, 568],
    [844, 390],
  ]) {
    await p.setViewportSize({ width, height })
    await p.waitForTimeout(120)
    await p.evaluate(() => window.show({ turn: 0 }))
    await says('À toi de jouer')
    await plate()
    await p.waitForTimeout(500)
    const box = await p.locator('.impact').boundingBox()
    assert.ok(box.x >= 0 && box.x + box.width <= width && box.y >= 40, 'annonce en ' + width)
    await p.screenshot({ path: `.test-output/tour-${width}.png` })
    await quiet()
    // A refresh is not news.
    await p.evaluate(() => window.show({ turn: 0 }))
    assert.equal(await p.locator('.impact').count(), 0)
    await p.evaluate(() => window.show({ turn: 1 }))
  }
  await p.setViewportSize({ width: 1280, height: 800 })
  // An impossible card says why. Someone's announcement appears next to them.
  await p.evaluate(() => {
    const bad = { ...window.top1, id: 950, symbol: 'Autre', value: 'Z', type: 'normal' }
    window.show({ turn: 0, hand: [bad] })
    window.show({ turn: 0, hand: [bad] }, [950])
  })
  await p.locator('.impact.no').waitFor()
  await p.evaluate(() => window.show({ turn: 1, notices: [{ id: 7, seat: 1, said: true }] }))
  const name = await p.locator('.chair[data-seat="1"] .guest strong').innerText()
  await says(name + ' · Une carte !')
  const [note, seat] = await Promise.all([
    p.locator('.impact.near').boundingBox(),
    p.locator('.chair[data-seat="1"] .portrait').boundingBox(),
  ])
  assert.ok(Math.hypot(note.x + note.width / 2 - seat.x, note.y - seat.y) < 220)
  await plate()
  await quiet()
  // The result belongs to the score sheet and stays until the next round.
  await p.evaluate(() => window.show({ phase: 'finished', winner: 'Mochi' }))
  await p.locator('.sheet h3', { hasText: 'Mochi remporte la manche !' }).waitFor()
  assert.equal(await p.locator('.impact').count(), 0)
  await p.evaluate(() => window.show({ turn: 1 }))
  assert.equal(await p.locator('.sheet').isVisible(), false)
}

// Who plays against whom during the round, then what it was worth and how to go on.
async function scores() {
  const p = await open(1280, 800, {}, '/?proto=club')
  await p.locator('#play').waitFor({ state: 'attached' })
  await p.evaluate(async () => {
    const { mount } = await import('/scene/scene.js')
    const { sandbox } = await import('/table.js')
    const { presets } = await import('/games.js')
    const old = document.querySelector('#play'),
      root = old.cloneNode(false)
    root.className = 'scene'
    old.replaceWith(root)
    const scene = mount(root, { act() {}, select() {}, sort() {}, toast() {} })
    window.load = (key, extra) => {
      window.game = sandbox({ ...presets[key], ...extra }, key)
      window.show({}, true)
    }
    window.show = (extra = {}, fresh = false) => {
      const v = { ...window.game.view(), ...extra }
      scene.update(v, { order: v.hand.map((c) => c.id), fresh })
      return v
    }
    window.until = (ok) => {
      for (let i = 0; i < 4000 && !ok(window.game.r); i++) window.game.robot()
      const { phase, taker, players, round } = window.show()
      return {
        phase,
        taker,
        round,
        names: players.map((q) => q.name),
        totals: players.map((q) => q.total),
      }
    }
    window.again = () => {
      window.game.restart()
      window.show({}, true)
    }
  })
  const camps = () => p.locator('.chair .guest small').allInnerTexts()
  const shape = async (at) => {
    const box = await p.locator('.sheet > div').boundingBox()
    const { width, height } = p.viewportSize()
    assert.ok(box.x >= 0 && box.x + box.width <= width && box.y >= 0, at + ' : feuille hors écran')
    for (const other of ['.dock button', ...(height < 620 ? [] : ['.home-seat .portrait'])]) {
      const o = await p.locator(other).first().boundingBox()
      const apart =
        box.y + box.height <= o.y + 1 || o.x + o.width <= box.x + 1 || box.x + box.width <= o.x + 1
      assert.ok(apart, at + ' : la feuille couvre ' + other)
    }
    assert.ok(box.y + box.height <= height)
    assert.ok(
      await p.locator('.sheet > div').evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      at + ' : feuille trop large',
    )
    // Only revealed hands may need scrolling.
    if (!at.startsWith('poker'))
      assert.ok(
        await p.locator('.sheet > div').evaluate((el) => el.scrollHeight <= el.clientHeight + 1),
        at + ' : scores cachés',
      )
    assert.ok(
      await p
        .locator('.self .guest small')
        .evaluateAll((l) => l.every((el) => el.scrollWidth <= el.clientWidth + 1)),
      at + ' : rôle coupé',
    )
  }
  await p.evaluate(() => window.load('tarot'))
  const { taker, names } = await p.evaluate(() =>
    window.until((r) => r.taker !== null && r.stage === 'play'),
  )
  const roles = await camps()
  assert.equal(roles.filter((t) => t.includes('Preneur')).length, 1)
  assert.equal(roles.filter((t) => t.includes('Défense')).length, names.length - 1)
  const fact = await p.locator('.table-info > span').innerText()
  assert.ok(fact.startsWith('Petite ×1'), fact)
  assert.ok(fact.includes(taker ? names[taker] : 'toi'), fact)
  await p.screenshot({ path: '.test-output/camps-1280.png' })
  const first = await p.evaluate(() => window.until((r) => r.phase === 'finished'))
  const sheet = p.locator('.sheet')
  await sheet.waitFor()
  assert.match(await sheet.innerText(), /Manche 1/)
  assert.match(await sheet.locator('h3').innerText(), /^Contrat (réussi|chuté) · /)
  assert.match(await sheet.locator('.count').innerText(), /points sur \d+ .*par adversaire/s)
  assert.equal(await sheet.locator('tbody tr').count(), names.length)
  assert.equal(await p.locator('.table-info > span').innerText(), '')
  assert.equal(await p.locator('[data-action=start]').innerText(), 'Manche suivante')
  await p.evaluate(() => window.again())
  assert.equal(await sheet.isVisible(), false)
  const second = await p.evaluate(() => window.until((r) => r.phase === 'finished'))
  assert.match(await sheet.innerText(), /Manche 2/)
  const shown = await sheet
    .locator('tbody tr')
    .evaluateAll((rows) =>
      rows.map((tr) =>
        Number(tr.lastElementChild.textContent.replace('−', '-').replace(/[+ ]/g, '').replace(',', '.')),
      ),
    )
  assert.deepEqual(
    shown,
    [...second.totals].sort((a, b) => b - a),
  )
  assert.equal(first.round + 1, second.round)
  // Reaching the chosen score ends the game, the next deal starts another one.
  await p.evaluate(() => {
    window.load('prisme', { winAt: 2 })
    window.until((r) => r.phase === 'finished')
  })
  assert.match(await sheet.locator('.round').innerText(), /Manche 1 · Partie en 2 victoires/)
  const last = await p.evaluate(() => {
    for (;;) {
      window.again()
      const now = window.until((r) => r.phase === 'finished')
      if (Math.max(...now.totals) === 2) return now
    }
  })
  const champion = last.names[last.totals.indexOf(2)]
  assert.equal(await sheet.locator('h3').innerText(), champion + ' gagne la partie !')
  assert.match(
    await sheet.locator('.round').innerText(),
    /Partie terminée en \d manches · objectif 2 victoires/,
  )
  assert.equal(await p.locator('[data-action=start]').innerText(), 'Nouvelle partie')
  await p.waitForTimeout(700)
  await p.screenshot({ path: '.test-output/victoire-1280.png' })
  await p.evaluate(() => window.again())
  const anew = await p.evaluate(() => window.until((r) => r.phase === 'finished'))
  assert.equal(anew.round, 1)
  // A guest waits for the host, without losing the sheet.
  await p.evaluate(() => {
    const v = window.game.view()
    window.show({ code: 'ABCDEF', players: v.players.map((q, i) => ({ ...q, host: i === 1 })) })
  })
  assert.match(await p.locator('.moves').innerText(), new RegExp(names[1] + ' lance la suite'))
  assert.equal(await p.locator('[data-action=start]').count(), 0)
  for (const key of ['tarot', 'belote', 'poker', 'prisme']) {
    await p.setViewportSize({ width: 1280, height: 800 })
    await p.evaluate((k) => window.load(k, { winAt: 1 }), key)
    await p.evaluate(() => window.until((r) => r.phase === 'finished'))
    if (key === 'belote') assert.equal(await sheet.locator('tbody tr').count(), 2)
    for (const [width, height] of [
      [1280, 800],
      [768, 1024],
      [390, 844],
      [320, 568],
      [844, 390],
    ]) {
      await p.setViewportSize({ width, height })
      await p.waitForTimeout(width === 1280 ? 2100 : 200)
      await p.screenshot({ path: `.test-output/score-${width}-${key}.png` })
      await shape(key + ' en ' + width)
    }
  }
}

async function crowded() {
  const p = await open(1280, 800, {}, '/?proto=club')
  await p.locator('#play').waitFor({ state: 'attached' })
  for (const [width, height] of [
    [320, 568],
    [375, 812],
    [812, 375],
    [1024, 768],
  ]) {
    await p.setViewportSize({ width, height })
    for (const kind of ['contrats', 'actions']) {
      const issues = await p.evaluate(async (kind) => {
        const { mount } = await import('/scene/scene.js')
        const { sandbox } = await import('/table.js')
        const { presets } = await import('/games.js')
        const cfg = structuredClone(kind === 'contrats' ? presets.tarot : presets.rami)
        if (kind === 'contrats')
          cfg.auction = Array.from({ length: 8 }, (_, i) => ({
            ...cfg.auction[0],
            name: 'Contrat très audacieux ' + (i + 1),
          }))
        else
          cfg.phases[0].moves = Array.from({ length: 12 }, (_, i) => ({
            ...cfg.phases[0].moves[0],
            id: 'coup' + i,
            name: 'Une action au nom vraiment long ' + (i + 10),
          }))
        const old = document.querySelector('#play'),
          root = old.cloneNode(false)
        old.replaceWith(root)
        const scene = mount(root, { act() {}, select() {}, sort() {}, toast() {} })
        const v = sandbox(cfg, 'essai').view()
        scene.update(v, { order: v.hand.map((c) => c.id) })
        await new Promise((r) => setTimeout(r, 120))
        const out = [],
          buttons = [...root.querySelectorAll('.dock button')]
        if (buttons.length < 10) out.push('boutons absents : ' + buttons.length)
        for (const b of buttons) {
          b.scrollIntoView({ block: 'nearest' })
          const r = b.getBoundingClientRect(),
            name = b.textContent.trim() || b.dataset.action
          const reach = [r.top + 3, r.bottom - 3].every((y) =>
            b.contains(document.elementFromPoint(r.x + r.width / 2, y)),
          )
          if (!reach) out.push('hors d’atteinte : ' + name)
          if (b.scrollWidth > b.clientWidth + 1 || r.left < 0 || r.right > innerWidth)
            out.push('déborde : ' + name)
        }
        if (root.scrollTop) out.push('la scène a défilé')
        const hand = root.querySelector('.hand-card').getBoundingClientRect(),
          dock = root.querySelector('.dock').getBoundingClientRect()
        if (dock.left < hand.left && dock.bottom > hand.top + 12) out.push('recouvre la main')
        scene.destroy()
        return out
      }, kind)
      assert.deepEqual(issues, [], `${kind} en ${width}×${height}`)
    }
  }
}

const only = process.argv[2]
async function controls() {
  const p = await open(1366, 820, {}, '/?proto=club')
  await still(p)
  for (const [width, height] of [
    [1366, 820],
    [320, 568],
  ]) {
    await p.setViewportSize({ width, height })
    await p.locator(width === 320 ? '.scene.narrow' : '.scene:not(.narrow)').waitFor()
    const draw = await p.locator('.moves .draw-action').boundingBox()
    const play = await p.locator('.moves .play-action').boundingBox()
    const sort = await p.locator('.order-bar button').last().boundingBox()
    assert.ok(draw.height > sort.height && play.height > sort.height && sort.height >= 44)
    assert.ok(draw.x < play.x && play.x < sort.x)
    assert.ok(Math.abs((draw.x + sort.x + sort.width) / 2 - width / 2) < 3)
    assert.ok(Math.abs(draw.y + draw.height / 2 - sort.y - sort.height / 2) < 5)
    const seat = await p.locator('.home-seat .self .portrait').boundingBox()
    const table = await p.locator('.felt').boundingBox()
    const edge = table.y + table.height
    assert.ok(seat.y < edge && seat.y + seat.height > edge)
    assert.ok(seat.y + seat.height < draw.y)
    assert.equal(await p.locator('.table-info [role=status]').innerText(), 'À toi de jouer')
    assert.equal(
      await p.locator('.home-seat').innerText(),
      await p.locator('.home-seat .self').innerText(),
    )
  }
}

// Exercise real Web Audio decoding and playback. Only observe new sources, never replace them.
async function soundscape() {
  const p = await open(1280, 800, { reducedMotion: 'reduce' })
  await p.addInitScript(() => {
    window.heard = []
    const sample = AudioBufferSourceNode.prototype.start
    const stop = AudioBufferSourceNode.prototype.stop
    const note = OscillatorNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.buffer.duration > 10) window.song = this
      window.heard.push(this.loop ? 'loop' : (args[1] ?? 'song'))
      return sample.apply(this, args)
    }
    AudioBufferSourceNode.prototype.stop = function (...args) {
      if (this.loop) window.heard.push('stop')
      return stop.apply(this, args)
    }
    OscillatorNode.prototype.start = function (...args) {
      window.heard.push(this.type)
      return note.apply(this, args)
    }
  })
  await p.reload()
  const heard = (value) => p.waitForFunction((value) => window.heard.includes(value), value)
  await press(p, 'saved')
  await heard('song')
  await press(p, 'settings')
  assert.equal(await p.isChecked('[name=music]'), true)
  assert.equal(await p.inputValue('[name=musicTrack]'), 'playlist')
  // Finish the first song early to exercise the actual ended event.
  const next = p.waitForResponse((res) => res.url().endsWith('/audio/terrasse.mp3'))
  await p.evaluate(() => window.song.stop())
  assert.ok((await next).ok())
  await p.waitForFunction(() => window.heard.filter((x) => x === 'song').length === 2)
  await p.selectOption('[name=musicTrack]', 'minuit')
  await heard('loop')
  await p.uncheck('[name=music]')
  await heard('stop')
  await p.keyboard.press('Escape')
  await p.waitForFunction(() => window.heard.filter((x) => x === 'song').length === 3)
  await press(p, 'settings')
  assert.equal(await p.isChecked('[name=music]'), true)
  assert.equal(await p.inputValue('[name=musicTrack]'), 'playlist')
  await p.selectOption('[name=musicTrack]', 'terrasse')
  await p.fill('[name=musicVolume]', '18')
  await p.fill('[name=effectsVolume]', '61')
  await submit(p)
  await p.waitForFunction(() => window.heard.filter((x) => x === 'loop').length === 2)
  await p.waitForFunction(
    () => localStorage.musicVolume === '18' && !localStorage['pending:musicVolume'],
  )
  await p.reload()
  await press(p, 'settings')
  assert.equal(await p.inputValue('[name=musicTrack]'), 'terrasse')
  assert.equal(await p.inputValue('[name=musicVolume]'), '18')
  assert.equal(await p.inputValue('[name=effectsVolume]'), '61')
  await heard('loop')
  await submit(p)
  await press(p, 'compare')
  await still(p)
  const reverse = p.locator('.hand-card').nth(3)
  await reverse.press('Enter')
  await heard(0)
  await reverse.press('Enter')
  await heard(0.25)
  await reverse.press('Enter')
  await press(p, 'play')
  await heard('triangle')
  await heard(0.5)
  await press(p, 'stop')
  await press(p, 'settings')
  assert.equal(await p.evaluate(() => window.heard.filter((x) => x === 'loop').length), 1)
  assert.equal(await p.evaluate(() => window.heard.includes('stop')), false)
  await p.uncheck('[name=music]')
  await submit(p)
  await heard('stop')
  await p.waitForFunction(() => localStorage.music === 'false' && !localStorage['pending:music'])
  await p.reload()
  await press(p, 'settings')
  assert.equal(await p.isChecked('[name=music]'), false)
  assert.equal(await p.evaluate(() => !!window.song), false)
  await p.check('[name=music]')
  await submit(p)
  await p.waitForFunction(() => localStorage.music === 'true' && !localStorage['pending:music'])
  await p.goto(url + '/?proto=club')
  await still(p)
  await press(p, 'settings')
  await p.getByRole('checkbox', { name: 'Effets sonores' }).uncheck()
  await submit(p)
  await heard('loop')
  await p.evaluate(() => (window.heard.length = 0))
  await p.locator('.hand-card').nth(2).press('Enter')
  await p.waitForTimeout(100)
  assert.deepEqual(await p.evaluate(() => window.heard), [])
  await press(p, 'settings')
  await p.getByRole('checkbox', { name: 'Effets sonores' }).check()
  await submit(p)
  await p.locator('.stock').click()
  await heard(1)
}

const jobs = {
  soundscape,
  controls,
  interrupt,
  resumeRing,
  keyboardPlay,
  wheelFocus,
  chatDuringDrop,
  persistence,
  gestures,
  settings,
  tricks,
  unread,
  crowded,
  teammates,
  announcement,
  callouts,
  scores,
}
for (const key of Object.keys(presets)) jobs[key] = () => game(key)
const queue = Object.entries(jobs).filter(([name]) => !only || only.split(',').includes(name))
const failed = []
try {
  // A few pages at a time: enough to be quick without starving the animations.
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      while (queue.length) {
        const [name, run] = queue.shift()
        const owned = []
        try {
          await contexts.run(owned, run)
        } catch (e) {
          failed.push(
            name +
              ' · ' +
              e.message.split('\n').slice(0, 14).join('\n') +
              '\n' +
              e.stack
                .split('\n')
                .filter((l) => l.includes('test/table.js') || l.includes('test\\table.js'))
                .slice(0, 2)
                .join('\n'),
          )
        } finally {
          await Promise.all(owned.map((context) => context.close()))
        }
      }
    }),
  )
  assert.deepEqual(failed, [])
  assert.deepEqual(errors, [])
  console.log('OK : cartes persistantes, gestes, réglages et les 16 jeux.')
} catch (e) {
  console.error(failed.concat(errors).join('\n---\n'))
  process.exitCode = 1
} finally {
  await browser.close()
  server.kill()
}
