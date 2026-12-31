import assert from 'node:assert/strict'
import { start, action, submit } from './start.js'
import { pack } from '../public/gamefile.js'
import { presets } from '../public/games.js'

const { page, stop } = await start()
// Reports every failing scenario, not only the first.
async function every(list) {
  const failed = (await Promise.allSettled(list)).filter((r) => r.reason).map((r) => r.reason)
  if (failed.length > 1) throw Error(failed.map((e) => e.stack || e.message).join('\n\n'))
  if (failed.length) throw failed[0]
}
const names = (p) => p.locator('.seat strong').allInnerTexts()
const seats = (p, n) =>
  p.waitForFunction((n) => document.querySelectorAll('.lobby .seat').length === n, n, { polling: 50 })
const status = (p, text) => p.locator('.lobby [role=status]').getByText(text).waitFor()
async function open(key, size = [1280, 860], options) {
  const p = await page(...size, options)
  if (key) await p.locator('.tile.' + key).click()
  else await action(p, 'create')
  await p.fill('dialog [name=name]', 'Hôte')
  await submit(p)
  await p.locator('.lobby').waitFor()
  return p
}
async function join(host, name, size = [390, 844], options) {
  const p = await page(...size, options)
  await p.goto(host.url())
  await p.fill('dialog [name=name]', name)
  await submit(p)
  await p.locator('.lobby').waitFor()
  return p
}

// What other players do, or a refusal, must not undo what the host is doing.
async function crossing() {
  const a = await open('prisme')
  await action(a, 'rules')
  await a.locator('[data-cmd="tab:setup"]').click()
  await a.locator('[data-cmd="set:hand"]').click()
  await a.fill('[name=hand]', '9')
  await a.evaluate(() => {
    const send = WebSocket.prototype.send
    window.plain = () => (WebSocket.prototype.send = send)
    WebSocket.prototype.send = function (m) {
      if (!m.includes('"op":"config"')) return send.call(this, m)
      window.release = () => send.call(this, m)
    }
  })
  await a.locator('[data-cmd=play]').click()
  const b = await join(a, 'Léa')
  await seats(a, 2)
  await a.evaluate(() => window.release())
  await a.locator('#toast').getByText('La table a changé').waitFor()
  assert.equal(await a.inputValue('[name=hand]'), '9')
  await a.evaluate(() => window.plain())
  await a.locator('[data-cmd=play]').click()
  await a.locator('.studio').waitFor({ state: 'hidden' })
  await action(a, 'rules')
  await a.locator('[data-cmd="tab:setup"]').click()
  await a.locator('[data-cmd="set:hand"]').click()
  assert.equal(await a.inputValue('[name=hand]'), '9')
  await a.locator('[data-cmd=exit]').click()

  // A refused format goes back to the one in use.
  await a.evaluate(() => {
    const send = WebSocket.prototype.send
    WebSocket.prototype.send = function (m) {
      send.call(this, m.replace(/"revision":\d+/, '"revision":-1'))
    }
  })
  await a.selectOption('#team-mode', '2v2')
  await a.locator('#toast').getByText('La table a changé').waitFor()
  assert.equal(await a.inputValue('#team-mode'), 'solo')
  await a.evaluate(() => window.plain())
  await a.selectOption('#team-mode', '3v3')
  await a.locator('.spot button').nth(3).waitFor()

  // The menu of a free seat stays with its team when somebody else sits down.
  await a.locator('.spot[data-group="1"] button').last().click()
  await a.locator('.pop [data-action="bot-1"]').waitFor()
  const before = await a.locator('.spot').count()
  const c = await join(a, 'Max')
  await a.waitForFunction((n) => document.querySelectorAll('.spot').length < n, before)
  assert.equal(await a.locator('.pop [data-action="bot-0"]').count(), 0)
  await Promise.all([a.close(), b.close(), c.close()])
}

async function gather() {
  const a = await open()
  await a.getByRole('heading', { name: 'À quoi on joue ?' }).waitFor()
  assert.equal(await a.locator('[data-action=start]').count(), 0)
  assert.equal(await a.locator('.spot').count(), 2)
  const b = await join(a, 'Léa <b>')
  await seats(a, 2)
  assert.deepEqual(await names(b), ['Léa <b> (toi)', 'Hôte'])
  await status(b, 'L’hôte choisit le jeu.')
  assert.equal(await b.locator('[data-action=choose], [data-action=start], #team-mode').count(), 0)

  // Another tab's state must not close a menu or lose a message being written.
  await a.locator('header [data-action=panel]').click()
  await a.locator('#msg').pressSequentially('Un message long')
  await b.locator('header [data-action=panel]').click()
  await b.fill('#msg', 'Coucou')
  await b.press('#msg', 'Enter')
  await a.locator('.chat').getByText('Coucou').waitFor()
  assert.equal(await a.inputValue('#msg'), 'Un message long')
  assert.equal(await a.evaluate(() => document.activeElement.id), 'msg')
  await a.locator('#panel [data-action=panel]').click()
  await a.locator('.spot button').first().click()
  await a.locator('.pop').getByText('Choisis un jeu', { exact: false }).waitFor()
  await b.fill('#msg', 'Encore')
  await b.press('#msg', 'Enter')
  await a.locator('header .unread').waitFor()
  assert.equal(await a.locator('.pop').count(), 1)
  await a.keyboard.press('Escape')
  assert.equal(await a.locator('.pop').count(), 0)
  assert.ok(await a.evaluate(() => document.activeElement.closest('.spot')))
  await b.locator('#panel [data-action=panel]').click()

  // Game picker: my games first, then models; impossible ones say why.
  await action(a, 'choose')
  await action(a, 'import')
  const limited = {
    ...presets.prisme,
    title: 'Duel maison',
    teamFormats: ['solo', '2v2'],
    teamFormat: 'solo',
    shareHands: true,
  }
  await a.fill('dialog textarea', pack({ key: 'prisme', cfg: limited }))
  await submit(a)
  await a.locator('.picker .choice', { hasText: 'Duel maison' }).click()
  // Each browser receives its own WebSocket update. Only the host renders the selector.
  await Promise.all([
    a.locator('#team-mode').waitFor(),
    b.getByRole('heading', { name: 'Duel maison', level: 2 }).waitFor(),
  ])
  assert.deepEqual(await a.locator('#team-mode option').allInnerTexts(), ['Chacun pour soi', '2 v 2'])
  await action(a, 'choose')
  await a.locator('.picker [aria-current=true]').getByText('Duel maison').waitFor()
  await a.keyboard.press('Escape')

  // Robots, teams and swaps.
  await a.locator('.spot button').click()
  await action(a, 'bot')
  await Promise.all([seats(a, 3), seats(b, 3)])
  await a.locator('#team-mode').selectOption('2v2')
  await status(a, 'Il manque 1 joueur pour commencer.')
  assert.ok(await a.locator('[data-action=start]').isDisabled())
  assert.equal(await a.locator('.spot').count(), 1)
  const team = (p, name) => p.locator('.seat', { hasText: name }).getAttribute('data-group')
  assert.deepEqual([await team(a, 'Hôte'), await team(a, 'Léa')], ['0', '1'])
  await a.locator('.seat', { hasText: 'Léa' }).locator('button').click()
  await a.locator('.pop').getByRole('button', { name: 'Échanger avec Hôte', exact: false }).click()
  await Promise.all(
    [a, b].map((p) =>
      p.locator('.seat[data-group="0"]', { hasText: 'Léa' }).locator('strong').waitFor(),
    ),
  )
  assert.equal(await team(a, 'Hôte'), '1')
  // The guest may only move to a team with a free seat.
  await b.locator('.spot button').click()
  assert.equal(await b.locator('.pop [data-action^=bot]').count(), 0)
  await b.locator('.pop').getByRole('button', { name: 'Venir ici' }).click()
  await Promise.all(
    [a, b].map((p) =>
      p.locator('.seat[data-group="1"]', { hasText: 'Léa' }).locator('strong').waitFor(),
    ),
  )
  await a.locator('.spot button').click()
  await action(a, 'bot-0')
  await seats(a, 4)
  assert.equal(await team(a, 'Mochi'), '0')
  await a.locator('.seat', { hasText: 'Pico' }).locator('button').click()
  await a.locator('.pop').getByRole('button', { name: 'Retirer' }).click()
  await seats(a, 3)
  await a.locator('#team-mode').selectOption('solo')
  await status(a, '3 joueurs sur 8. Vous pouvez commencer.')

  // Launch on the same page, then come back.
  await a.evaluate(() => (window.same = true))
  await action(a, 'start')
  await a.locator('.hand-card').first().waitFor()
  await b.locator('.hand-card').first().waitFor()
  assert.ok(await a.evaluate(() => window.same && !document.querySelector('.lobby')))
  await a.locator('header [data-action=panel]').click()
  await action(a, 'reset')
  await submit(a)
  await Promise.all([seats(a, 3), seats(b, 3)])
  assert.equal(await b.locator('.scene').count(), 0)

  // Somebody away blocks the launch and is named.
  await b.close()
  await status(a, 'Léa <b> est hors ligne.')
  assert.ok(await a.locator('[data-action=start]').isDisabled())
  await a.close()
}

async function human() {
  const a = await open('kems')
  await a.locator('.spot button').first().click()
  assert.equal(await a.locator('.pop [data-action^=bot]').count(), 0)
  await a.locator('.pop').getByText('Ce jeu se joue sans robot.').waitFor()
  await a.close()
}

async function sizes() {
  const long = { ...presets.prisme, title: 'Un titre vraiment très long pour un jeu' }
  await every(
    [
      [1440, 900],
      [768, 1024],
      [390, 844],
      [320, 568],
      [844, 390],
    ].map(async ([w, h]) => {
      const p = await open('prisme', [w, h], { reducedMotion: 'reduce' })
      await p.evaluate(() => localStorage.setItem('motionNotice', '1'))
      const check = async (n) => {
        await p.waitForTimeout(80)
        const bad = await p.evaluate(() => {
          const out = [],
            view = document.querySelector('.lobby').getBoundingClientRect()
          const shown = [
            ...document.querySelectorAll('.lobby :is(button, select, .portrait, strong, h2)'),
          ]
          const boxes = shown
            .filter((el) => el.checkVisibility())
            .map((el) => [el, el.getBoundingClientRect()])
          for (const [el, b] of boxes) {
            const name = el.textContent.trim().slice(0, 20) || el.className
            if (b.left < 0 || b.right > innerWidth || b.top < view.top || b.bottom > innerHeight)
              out.push('hors écran : ' + name)
            if (el.matches('button, select') && (b.width < 43.5 || b.height < 43.5))
              out.push('petit : ' + name)
          }
          const tools = boxes.filter(([el]) => el.matches('.middle *, .foot *'))
          for (const [el, a] of tools)
            for (const [other, b] of boxes)
              if (
                !other.closest('.middle, .foot') &&
                a.left < b.right - 1 &&
                b.left < a.right - 1 &&
                a.top < b.bottom - 1 &&
                b.top < a.bottom - 1
              )
                out.push(el.textContent.trim().slice(0, 14) + ' touche ' + other.textContent.trim())
          return out
        })
        await p.screenshot({ path: `.test-output/lobby-${w}-${n}.png` })
        assert.deepEqual(bad, [], `${w}×${h}, ${n} joueurs`)
      }
      await check(1)
      for (let n = 2; n <= 8; n++) {
        await p.locator('.spot button').first().click()
        await action(p, 'bot')
        await seats(p, n)
        if (n === 4) {
          await p.locator('#team-mode').selectOption('2v2')
          await p.locator('.seat[data-group="1"] button').first().waitFor()
          await check('4-equipes')
          await p.locator('#team-mode').selectOption('solo')
          await p.locator('.spot button').first().waitFor()
        }
      }
      await check(8)
      await action(p, 'choose')
      await p.locator('.picker').waitFor()
      await p.screenshot({ path: `.test-output/lobby-${w}-jeux.png` })
      await action(p, 'import')
      await p.fill('dialog textarea', pack({ key: 'prisme', cfg: long }))
      await submit(p)
      await p.locator('.picker .choice', { hasText: long.title }).click()
      await p.locator('h2:visible').getByText(long.title).last().waitFor()
      await check('titre')
      await p.close()
    }),
  )
}
async function glide() {
  const p = await open('prisme', [1280, 860], { reducedMotion: 'no-preference' })
  await p.locator('.spot button').first().click()
  await action(p, 'bot')
  await seats(p, 2)
  await p.evaluate(() => {
    const animate = Element.prototype.animate
    window.moved = 0
    Element.prototype.animate = function (...args) {
      if (this.matches('.portrait')) window.moved++
      return animate.apply(this, args)
    }
  })
  await action(p, 'start')
  await p.locator('.hand-card').first().waitFor()
  assert.equal(await p.evaluate(() => window.moved), 2)
  await p.close()
}
async function audience() {
  const a = await open()
  const b = await join(a, 'Ami')
  const link = a.url()
  await seats(a, 2)
  await action(a, 'choose')
  await action(a, 'import')
  const cfg = {
    ...presets.prisme,
    title: 'Une pose',
    hand: 1,
    ranks: '1',
    copies: 4,
    actionCards: [],
    rules: presets.prisme.rules.filter((r) => r.when[0]?.test !== 'card'),
  }
  await a.fill('dialog textarea', pack({ key: 'prisme', cfg }))
  await submit(a)
  await a.locator('.picker .choice', { hasText: cfg.title }).click()
  await a.locator('.middle h2', { hasText: cfg.title }).waitFor()
  const c = await page(360, 740)
  await c.goto(link)
  await c.fill('dialog [name=name]', '<Zoé>')
  await c.selectOption('dialog [name=role]', 'watch')
  await submit(c)
  await c.locator('[data-action=sit]').waitFor()
  await seats(c, 2)
  await status(a, /1 spectateur/)
  await action(a, 'start')
  await c.locator('.watch-eye').waitFor()
  await c.reload()
  await c.getByText('Mode spectateur', { exact: true }).waitFor()
  assert.equal(await c.locator('.hand-card, .scene button:enabled:visible').count(), 0)
  assert.equal(await c.locator('.chairs .chair').count(), 2)
  await c.screenshot({ path: '.test-output/spectateur.png' })
  const late = await page(844, 390)
  await late.goto(link)
  await late.fill('dialog [name=name]', 'Retardataire')
  await submit(late)
  await late.locator('.watch-eye').waitFor()
  await late.screenshot({ path: '.test-output/spectateur-paysage.png' })
  await action(late, 'exit')
  await submit(late)
  await late.locator('.scene').waitFor({ state: 'detached' })
  await action(c, 'panel')
  await c.fill('#msg', 'Bien joué')
  await c.press('#msg', 'Enter')
  await c
    .locator('.chat')
    .getByText(/Bien joué/)
    .waitFor()
  await c.locator('#panel [data-action=panel]').click()
  await a.locator('.hand-card').first().press('Enter')
  await action(a, 'play')
  await a.locator('.moves [data-action=back]').waitFor()
  await b.locator('.moves [data-action=back]').waitFor()
  await c
    .locator('.moves')
    .getByText(/En attente du salon/)
    .waitFor()
  await b.screenshot({ path: '.test-output/fin-mobile.png' })
  assert.equal(await a.locator('.moves [data-action=start]').count(), 1)
  await b.locator('.moves [data-action=back]').press('Enter')
  for (const p of [a, b, c]) {
    await seats(p, 2)
    assert.equal(p.url(), link)
    await p.locator('.middle h2', { hasText: cfg.title }).waitFor()
  }
  await action(a, 'audience')
  await a.locator('.audience').getByText(/<Zoé>/).waitFor()
  await a
    .locator('.chat')
    .getByText(/Bien joué/)
    .waitFor()
  await a.locator('#panel [data-action=panel]').click()
  await action(c, 'sit')
  await seats(a, 3)
  await c.locator('.launch [data-action=watch]').press('Enter')
  await seats(a, 2)
  await action(c, 'sit')
  await seats(a, 3)
  await action(a, 'start')
  await c.locator('.hand-card').first().waitFor()
  await a.locator('.hand-card').first().press('Enter')
  await action(a, 'play')
  await a.locator('.moves [data-action=back]').waitFor()
  await action(a, 'back')
  await seats(a, 3)
  await a.locator('.seat', { hasText: 'Hôte (toi)' }).locator('button').click()
  await action(a, 'watch')
  await submit(a)
  await b.locator('[data-action=start]').waitFor()
  await a.locator('[data-action=sit]').waitFor()
  await Promise.all([a, b, c, late].map((p) => p.close()))
}
try {
  await every([crossing(), gather(), human(), sizes(), glide(), audience()])
  console.log(
    'OK : salon à table, menus, équipes, robots, hors ligne, tailles, retour au salon et spectateurs.',
  )
} finally {
  await stop()
}
