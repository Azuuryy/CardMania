import assert from 'node:assert/strict'
import { start, action, submit, fit } from './start.js'
import { pack, unpack } from '../public/gamefile.js'
import { presets } from '../public/games.js'

const { page, stop, url } = await start()
const cmd = (p, key) =>
  p
    .locator('[data-cmd="' + key + '"]')
    .first()
    .click()
const press = (p, key) =>
  p
    .locator('[data-action="' + key + '"]')
    .first()
    .press('Enter')
const field = (p, name) => p.locator('[name="' + name + '"]')
const shot = (p, name) => p.screenshot({ path: '.test-output/reactions-' + name + '.png' })
async function editor() {
  const p = await page(1400, 900)
  await action(p, 'new')
  const i = Object.keys(presets).indexOf('prisme')
  await action(p, 'pick-' + (i < 4 ? i : i + 1))
  await cmd(p, 'announcement')
  await cmd(p, 'callOn')
  await field(p, 'announcement.label').fill('Dernière <carte> !')
  await field(p, 'callDeadline').selectOption('timer')
  await field(p, 'announcement.seconds').fill('9')
  await p.keyboard.press('Escape')
  await cmd(p, 'tab:setup')
  await cmd(p, 'set:stock')
  await field(p, 'drawPolicy.after').selectOption('last')
  await field(p, 'drawPolicy.limit').fill('2')
  await p.keyboard.press('Escape')
  await cmd(p, 'tab:deck')
  await cmd(p, 'card-add')
  const index = presets.prisme.actionCards.length
  await field(p, 'actionCards.' + index + '.name').fill('Force 4')
  const cumulative = p.getByRole('checkbox', { name: 'Cumulable', exact: true })
  const dispute = p.getByRole('checkbox', { name: 'Contestable', exact: true })
  assert.equal(await p.getByText('Réponses autorisées').count(), 0)
  await dispute.press('Space')
  assert.equal(await p.getByText('Réponses autorisées').count(), 0)
  await cumulative.press('Space')
  await p.selectOption('[name$="dispute.success.effect"]', 'cancel')
  await p.fill('[name$="dispute.failure.extra"]', '3')
  await p.fill('[name$="then.0.value"]', '4')
  await p.locator('[data-cmd^="criterion:"][data-cmd$=":add"]').click()
  await p.selectOption('[name$="dispute.more.0"]', 'ordinary')
  await p.selectOption('[name$="dispute.any"]', 'true')
  await p.locator('.consequence.success .add').click()
  await p.selectOption('[name$="success.then.0.who"]', 'actor')
  await p.fill('[name$="success.then.0.value"]', '9')
  await p.locator('.consequence.success .add').click()
  await p.selectOption('[name$="success.then.1.op"]', 'tokens')
  await p.fill('[name$="success.then.1.value"]', '7')
  await p.locator('.consequence.failure .add').click()
  await p.locator('.consequence.failure .remove-sub').click()
  assert.equal(await p.locator('.consequence.failure [data-fold=sub]').count(), 0)
  const main = p.locator('[data-fold="effect"]').first()
  await main.press('Space')
  assert.match(await main.innerText(), /\+4/)
  assert.equal(await dispute.isVisible(), false)
  await p.fill('[name="actionCards.' + index + '.name"]', 'Force 4')
  assert.equal(await main.getAttribute('aria-expanded'), 'false')
  await main.press('Enter')
  assert.equal(await p.inputValue('[name$="dispute.failure.extra"]'), '3')
  await p.keyboard.press('Escape')
  await cmd(p, 'tab:rules')
  const double = p.locator('.card-rule', { hasText: 'Pioche double' })
  assert.equal(await double.locator('.effect-badge.draw').innerText(), '+2')
  assert.equal(await double.locator('.effect-badge.draw .glyph').count(), 0)
  await double.click()
  await cumulative.press('Space')
  await cumulative.press('Space')
  assert.equal(await p.getByText('Réponses autorisées').count(), 0)
  await cumulative.press('Space')
  assert.equal(await double.locator('.effect-badge.stack use[href$="#layers-plus"]').count(), 1)
  assert.equal(await double.locator('.effect-badge.stack use[href$="#repeat-2"]').count(), 0)
  const reply = p.locator('[data-reply]:not(:disabled)')
  await reply.press('Space')
  assert.ok(await reply.isChecked())
  await shot(p, 'editor')
  await p.setViewportSize({ width: 360, height: 740 })
  await reply.scrollIntoViewIfNeeded()
  await fit(p)
  await shot(p, 'mobile')
  assert.ok(await p.locator('.drawer').evaluate((e) => e.scrollWidth <= e.clientWidth + 1))
  await p.keyboard.press('Escape')
  await cmd(p, 'save')
  await p.waitForFunction(() => localStorage.games)
  const cfg = await p.evaluate(() => JSON.parse(localStorage.games)[0].cfg)
  assert.equal(cfg.announcement.label, 'Dernière <carte> !')
  assert.equal(cfg.announcement.seconds, 9)
  assert.deepEqual(cfg.drawPolicy, { when: 'always', after: 'last', limit: 2 })
  const draw = cfg.rules.find((r) => r.when[0]?.value === 'draw').then[0]
  assert.deepEqual(draw.replies, [cfg.actionCards.at(-1).id])
  assert.equal(draw.value, 2)
  assert.equal(cfg.rules.at(-1).then[0].dispute.failure.extra, 3)
  assert.equal(cfg.rules.at(-1).then[0].dispute.success.effect, 'cancel')
  const d = unpack(pack({ key: 'prisme', cfg })).cfg.rules.at(-1).then[0].dispute
  assert.deepEqual(d.more, ['ordinary'])
  assert.equal(d.any, true)
  assert.deepEqual(d.success.then, [
    { op: 'peek', who: 'actor', value: 9 },
    { op: 'tokens', who: 'challenger', value: 7 },
  ])
  assert.equal(draw.same, true)
  assert.equal(unpack(pack({ key: 'prisme', cfg })).cfg.rules.at(-1).then[0].value, 4)
  await p.close()
}
const preset = () => {
  const cfg = structuredClone(presets.prisme)
  const s = cfg.rules.find((r) => r.when[0]?.value === 'draw')
  s.then = [
    {
      op: 'stackDraw',
      value: 2,
      same: true,
      replies: [],
      keep: false,
      optional: true,
      dispute: {
        condition: 'rank',
        success: {
          effect: 'return',
          extra: 0,
          keep: true,
          then: [{ op: 'peek', value: 3, who: 'challenger' }],
        },
        failure: { effect: 'accept', extra: 2, keep: false },
      },
    },
  ]
  cfg.rules = cfg.rules.filter((r) => r.when[0]?.test !== 'card' || r === s)
  cfg.actionCards = [{ ...cfg.actionCards.find((a) => a.id === 'draw'), face: '1' }]
  Object.assign(cfg, {
    title: 'Réactions',
    ranks: '1',
    copies: 99, // 396 cards in the same imported WebSocket game
    hand: 2,
    drawPolicy: { when: 'always', after: 'any', limit: 1 },
    announcement: {
      label: 'Une carte !',
      count: 1,
      audience: 'opponents',
      seconds: 0,
      penalty: 2,
      falsePenalty: 0,
    },
  })
  return cfg
}
async function multi() {
  const users = []
  const looks = new Map()
  let leaked = false,
    observed = false
  for (const [w, h] of [
    [1280, 860],
    [390, 844],
    [844, 390],
  ]) {
    const p = await page(w, h, { reducedMotion: 'reduce' })
    p.on('websocket', (ws) =>
      ws.on('framereceived', ({ payload }) => {
        if (String(payload).includes('"disputeProof"')) leaked = true
        if (String(payload).includes('"debt":{')) observed = true
        const room = JSON.parse(String(payload)).room
        if (room?.inspections) leaked = true
        if (room?.inspection) {
          if (room.me !== 1 && 'cards' in room.inspection) leaked = true
          looks.set(room.me, room.inspection)
        }
      }),
    )
    if (!users.length) {
      // The first page may already have connected before we installed the frame listener.
      await p.reload()
      await action(p, 'saved')
      await action(p, 'import')
      await p.fill('dialog textarea', pack({ key: 'prisme', cfg: preset() }))
      await submit(p)
      await action(p, 'game-0')
    } else await p.goto(users[0].url())
    await p.fill('dialog input[name=name]', 'Joueur ' + users.length)
    await submit(p)
    await p.locator('header .code b').waitFor()
    users.push(p)
  }
  const [a, b, c] = users
  // Each browser receives the same play independently over its own WebSocket.
  const waitForHand = (p, size) =>
    p.waitForFunction((n) => document.querySelectorAll('.hand-card').length === n, size)
  await a.locator('.seat strong').nth(2).waitFor()
  await action(a, 'start')
  await a.locator('.stock b').getByText('389', { exact: true }).waitFor()
  const choose = (p) => p.locator('.hand-card').first().press('Enter')
  await choose(a)
  await press(a, 'play')
  await b.getByText('Piocher 2', { exact: true }).waitFor()
  await b.reload()
  await b.getByText('Piocher 2', { exact: true }).waitFor()
  for (const p of [b, c]) {
    const button = p.locator('.report-call')
    assert.ok(await button.isEnabled())
    await button.click({ trial: true })
    assert.match(await button.innerText(), /Joueur 0/)
  }
  await shot(b, 'debt')
  await shot(c, 'landscape')
  await Promise.all(
    [b, c].map((p) => p.locator('.calls [data-action^=report-]').evaluate((e) => e.click())),
  )
  await waitForHand(a, 3)
  await b.locator('.calls [data-action^=report-]').waitFor({ state: 'detached' })
  assert.equal(await a.locator('.hand-card').count(), 3)
  await choose(b)
  await press(b, 'arm')
  await press(b, 'play')
  await c.getByText('Piocher 4', { exact: true }).waitFor()
  assert.equal(await c.locator('.calls [data-action^=report-]').count(), 0)
  await c.getByText('Piocher 4', { exact: true }).click()
  await waitForHand(c, 6)
  await a.locator('[data-action=draw]:enabled').click()
  await action(a, 'finish')
  // The host needs the new revision before sending the next lobby command.
  await Promise.all([
    a.locator('[data-action=finish]').waitFor({ state: 'detached' }),
    b.locator('[data-action=draw]:enabled').waitFor(),
  ])
  // Arm before choosing a card. It stays private, and drawing cancels it.
  async function reset() {
    if (!(await a.locator('[data-action=reset]').isVisible()))
      await a.locator('header [data-action=panel]').click()
    await action(a, 'reset')
    await submit(a)
    await Promise.all(users.map((p) => p.locator('.seat strong').nth(2).waitFor()))
    await action(a, 'start')
    await Promise.all(users.map((p) => waitForHand(p, 2)))
    await a.locator('.arm-call').waitFor()
  }
  await reset()
  await press(a, 'arm')
  assert.equal(await a.locator('.arm-call').getAttribute('aria-pressed'), 'true')
  await press(a, 'draw')
  await waitForHand(a, 3)
  assert.equal(await a.locator('.arm-call').count(), 0)
  assert.ok(await c.locator('.report-call').isDisabled())
  await reset()
  await press(a, 'arm')
  await choose(a)
  await choose(a)
  assert.equal(await a.locator('.arm-call').getAttribute('aria-pressed'), 'true')
  for (const p of [b, c]) {
    assert.ok(await p.locator('.report-call').isDisabled())
    assert.doesNotMatch(await p.locator('.table-info').innerText(), /Une carte !/)
  }
  await a.locator('.hand-card').first().dragTo(a.locator('.felt'), { force: true })
  await Promise.all([
    c
      .locator('.table-info')
      .getByText(/Une carte !/)
      .waitFor(),
    waitForHand(a, 1),
  ])
  assert.ok(await c.locator('.report-call').isDisabled())
  assert.equal(await a.locator('.hand-card').count(), 1)

  // Cancel the preparation, then play. Only opponents can react.
  await reset()
  await press(a, 'arm')
  await press(a, 'arm')
  await choose(a)
  await press(a, 'play')
  await Promise.all([c.locator('.report-call:enabled').waitFor(), waitForHand(a, 1)])
  assert.equal(await a.locator('[data-action^=announce-], .arm-call').count(), 0)
  await b.getByText('Piocher 2', { exact: true }).waitFor()
  assert.ok(observed && !leaked)
  assert.equal(await a.locator('[data-action^=dispute-]').count(), 0)
  await b.locator('[data-action^=dispute-]').click()
  await b.getByText(/Tu pioches 4/).waitFor()
  // Reporting the missed announcement neither expires the dispute nor changes its evidence.
  await c.locator('.report-call').click()
  await waitForHand(a, 3)
  await b.locator('.chair[data-seat="0"] .badge', { hasText: /^3$/ }).waitFor({ state: 'attached' })
  await submit(b)
  await waitForHand(a, 5)
  await b.locator('[data-action=draw]:enabled').waitFor()
  await Promise.all(users.map((p) => p.locator('.inspection:not([hidden])').waitFor()))
  assert.equal(looks.size, 3)
  assert.equal(leaked, false)
  assert.equal(looks.get(1).cards.length, 1)
  for (const p of [a, c]) {
    assert.equal(await p.locator('.look-card .back-fill').count(), 1)
    assert.equal(await p.locator('.look-card .front svg').count(), 0)
  }
  assert.equal(await b.locator('.look-card .front svg').count(), 1)
  await Promise.all([shot(b, 'look'), shot(c, 'hidden')])
  await choose(b)
  await b.locator('.inspection').waitFor({ state: 'hidden', timeout: 6500 })
  assert.equal(await b.locator('.look-card').count(), 0)
  assert.equal(await b.locator('.hand-card').first().getAttribute('aria-pressed'), 'true')
  for (const p of users) {
    await fit(p)
    await p.close()
  }
}
async function example() {
  const p = await page(1250, 830)
  await p.goto(url + '/?exemple=reactions')
  await p.locator('.studio .card-rule', { hasText: 'Onde' }).first().waitFor()
  await p.locator('.card-rule', { hasText: 'Onde' }).click()
  const effects = p.locator('[data-fold=effect]')
  const first = effects.first(),
    second = effects.nth(1)
  const dispute = p.locator('[data-fold=dispute]')
  if (
    await p.evaluate(
      () => CSS.supports('appearance', 'base-select') && 'HTMLSelectedContentElement' in window,
    )
  ) {
    const choice = p.locator('.part [name$=".op"]').first()
    assert.equal(await choice.locator('option[value=peek] .glyph').count(), 1)
    assert.equal(await p.locator('.part selectedcontent .challenge').count(), 1)
    assert.equal(await choice.locator('option[value=nextDraw] use[href$="#layers-plus"]').count(), 1)
    assert.equal(await choice.locator('option[value=reverse] use[href$="#repeat-2"]').count(), 1)
    await choice.click()
    await p.locator('.action-choice:open').waitFor()
    await p.keyboard.press('Escape')
    await p.locator('.action-choice:open').waitFor({ state: 'detached' })
    assert.ok(await first.isVisible())
  }
  assert.equal(await effects.count(), 2)
  assert.equal(await first.getAttribute('aria-expanded'), 'true')
  assert.equal(await second.getAttribute('aria-expanded'), 'false')
  await first.press('Space')
  await shot(p, 'folded')
  assert.equal(await first.evaluate((e) => document.activeElement === e), true)
  assert.equal(await p.locator('[name$="then.0.op"]:not([name*=".dispute."])').isVisible(), false)
  await second.press('Enter')
  await p.selectOption('[name$="then.1.op"]', 'reverse')
  assert.equal(await first.getAttribute('aria-expanded'), 'false')
  assert.match(await second.innerText(), /Inverser/)
  await p.selectOption('[name$="then.1.op"]', 'choose')
  await second.click()
  await first.click()
  await p.locator('[data-fold=cumulative]').click()
  await p.locator('[name$="then.0.same"]').uncheck()
  assert.equal(await dispute.getAttribute('aria-expanded'), 'false')
  await p.locator('[name$="then.0.same"]').check()
  await p.locator('[data-fold=cumulative]').click()
  await shot(p, 'onde')
  await dispute.click()
  await p.setViewportSize({ width: 320, height: 680 })
  await p.locator('[name$="dispute.condition"]').scrollIntoViewIfNeeded()
  await fit(p)
  assert.ok(await p.locator('.drawer').evaluate((e) => e.scrollWidth <= e.clientWidth + 1))
  await shot(p, 'fold-mobile')
  await p.setViewportSize({ width: 1250, height: 830 })
  await p.locator('[name$="failure.extra"]').scrollIntoViewIfNeeded()
  await shot(p, 'dispute')
  await p.keyboard.press('Escape')
  await cmd(p, 'test')
  await p.locator('.hand-card').first().waitFor()
  assert.equal(await p.locator('.hand-card').count(), 5)
  await p.goto(url + '/?exemple=reactions&jouer')
  await p.locator('.hand-card').first().waitFor()
  for (const outcome of ['justifiee', 'refusee']) {
    await p.goto(url + '/?exemple=reactions&contestation=' + outcome)
    await p.locator('[data-action^=dispute-]').click()
    await p.getByText(/Tu pioches 6/).waitFor()
    await p.getByText(/couleur demandée \(Rouge\)/).waitFor()
    await submit(p)
    await p
      .getByText(outcome === 'justifiee' ? /Contestation justifiée/ : /Contestation refusée/)
      .first()
      .waitFor()
    assert.equal(await p.locator('.hand-card').count(), outcome === 'justifiee' ? 5 : 11)
    assert.equal(await p.locator('.look-card .front svg').count(), 4)
    if (outcome === 'justifiee') {
      await p.waitForFunction(() => {
        const c = document.querySelectorAll('.look-card')
        const [left, right] = [c[0], c[3]].map((e) => e.getBoundingClientRect())
        return left.x < innerWidth / 2 && right.x > innerWidth / 2 && left.width > 90
      })
      await shot(p, 'practice')
      await p.locator('.inspection').click()
      assert.equal(await p.locator('.look-card').count(), 0)
      assert.equal(await p.locator('.look-away .front svg').count(), 0)
      await p.locator('.look-away').first().waitFor({ state: 'detached' })
    }
    await fit(p)
  }
  assert.equal(await p.evaluate(() => localStorage.games), undefined)
  await p.close()
}
try {
  await example()
  await editor()
  await multi()
  console.log(
    'OK · règles de table, réponses multiples, restauration, signalements concurrents, pioche et cumul à trois.',
  )
} finally {
  await stop()
}
