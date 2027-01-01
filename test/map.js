import assert from 'node:assert/strict'
import { start, action, fit } from './start.js'

const { page, stop } = await start()
const cmd = (p, value) =>
  p
    .locator('[data-cmd="' + value + '"]')
    .first()
    .click()
const stored = (p) => p.evaluate(() => JSON.parse(localStorage.games || '[]').map((g) => g.cfg))
const open = async (p, i) => {
  await action(p, 'new')
  await action(p, 'pick-' + i)
  await p.locator('.studio .map').waitFor()
}
const rule = (p, i) => p.locator('.map [data-rule="' + i + '"]')
const toast = (p, text) => p.locator('#toast').getByText(text, { exact: false }).waitFor()
const add = async (p, id, search) => {
  await cmd(p, 'flow:add')
  await p.fill('.find-op', search)
  await cmd(p, 'flow:use:' + id)
}

// Opening everything in a model then saving it must not change a single rule.
async function untouched(from, to) {
  const p = await page(1440, 900)
  for (let i = from; i < to; i++) {
    await open(p, i)
    const parts = await p
      .locator('.map [data-cmd]')
      .evaluateAll((all) =>
        all
          .map((el) => el.dataset.cmd)
          .filter((c) => /^(pick|move|phase|opening|table|turns|hands|announcement)/.test(c)),
      )
    for (const part of parts) {
      await cmd(p, part)
      await p.locator('.drawer h2').waitFor()
      assert.ok(!/undefined|NaN|\[object/.test(await p.locator('.editor').innerText()), part)
      assert.equal(await p.locator('.drawer option:checked:disabled').count(), 0, i + ' ' + part)
    }
    for (const tab of ['deck', 'setup', 'contracts']) await cmd(p, 'tab:' + tab)
    await cmd(p, 'save')
    await toast(p, 'Enregistré')
    await cmd(p, 'exit')
    await p.locator('.catalog').waitFor()
  }
  const cfgs = await stored(p)
  assert.equal(cfgs.length, to - from)
  const models = await p.evaluate(async () => {
    const { presets, blank } = await import('/games.js')
    const list = Object.values(presets)
    list.splice(4, 0, blank)
    return JSON.parse(JSON.stringify(list))
  })
  cfgs.forEach((cfg, j) => {
    const model = models[from + j]
    for (const k of [
      'rules',
      'phases',
      'opening',
      'min',
      'max',
      'teamFormats',
      'turns',
      'actionCards',
      'auction',
    ])
      assert.deepEqual(
        cfg[k] ?? null,
        model[k] ?? (['actionCards', 'phases', 'opening'].includes(k) ? [] : null),
        model.title + ' · ' + k,
      )
  })
  await p.close()
}

async function edit() {
  const p = await page(1280, 860)
  await open(p, 2)
  // What is typed counts even when the very next click is elsewhere.
  const name = p.locator('.game-name [name=title]')
  const title = p.locator('#modal-title')
  await title.click()
  assert.equal(await p.locator('.drawer').count(), 0)
  assert.ok(await name.evaluate((el) => el.selectionStart === 0 && el.selectionEnd === el.value.length))
  await p.keyboard.type('Tornade')
  await name.press('Enter')
  assert.equal(await title.innerText(), 'Tornade')
  assert.equal(await p.evaluate(() => document.activeElement.dataset.cmd), 'rename')
  await cmd(p, 'table')
  assert.equal(await p.locator('.drawer [name=title]').count(), 0)
  await cmd(p, 'rename')
  await name.fill('Annulé')
  await name.press('Escape')
  assert.equal(await title.innerText(), 'Tornade')
  await p.locator('.drawer [name=max]').waitFor()
  await cmd(p, 'save')
  await toast(p, 'Enregistré')
  assert.equal((await stored(p))[0].title, 'Tornade')
  assert.ok(await p.locator('[data-cmd=save]').isDisabled())
  await p.locator('.game-name').getByText('Dans Mes jeux').waitFor()
  await cmd(p, 'rename')
  await name.fill('  ')
  await name.press('Enter')
  assert.equal(await title.innerText(), 'Tornade')
  await cmd(p, 'rename')
  await name.fill('Pluie <b>fine</b>')
  await cmd(p, 'save')
  assert.equal(await title.innerText(), 'Pluie <b>fine</b>')
  assert.equal((await stored(p))[0].title, 'Pluie <b>fine</b>')
  await cmd(p, 'rename')
  await name.fill('Tornade')
  await cmd(p, 'save')

  // Lowering then raising the maximum brings the chosen formats back.
  await p.fill('[name=max]', '5')
  assert.ok(await p.locator('[name="format-3v3"]').isDisabled())
  await p.fill('[name=max]', '8')
  assert.ok(await p.locator('[name="format-3v3"]').isChecked())
  for (const m of ['solo', '2v2', '2v2v2', '4v4', '2v2v2v2'])
    await p.locator('[name="format-' + m + '"]').uncheck()
  assert.equal(await p.locator('.around .chip').innerText(), '3 v 3')
  await p.locator('[name="format-3v3"]').uncheck()
  await p.locator('.diagnostic').getByText('Autorise au moins un format').waitFor()
  assert.ok(await p.locator('[data-cmd=play]').isDisabled())
  await p.locator('[name="format-solo"]').check()
  assert.equal(await p.locator('.diagnostic').innerText(), '')

  // The tools stay in sight at the top, whatever the scroll position.
  await cmd(p, 'pick:3')
  assert.equal(await p.locator('.drawer .keys').count(), 0)
  await p.setViewportSize({ width: 390, height: 600 })
  await p.locator('.drawer').evaluate((el) => (el.scrollTop = el.scrollHeight))
  for (const c of ['up', 'down', 'power', 'clone', 'delete'])
    assert.ok(
      await p.locator('.drawer [data-cmd="' + c + '"]').evaluate((el) => {
        const b = el.getBoundingClientRect()
        return el.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2))
      }),
      c + ' hors de vue',
    )
  await p.setViewportSize({ width: 1280, height: 860 })
  // A rule can be paused without losing it. The keyboard stays on the tools when the order ends.
  await cmd(p, 'power')
  await rule(p, 3).getByText('Désactivée').waitFor()
  assert.equal(await p.locator('[data-cmd=power]').getAttribute('aria-checked'), 'false')
  await cmd(p, 'power')
  assert.equal(await rule(p, 3).getByText('Désactivée').count(), 0)
  const place = () => p.locator('.drawer .place').innerText()
  const [at, total] = (await place()).split('/').map(Number)
  await p.locator('[data-cmd=down]').focus()
  for (let i = at; i < total; i++) await p.keyboard.press('Enter')
  assert.equal(await place(), total + '/' + total)
  assert.equal(await p.evaluate(() => document.activeElement.dataset.cmd), 'up')
  for (let i = at; i < total; i++) await p.keyboard.press('Enter')
  assert.equal(await place(), at + '/' + total)

  // Copy, delete, undo.
  await cmd(p, 'pick:5')
  await cmd(p, 'clone')
  assert.match(await rule(p, 6).getAttribute('title'), /\(copie\)$/)
  assert.equal(await p.locator('.map [data-rule]').count(), 9)
  await cmd(p, 'delete')
  assert.equal(await p.locator('.map [data-rule]').count(), 8)
  await action(p, 'undo')
  assert.match(await rule(p, 6).getAttribute('title'), /\(copie\)$/)

  // An incomplete rule is reported at once and blocks saving.
  await cmd(p, 'pick:6')
  await cmd(p, 'remove:then:0')
  await p.locator('.diagnostic').getByText('ajoute une action').waitFor()
  assert.ok(await p.locator('[data-cmd=save]').isDisabled())
  await cmd(p, 'delete')

  // A rule for another moment opens its own zone.
  await cmd(p, 'moments')
  await cmd(p, 'add:draw')
  await p.locator('[data-zone=draw] .rule').waitFor()
  await p.selectOption('[name="rules.8.then.0.op"]', 'win')
  await p
    .locator('[data-zone=end] [data-rule="8"]')
    .getByText('Après une pioche', { exact: false })
    .waitFor()
  assert.equal(await p.locator('[data-zone=draw]').count(), 0)

  // Escape closes one thing at a time and gives the focus back.
  await cmd(p, 'menu')
  await p.keyboard.press('Escape')
  assert.equal(await p.locator('.more-menu').count(), 0)
  assert.equal(await p.evaluate(() => document.activeElement.dataset.cmd), 'menu')
  await p.keyboard.press('Escape')
  assert.equal(await p.locator('.drawer').count(), 0)
  assert.equal(await p.evaluate(() => document.activeElement.dataset.cmd), 'pick:8')
  await p.keyboard.press('Escape')
  await toast(p, 'fermé sans enregistrer')
  await action(p, 'undo')
  await rule(p, 8).waitFor()
  await p.locator('.game-name').getByText('Modifié').waitFor()

  // Back to the model, then change one's mind.
  await cmd(p, 'menu')
  await cmd(p, 'model')
  assert.equal(await p.locator('.map [data-rule]').count(), 8)
  assert.equal(await p.locator('#modal-title').innerText(), 'Tornade')
  await action(p, 'undo')
  await rule(p, 8).waitFor()

  // Importing keeps the draft, whether a file is chosen or not.
  const text = await p.evaluate(async () => {
    const { pack } = await import('/gamefile.js')
    const { presets } = await import('/games.js')
    return pack({ key: 'rami', cfg: { ...presets.rami, title: 'Rami <b>reçu</b>' } })
  })
  await cmd(p, 'menu')
  await cmd(p, 'import')
  await action(p, 'close')
  await rule(p, 8).waitFor()
  await cmd(p, 'menu')
  await cmd(p, 'import')
  await p.fill('dialog textarea', text)
  await p.locator('dialog button[type=submit]').click()
  await toast(p, 'Rami <b>reçu</b>')
  await rule(p, 8).waitFor()
  assert.deepEqual(
    (await stored(p)).map((c) => c.title),
    ['Tornade', 'Rami <b>reçu</b>'],
  )

  // Export goes through the same file as Mes jeux.
  await cmd(p, 'menu')
  const [file] = await Promise.all([p.waitForEvent('download'), cmd(p, 'export')])
  assert.match(file.suggestedFilename(), /tornade/i)
  await cmd(p, 'save')
  assert.equal((await stored(p))[0].rules.length, 9)
  await cmd(p, 'menu')
  await cmd(p, 'forget')
  assert.equal((await stored(p)).length, 1)
  await p.locator('.game-name').getByText('pas encore enregistrée').waitFor()
  await action(p, 'undo')
  assert.equal((await stored(p))[0].title, 'Tornade')
  await p.locator('.game-name').getByText('Dans Mes jeux').waitFor()
  await p.close()
}

// Whatever way the workshop is left, the last draft is the one found again.
async function trials() {
  const p = await page(1280, 860)
  const hand = async (n) => {
    await cmd(p, 'tab:setup')
    await cmd(p, 'set:hand')
    await p.fill('[name=hand]', String(n))
  }
  await open(p, 2)
  await hand(8)
  await cmd(p, 'test')
  await p.locator('.studio').waitFor({ state: 'hidden' })
  await action(p, 'work')
  await hand(11)
  await cmd(p, 'save')
  await toast(p, 'Enregistré')
  await cmd(p, 'exit')
  await action(p, 'work')
  await cmd(p, 'tab:setup')
  await cmd(p, 'set:hand')
  assert.equal(await p.inputValue('[name=hand]'), '11')
  await hand(10)
  await cmd(p, 'save')
  await toast(p, 'Enregistré')
  assert.deepEqual(
    (await stored(p)).map((c) => c.hand),
    [10],
  )

  // Playing with unsaved changes never claims that they are saved.
  await hand(9)
  await cmd(p, 'play')
  await action(p, 'custom')
  await p.locator('.game-name').getByText('Modifié').waitFor()
  await cmd(p, 'save')
  await toast(p, 'Enregistré')
  assert.deepEqual(
    (await stored(p)).map((c) => c.hand),
    [9],
  )
  await p.close()
}
async function model() {
  const p = await page(1280, 860)
  // Hands can be shared as soon as a team format is possible, even if solo comes first.
  await open(p, 2)
  await cmd(p, 'table')
  assert.equal(
    await p.locator('.drawer :is([name=turns],[name=shareHands],[name=pass],[name=interrupt])').count(),
    0,
  )
  const goal = p.locator('.map [data-cmd=finish]')
  assert.match(await goal.innerText(), /Sans limite/)
  await cmd(p, 'finish')
  await p.fill('[name=winAt]', '5')
  await p.locator('.map [data-cmd=finish]').getByText('Premier à 5 victoires').waitFor()
  await p.screenshot({ path: '.test-output/fin-de-partie.png' })
  await cmd(p, 'hands')
  await p.check('[name=shareHands]')
  assert.equal(await p.locator('.diagnostic').innerText(), '')
  await cmd(p, 'save')
  await toast(p, 'Enregistré')
  assert.equal((await stored(p))[0].shareHands, true)
  assert.equal((await stored(p))[0].winAt, 5)
  await cmd(p, 'table')
  for (const m of ['solo', '2v2', '3v3', '2v2v2', '2v2v2v2'])
    await p.uncheck('[name="format-' + m + '"]')
  await cmd(p, 'menu')
  await cmd(p, 'model')
  assert.equal(await p.locator('.diagnostic').innerText(), '')
  await cmd(p, 'hands')
  assert.equal(await p.isChecked('[name=shareHands]'), false)
  await cmd(p, 'table')
  // Formats hidden by the player limit are not refused for all that.
  await p.fill('[name=max]', '5')
  await p.uncheck('[name="format-2v2"]')
  await p.fill('[name=max]', '8')
  assert.ok(await p.isChecked('[name="format-3v3"]'))
  await cmd(p, 'save')

  // The back gesture of a phone closes one thing at a time and keeps the draft.
  await p.evaluate(() => document.querySelector('dialog').requestClose())
  assert.equal(await p.locator('.drawer').count(), 0)
  await cmd(p, 'tab:setup')
  await cmd(p, 'set:hand')
  await p.fill('[name=hand]', '9')
  await p.evaluate(() => document.querySelector('dialog').requestClose())
  await p.evaluate(() => document.querySelector('dialog').requestClose())
  await action(p, 'undo')
  await cmd(p, 'tab:setup')
  await cmd(p, 'set:hand')
  assert.equal(await p.inputValue('[name=hand]'), '9')
  await cmd(p, 'exit')

  // A price is never wrong in the draft, whatever is being typed. The model brings back every change.
  await open(
    p,
    await p.evaluate(async () => {
      const { presets } = await import('/games.js')
      const i = Object.keys(presets).indexOf('tarot')
      return i < 4 ? i : i + 1
    }),
  )
  await cmd(p, 'tab:contracts')
  const price = 'price:R'
  await cmd(p, price)
  const usual = await p.inputValue('[name="price.points"]')
  await p.fill('[name="price.points"]', '1.25')
  await cmd(p, 'exit')
  await action(p, 'undo')
  assert.equal(await p.locator('.studio .diagnostic').innerText(), '')
  await cmd(p, 'tab:contracts')
  await cmd(p, price)
  assert.equal(await p.inputValue('[name="price.points"]'), '1.5')
  await p.fill('[name="price.points"]', '')
  assert.equal(await p.locator('.studio .diagnostic').innerText(), '')
  await cmd(p, 'menu')
  await cmd(p, 'model')
  await cmd(p, price)
  assert.equal(await p.inputValue('[name="price.points"]'), usual)
  await action(p, 'undo')
  await cmd(p, price)
  assert.equal(await p.inputValue('[name="price.points"]'), '1.5')
  await cmd(p, 'menu')
  await cmd(p, 'model')

  await cmd(p, 'tab:deck')
  await cmd(p, 'card-add')
  assert.equal(await p.locator('.pack-total').innerText(), '82 cartes')
  await cmd(p, 'menu')
  await cmd(p, 'model')
  assert.equal(await p.locator('.pack-total').innerText(), '78 cartes')
  await p.close()
}

async function phases() {
  const p = await page(1280, 860)
  await open(p, 4)
  await cmd(p, 'starter')
  await p.selectOption('.flow-source', 'rami')
  await cmd(p, 'flow:import')
  assert.equal(await p.locator('.phase').count(), 2)
  assert.equal(await p.locator('.links .over').count(), 3)
  await cmd(p, 'flow:phase')
  await p.fill('[name="phases.2.name"]', 'Bilan')
  await p.uncheck('[name="phases.2.normal"]')
  await p.locator('.diagnostic').getByText('au moins un bouton').waitFor()
  await p.locator('.drawer [data-cmd="flow:more:2"]').click()
  await p.fill('[name="phases.2.moves.0.name"]', 'Compter')
  await add(p, 'best', 'meilleur')
  await p.locator('.phase', { hasText: 'Bilan' }).getByText('le meilleur score gagne').waitFor()
  await cmd(p, 'phase:2')
  await cmd(p, 'flow:earlier')
  assert.match(await p.locator('.phase').nth(1).innerText(), /Bilan/)
  await cmd(p, 'flow:duplicate')
  assert.equal(await p.locator('.phase').count(), 4)
  await cmd(p, 'flow:drop')
  await action(p, 'undo')
  assert.equal(await p.locator('.phase').count(), 4)
  await cmd(p, 'move:1:0')
  await cmd(p, 'flow:delete')
  assert.equal(await p.locator('.phase').nth(1).locator('.move').count(), 0)
  await action(p, 'undo')
  assert.equal(await p.locator('.phase').nth(1).locator('.move').count(), 1)
  // Rules still exist next to the phases.
  await cmd(p, 'moments')
  await cmd(p, 'add:play')
  await p.selectOption('[name="rules.0.phase"]', { label: 'Pioche' })
  await rule(p, 0).getByText('Pendant Pioche').waitFor()
  await p.close()
}

async function sizes() {
  await Promise.all(
    [
      [1440, 900],
      [768, 1024],
      [390, 844],
      [320, 568],
      [844, 390],
    ].map(async ([w, h]) => {
      const p = await page(w, h)
      const check = async (name) => {
        await p.waitForTimeout(60)
        const small = await p
          .locator('.studio :is(button, select, input:not([type=checkbox]))')
          .evaluateAll((all) =>
            all
              .filter(
                (el) =>
                  el.checkVisibility() &&
                  !el.closest('#toast') &&
                  !el.matches('.scrim, .game-name button'),
              )
              .map((el) => [el, el.getBoundingClientRect()])
              .filter(([, b]) => b.width < 43.5 || b.height < 43.5)
              .map(
                ([el, b]) =>
                  (el.dataset.cmd || el.name || el.className) +
                  ' ' +
                  Math.round(b.width) +
                  '×' +
                  Math.round(b.height),
              ),
          )
        assert.deepEqual([...new Set(small)], [], w + ' ' + name)
        const wide = await p
          .locator('.studio :is(.drawer, .map > .zone, .studio-bar)')
          .evaluateAll((all) =>
            all.filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.className),
          )
        assert.deepEqual(wide, [], w + ' déborde ' + name)
        const rows = await p
          .locator('.drawer .tools > *')
          .evaluateAll((all) => new Set(all.map((el) => el.offsetTop)).size)
        assert.ok(rows < 2, w + ' outils sur ' + rows + ' lignes ' + name)
        await fit(p)
        await p.screenshot({ path: `.test-output/map-${w}-${name}.png` })
      }
      await open(p, 2)
      await check('tilt')
      await cmd(p, 'rename')
      await p.locator('.game-name input').fill('W'.repeat(45))
      await check('titre')
      await p.keyboard.press('Tab')
      assert.equal(await p.locator('#modal-title').innerText(), 'W'.repeat(40))
      await cmd(p, 'pick:5')
      await check('regle')
      await p.keyboard.press('Escape')
      await cmd(p, 'table')
      await check('table')
      await p.keyboard.press('Escape')
      await p.locator('.table-options [data-cmd=turns]').press('Enter')
      await p.locator('[name=turns]').press('Space')
      assert.equal(await p.locator('[name=pass]').count(), 0)
      await p.locator('[name=turns]').press('Space')
      await p.selectOption('[name=pass]', 'forfeit')
      await p.selectOption('[name=interrupt]', 'origin')
      await p.selectOption('[name=cutMatch]', 'rank')
      await p.locator('[name=selfCut]').press('Space')
      await check('tours')
      await p.keyboard.press('Escape')
      assert.equal(await p.evaluate(() => document.activeElement.dataset.cmd), 'turns')
      await cmd(p, 'hands')
      await p.locator('[name=shareHands]').press('Space')
      await check('mains')
      await p.keyboard.press('Escape')
      await cmd(p, 'turns')
      assert.equal(await p.inputValue('[name=cutMatch]'), 'rank')
      assert.equal(await p.isChecked('[name=selfCut]'), true)
      await p.keyboard.press('Escape')
      for (const tab of ['deck', 'setup', 'contracts']) {
        await cmd(p, 'tab:' + tab)
        await check(tab)
      }
      await cmd(p, 'exit')
      await open(p, 11)
      await cmd(p, 'move:0:1')
      await cmd(p, 'flow:add')
      await check('etapes')
      await p.close()
    }),
  )
}

try {
  const jobs = [
    untouched(0, 6),
    untouched(6, 12),
    untouched(12, 17),
    edit(),
    trials(),
    model(),
    phases(),
    sizes(),
  ]
  const failed = (await Promise.allSettled(jobs)).filter((r) => r.reason).map((r) => r.reason)
  if (failed.length) throw Error(failed.map((e) => e.stack).join('\n\n'))
  console.log('OK : carte des règles, modèles intacts, saisie, phases, import, annulations et tailles.')
} finally {
  await stop()
}
