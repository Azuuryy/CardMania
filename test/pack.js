import assert from 'node:assert/strict'
import { start, action, fit } from './start.js'

const { page, stop } = await start()
const cmd = (p, value) =>
  p
    .locator('[data-cmd="' + value + '"]')
    .first()
    .click()
const stored = (p) => p.evaluate(() => JSON.parse(localStorage.games || '[]').map((g) => g.cfg))
const open = async (p, key) => {
  const i = await p.evaluate(async (key) => {
    const { presets } = await import('/games.js')
    return Object.keys(presets).indexOf(key)
  }, key)
  await action(p, 'new')
  await action(p, 'pick-' + (i < 4 ? i : i + 1))
  await p.locator('.studio .map').waitFor()
}
const toast = (p, text) => p.locator('#toast').getByText(text, { exact: false }).waitFor()
const list = (p, path = 'ranks') =>
  p
    .locator('[data-list="' + path + '"] .token')
    .evaluateAll((all) => all.map((el) => el.dataset.value).join(' '))
const token = (p, v, path = 'ranks') => p.locator(`[data-list="${path}"] .token[data-value="${v}"]`)
const save = async (p) => {
  await cmd(p, 'save')
  await toast(p, 'Enregistré')
  return (await stored(p))[0]
}
const adder = '[name="add:ranks"]'
const total = (p) => p.locator('.pack-total').innerText()

// A value becomes a token: keys, paste, blur, removal and undo.
async function values() {
  const p = await page(1280, 860)
  await open(p, 'prisme')
  await cmd(p, 'tab:deck')
  assert.equal(await total(p), '63 cartes')
  const first = await list(p)
  await p.locator(adder).pressSequentially('14')
  await p.keyboard.press('Enter')
  assert.equal(await list(p), first + ' 14')
  assert.equal(await total(p), '67 cartes')
  await p.keyboard.type('15 16,')
  assert.equal(await list(p), first + ' 14 15 16')
  await p.keyboard.type('14 ')
  await toast(p, '14 est déjà là')
  await p.keyboard.press('Backspace')
  assert.equal(await list(p), first + ' 14 15')
  await p.fill(adder, 'A B C')
  assert.equal(await list(p), first + ' 14 15 A B C')
  // What is typed counts even when the very next click is elsewhere.
  await p.locator(adder).pressSequentially('Z')
  await cmd(p, 'suit:1')
  await p.locator('.drawer h2').getByText('Couleur').waitFor()
  assert.equal(await list(p), first + ' 14 15 A B C Z')
  await p.locator(adder).pressSequentially('Y')
  assert.deepEqual((await save(p)).ranks, first + ' 14 15 A B C Z Y')
  await p.waitForTimeout(350)
  assert.equal(await list(p), first + ' 14 15 A B C Z Y')
  await p.locator(adder).pressSequentially('W')
  await p.keyboard.press('Escape')
  assert.equal(await p.inputValue(adder), '')
  assert.ok(!(await list(p)).includes('W'))
  await token(p, 'Y').getByRole('button').click()
  await toast(p, 'Y retiré')
  await action(p, 'undo')
  assert.ok((await list(p)).endsWith('Z Y'))
  // Leaving an unconfirmed value must not dismiss the title field on redraw.
  await p.fill(adder, 'Q')
  await cmd(p, 'rename')
  await token(p, 'Q').waitFor()
  await p.waitForTimeout(350)
  assert.equal(await p.evaluate(() => document.activeElement.name), 'title')
  await p.keyboard.type('Tourbillon')
  const changed = await save(p)
  assert.equal(changed.title, 'Tourbillon')
  assert.ok(changed.ranks.endsWith('Z Y Q'))
  await p.close()
}

// Strength follows the order of the tokens, with the keyboard, the mouse and a finger.
async function order() {
  const p = await page(1280, 860)
  await open(p, 'president')
  await cmd(p, 'tab:deck')
  const start = (await list(p)).split(' ')
  await token(p, start[0]).focus()
  await p.keyboard.press('ArrowRight')
  await p.keyboard.press('ArrowRight')
  assert.equal(await list(p), [start[1], start[2], start[0], ...start.slice(3)].join(' '))
  assert.equal(await p.evaluate(() => document.activeElement.dataset.value), start[0])
  const box = async (v) => {
    const b = await token(p, v).boundingBox()
    return [b.x + 12, b.y + b.height / 2]
  }
  await p.mouse.move(...(await box(start[0])))
  await p.mouse.down()
  const [x, y] = await box(start[1])
  await p.mouse.move(x + 6, y, { steps: 8 })
  await p.mouse.up()
  assert.equal(await list(p), start.join(' '))
  // The rule tied to a removed value pauses, says so and comes back.
  await token(p, '2').press('Delete')
  await toast(p, 'Règle désactivée')
  await p.locator('.diagnostic').getByText('désactivée').waitFor()
  await action(p, 'undo')
  assert.equal(await list(p), start.join(' '))
  assert.equal(await p.locator('.diagnostic').innerText(), '')
  const saved = await save(p)
  assert.ok(saved.rules.every((r) => !r.off && !r.detached))
  await p.close()
}

async function families() {
  const p = await page(1280, 860)
  await open(p, 'prisme')
  await cmd(p, 'tab:deck')
  await cmd(p, 'suit:0')
  await p.fill('[name=suit-name]', 'Rubis clair')
  assert.equal(await p.locator('.map [data-cmd="suit:0"]').innerText(), 'Rubis-clair')
  await p.fill('[name="palette.0"]', '#aa3322')
  await cmd(p, 'suit-down')
  assert.equal(await p.locator('.map [data-cmd="suit:1"]').innerText(), 'Rubis-clair')
  await p.keyboard.press('Escape')
  assert.equal(await p.evaluate(() => document.activeElement.dataset.cmd), 'suit:1')
  await cmd(p, 'suit:0')
  await cmd(p, 'suit-drop')
  await toast(p, 'retiré')
  await cmd(p, 'suit-add')
  await p.locator('.drawer h2').getByText('Couleur').waitFor()
  await cmd(p, 'step:copies:1')
  assert.equal(await p.inputValue('[name=copies]'), '2')
  await p.fill('[name=copies]', '9')
  await cmd(p, 'step:copies:1')
  await cmd(p, 'extra-add')
  assert.equal(await p.inputValue('[name=copies]'), '10')
  await cmd(p, 'extra:0')
  await p.fill('[name="extras.0.copies"]', '11')
  await cmd(p, 'step:extras.0.copies:1')
  await p.selectOption('[name="extras.0.type"]', 'free')
  await p.locator('[name="add:extras.0.ranks"]').pressSequentially('X ')
  assert.equal(await list(p, 'extras.0.ranks'), '1 2 3 X')
  await p.fill('[name=extra-sign]', '✿')
  const saved = await save(p)
  assert.equal(saved.suits.split(' ')[0], 'Rubis-clair')
  assert.equal(saved.palette[0], '#aa3322')
  assert.equal(saved.copies, 10)
  assert.deepEqual(saved.extras, [{ symbol: '✿', ranks: '1 2 3 X', type: 'free', copies: 12 }])
  assert.ok(parseInt(await total(p)) > 300)
  await cmd(p, 'extra-drop')
  assert.equal(await p.locator('.map [data-cmd^="extra:"]').count(), 0)
  await cmd(p, 'colours:0')
  assert.equal(await p.locator('.diagnostic').innerText(), '')
  await action(p, 'undo')
  assert.equal(await p.locator('.map [data-cmd="suit:0"]').innerText(), 'Rubis-clair')
  await p.close()
}

async function actions() {
  const p = await page(1280, 860)
  await open(p, 'prisme')
  await cmd(p, 'tab:deck')
  const before = await p.locator('.map [data-cmd^="card:"]').count()
  await cmd(p, 'card-add')
  const i = before
  await p.fill(`[name="actionCards.${i}.name"]`, 'Feu')
  await p.fill('[name$="then.0.value"]', '3')
  await cmd(p, 'icon:flame')
  await p.locator(`.map [data-cmd="card:${i}"]`).getByText('Feu × 4').waitFor()
  await p.locator('.drawer .pack-big').getByText('3').first().waitFor()
  let saved = await save(p)
  assert.equal(saved.actionCards.at(-1).icon, 'flame')
  assert.deepEqual(saved.rules.at(-1).then, [{ op: 'nextDraw', value: 3 }])
  assert.equal(saved.rules.at(-1).name, 'Feu')
  await p.selectOption('[name$="then.0.op"]', 'skip')
  await p.check(`[name="actionCards.${i}.neutral"]`)
  await p.locator(`.map [data-cmd="card:${i}"]`).getByText('Feu × 1').waitFor()
  await p.fill(`[name="actionCards.${i}.copies"]`, '301')
  await cmd(p, 'step:actionCards.' + i + '.copies:1')
  await p.locator(`.map [data-cmd="card:${i}"]`).getByText('Feu × 302').waitFor()
  await cmd(p, 'card-drop')
  await toast(p, 'supprimées')
  assert.equal(await p.locator('.map [data-cmd^="card:"]').count(), before)
  await action(p, 'undo')
  saved = await save(p)
  assert.equal(saved.actionCards.at(-1).name, 'Feu')
  assert.equal(saved.actionCards.at(-1).copies, 302)
  assert.deepEqual(saved.rules.at(-1).then, [{ op: 'skip' }])
  // In a traditional pack, an action can use an existing value.
  await cmd(p, 'exit')
  await open(p, 'president')
  await cmd(p, 'tab:deck')
  await cmd(p, 'card-add')
  await p.selectOption('[name="actionCards.0.face"]', '7')
  assert.equal(await p.locator('[data-batch]').count(), 0)
  await p.locator('.map [data-cmd="card:0"]').getByText('× 4').waitFor()
  assert.equal(await total(p), '52 cartes')
  await p.selectOption('[name="actionCards.0.face"]', '')
  assert.equal(await p.locator('.diagnostic').innerText(), '')
  await cmd(
    p,
    'linked:' +
      (await p.evaluate(
        () => document.querySelector('[data-cmd^="linked:"]').dataset.cmd.split(':')[1],
      )),
  )
  await p.locator('.map [data-rule][aria-pressed=true]').waitFor()
  await p.close()
}

async function batchQuantities() {
  const p = await page(1280, 860)
  await open(p, 'prisme')
  await cmd(p, 'tab:deck')
  const pick = (name) => p.getByRole('checkbox', { name: 'Sélectionner ' + name, exact: true })
  const copies = p.locator('[name="batchCopies"]')
  const apply = p.locator('[data-cmd="batch-apply"]')
  await pick('Libre').check()
  assert.equal(await copies.inputValue(), '3')
  await pick('Pause').press('Space')
  assert.equal(await copies.inputValue(), '')
  for (const bad of ['0', '1.5', '9007199254740991']) {
    await copies.fill(bad)
    assert.ok(await apply.isDisabled())
  }
  await copies.fill('2')
  await p.locator('.batch-summary').getByText('63 → 66').waitFor()
  assert.equal(await total(p), '63 cartes')
  await apply.click()
  assert.equal(await total(p), '66 cartes')
  await p.getByText('Pause × 8').waitFor()
  await p.getByText('Libre × 2').waitFor()
  await action(p, 'undo')
  assert.equal(await total(p), '63 cartes')
  await p.getByText('Libre × 3').waitFor()
  await p.getByText('Pause × 4').waitFor()
  await copies.fill('6')
  await cmd(p, 'step:batchCopies:1')
  await apply.click()
  await cmd(p, 'card:1')
  await p.fill('[name="actionCards.1.copies"]', '2')
  const saved = await save(p)
  assert.deepEqual(
    saved.actionCards.map((a) => a.copies),
    [1, 2, 1, 1, 7],
  )
  assert.ok(!('batchCopies' in saved))
  await p.keyboard.press('Escape')
  await p.setViewportSize({ width: 320, height: 568 })
  await cmd(p, 'batch-all')
  assert.equal(await p.locator('[data-batch]:checked').count(), 5)
  assert.ok(await p.locator('.map').evaluate((el) => el.scrollWidth <= el.clientWidth))
  await cmd(p, 'batch-all')
  assert.equal(await p.locator('[data-batch]:checked').count(), 0)
  await p.close()
}

async function setup() {
  const p = await page(1280, 860)
  await open(p, 'president')
  await cmd(p, 'tab:setup')
  for (const [name, value] of Object.entries({
    hand: 7,
    reserve: 2,
    tokens: 50,
    limit: 21,
    exchange: 1,
    reduceAt: 6,
  })) {
    await cmd(p, 'set:' + (name === 'reduceAt' ? 'reduce' : name))
    await p.fill(`[name=${name}]`, String(value))
  }
  await cmd(p, 'set:hand')
  await p.locator('.map [data-cmd="set:hand"]').getByText('7 cartes').waitFor()
  await cmd(p, 'step:hand:1')
  await cmd(p, 'set:pass')
  await p.selectOption('[name=pass]', 'turn')
  await p.selectOption('[name=interrupt]', 'cutter')
  await p.locator('.map [data-cmd="set:pass"]').getByText('Coupe', { exact: false }).waitFor()
  await cmd(p, 'set:pile')
  await p.check('[name=flip]')
  await cmd(p, 'set:stock')
  await p.check('[name=draw]')
  await cmd(p, 'set:notes')
  await p.fill('[name=notes]', 'Amuse-toi <bien> !')
  await p.locator('.map [data-cmd="set:notes"]').getByText('Amuse-toi <bien> !').waitFor()
  await cmd(p, 'set:hand')
  const saved = await save(p)
  assert.deepEqual(
    [saved.hand, saved.reserve, saved.tokens, saved.limit, saved.exchange, saved.reduceAt],
    [8, 2, 50, 21, 1, 6],
  )
  assert.deepEqual([saved.pass, saved.interrupt, saved.flip, saved.draw], ['turn', 'cutter', true, true])
  await p.close()
}

async function contracts() {
  const p = await page(1280, 860)
  await open(p, 'president')
  await cmd(p, 'tab:contracts')
  await cmd(p, 'points-on')
  await p.fill('[name="price.points"]', '2')
  await cmd(p, 'count-add')
  assert.equal(await p.locator('[data-cmd="count-add"]').count(), 0)
  await cmd(p, 'price-add')
  await cmd(p, 'take:♠A')
  await p.fill('[name="price.points"]', '1.3')
  await p.locator('[name="price.role"]').selectOption('*')
  await cmd(p, 'bid-add')
  await p.fill('[name="auction.0.name"]', 'Petite')
  await cmd(p, 'bid-add')
  await cmd(p, 'bid-up')
  await cmd(p, 'goal-add')
  await p.fill('[name="goal.0"]', '56')
  await cmd(p, 'goal-add')
  await p.fill('[name="goal.1"]', '51')
  let saved = await save(p)
  assert.equal(saved.points, '*=2 ♠A=1.5*')
  assert.equal(saved.goals, '56 51')
  assert.equal(saved.auction[1].name, 'Petite')
  assert.ok(saved.rules.some((r) => r.then[0]?.op === 'score'))
  await cmd(p, 'set:trumps')
  await cmd(p, 'trump-on')
  assert.equal(await p.locator('.diagnostic').innerText(), '')
  await token(p, 'A', 'trumpRanks').press('ArrowLeft')
  await p.locator('[data-cmd^="trump:"]').first().click()
  await p.fill('[name="trump.points"]', '14')
  saved = await save(p)
  assert.equal([saved.min, saved.max, saved.auction.length].join(), '4,4,4')
  assert.match(saved.trumpPoints, /=14$/)
  assert.notEqual(saved.trumpRanks, saved.ranks)
  await cmd(p, 'trump-off')
  await action(p, 'undo')
  assert.equal((await list(p, 'trumpRanks')).split(' ').length, saved.ranks.split(' ').length)
  await p.close()
}

// Every element of every model opens, at every size, and nothing overflows nor is too small.
// The dark outline of a pictogram goes past its 24 × 24 box and must not be cut there.
async function outlines() {
  const p = await page(700, 900)
  await p.evaluate(async () => {
    const { front } = await import('/scene/faces.js')
    const { presets } = await import('/games.js')
    const cfg = structuredClone(presets.prisme)
    cfg.actionCards = [{ id: 'x', name: 'Pause', icon: 'ban', copies: 1 }]
    const box = document.createElement('div')
    box.style.cssText = 'position:fixed;inset:0;z-index:99;background:#fff'
    box.innerHTML = front({ suit: 0, symbol: 'R', value: 'Pause', type: 'action', actionId: 'x' }, cfg)
    box.firstChild.style.cssText = 'position:absolute;left:0;top:0;width:600px;height:840px'
    document.body.append(box)
  })
  await p.waitForLoadState('networkidle')
  const dark = async () => {
    const shot = [...(await p.screenshot())]
    return p.evaluate(async (shot) => {
      const image = await createImageBitmap(new Blob([new Uint8Array(shot)], { type: 'image/png' }))
      const pen = new OffscreenCanvas(image.width, image.height).getContext('2d')
      pen.drawImage(image, 0, 0)
      // Just outside the left and right edges of the box, at the height of the ring.
      return [25, 75].map(
        (x) => Math.max(...pen.getImageData(x * 6, 72 * 6, 1, 1).data.slice(0, 3)) < 70,
      )
    }, shot)
  }
  assert.deepEqual(await dark(), [true, true], 'contour coupé')
  await p.close()
}

async function everything(w, h, from, to) {
  const p = await page(w, h)
  const keys = await p.evaluate(async () => Object.keys((await import('/games.js')).presets))
  for (const key of keys.slice(from, to)) {
    await open(p, key)
    for (const tab of ['deck', 'setup', 'contracts']) {
      await cmd(p, 'tab:' + tab)
      const check = async (name) => {
        const wrong = await p.evaluate(() => {
          const seen = [
            ...document.querySelectorAll('.studio :is(button, select, input:not([type=checkbox]))'),
          ]
            .filter(
              (el) =>
                el.checkVisibility() &&
                !el.closest('#toast') &&
                !el.matches('.scrim, .game-name button'),
            )
            .filter(
              (el) =>
                el.getBoundingClientRect().width < 43.5 || el.getBoundingClientRect().height < 43.5,
            )
            .map((el) => 'petit : ' + (el.dataset.cmd || el.name))
          const wide = [...document.querySelectorAll('.studio :is(.map, .drawer, .studio-bar)')]
            .filter((el) => el.scrollWidth > el.clientWidth + 1)
            .map((el) => 'déborde : ' + el.className)
          const text = document.querySelector('.editor').innerText
          return [...seen, ...wide, ...(/undefined|NaN|\[object/.test(text) ? ['texte'] : [])]
        })
        assert.deepEqual(wrong, [], [w, key, tab, name].join(' '))
      }
      await check('page')
      const parts = await p
        .locator('.map [data-cmd]')
        .evaluateAll((all) =>
          all
            .map((el) => el.dataset.cmd)
            .filter(
              (c) =>
                /^(suit|extra|card|set|price|trump|bid|goal|price-add):?/.test(c) &&
                !/-(on|off|drop)|(suit|extra|card|bid|goal)-add/.test(c),
            ),
        )
      const step = Math.ceil(parts.length / 7)
      for (const part of w > 1000 ? parts : parts.filter((_, i) => i % step === 0)) {
        await p.evaluate((c) => document.querySelector(`.map [data-cmd="${c}"]`).click(), part)
        await p.locator('.drawer h2').waitFor()
        await check(part)
      }
      if (await p.locator('.drawer').count()) {
        await p.keyboard.press('Escape')
        assert.equal(
          await p.evaluate(() => document.activeElement.dataset.cmd),
          parts.filter((_, i) => w > 1000 || i % step === 0).at(-1),
        )
      }
      await fit(p)
      if (['prisme', 'tarot', 'belote', 'poker'].includes(key))
        await p.screenshot({ path: `.test-output/pack-${w}-${key}-${tab}.png` })
    }
    assert.equal(await p.locator('[data-cmd=exit]').count(), 1)
    await cmd(p, 'exit')
  }
  await p.close()
}

try {
  const jobs = [
    values(),
    order(),
    families(),
    actions(),
    batchQuantities(),
    setup(),
    contracts(),
    outlines(),
    everything(1440, 900, 0, 8),
    everything(1440, 900, 8, 16),
    everything(768, 1024, 0, 16),
    everything(390, 844, 0, 16),
    everything(320, 568, 0, 16),
    everything(844, 390, 0, 16),
  ]
  const failed = (await Promise.allSettled(jobs)).filter((r) => r.reason).map((r) => r.reason)
  if (failed.length) throw Error(failed.map((e) => e.stack).join('\n\n'))
  console.log('OK : cases, familles, cartes action, partie, contrats et tailles.')
} finally {
  await stop()
}
