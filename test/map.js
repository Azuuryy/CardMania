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
        all.map((el) => el.dataset.cmd).filter((c) => /^(pick|move|phase|opening|table)/.test(c)),
      )
    for (const part of parts) {
      await cmd(p, part)
      await p.locator('.drawer h2').waitFor()
      const hidden = await p.locator('.drawer summary').count()
      if (hidden && !(await p.locator('.drawer details[open]').count()))
        await p.locator('.drawer summary').click()
      assert.ok(!/undefined|NaN|\[object/.test(await p.locator('.editor').innerText()), part)
      assert.equal(await p.locator('.drawer option:checked:disabled').count(), 0, i + ' ' + part)
    }
    for (const tab of ['deck', 'action', 'setup', 'contracts'])
      await p
        .locator('[data-cmd="tab:' + (tab === 'action' ? 'deck' : tab) + '"]')
        .first()
        .click()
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
  await cmd(p, 'table')
  await p.locator('[name=title]').fill('')
  await p.locator('[name=title]').pressSequentially('Tornade')
  assert.equal(await p.locator('#modal-title').innerText(), 'Tornade')
  await cmd(p, 'save')
  await toast(p, 'Enregistré')
  assert.equal((await stored(p))[0].title, 'Tornade')
  assert.ok(await p.locator('[data-cmd=save]').isDisabled())
  await p.locator('.game-name').getByText('Dans Mes jeux').waitFor()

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
  await p.check('[name=shareHands]')
  assert.equal(await p.locator('.diagnostic').innerText(), '')
  await cmd(p, 'save')
  await toast(p, 'Enregistré')
  assert.equal((await stored(p))[0].shareHands, true)
  for (const m of ['solo', '2v2', '3v3', '2v2v2', '2v2v2v2'])
    await p.uncheck('[name="format-' + m + '"]')
  await cmd(p, 'menu')
  await cmd(p, 'model')
  assert.equal(await p.locator('.diagnostic').innerText(), '')
  await cmd(p, 'table')
  assert.equal(await p.isChecked('[name=shareHands]'), false)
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
  await p.fill('[name=hand]', '9')
  await p.evaluate(() => document.querySelector('dialog').requestClose())
  await action(p, 'undo')
  assert.equal(
    await p
      .inputValue('[name=hand]')
      .catch(() => cmd(p, 'tab:setup').then(() => p.inputValue('[name=hand]'))),
    '9',
  )
  await cmd(p, 'exit')

  // A price being typed is wrong for a moment: the draft still comes back.
  await open(
    p,
    await p.evaluate(async () => {
      const { presets } = await import('/games.js')
      const i = Object.keys(presets).indexOf('tarot')
      return i < 4 ? i : i + 1
    }),
  )
  await cmd(p, 'tab:contracts')
  await p.fill('[name="prices.0.points"]', '1.25')
  await cmd(p, 'exit')
  await action(p, 'undo')
  await p.locator('.studio .diagnostic').getByText('Barème invalide', { exact: false }).waitFor()
  await cmd(p, 'tab:contracts')
  assert.equal(await p.inputValue('[name="prices.0.points"]'), '1.25')
  await p.fill('[name="prices.0.points"]', '')
  await cmd(p, 'menu')
  await cmd(p, 'model')
  assert.equal(await p.locator('.diagnostic').innerText(), '')
  await action(p, 'undo')
  await p.locator('.diagnostic').getByText('Barème invalide', { exact: false }).waitFor()
  await cmd(p, 'menu')
  await cmd(p, 'model')

  await cmd(p, 'tab:deck')
  await cmd(p, 'tab:action')
  await p.fill('[name="draft.name"]', 'Feu')
  await cmd(p, 'make')
  await cmd(p, 'menu')
  await cmd(p, 'model')
  await cmd(p, 'tab:deck')
  await p.locator('.deck-sample').getByText('78 cartes', { exact: false }).waitFor()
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
  await p.locator('.drawer summary').click()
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
          .locator('.studio :is(.drawer, .workspace, .studio-bar)')
          .evaluateAll((all) =>
            all.filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.className),
          )
        assert.deepEqual(wide, [], w + ' déborde ' + name)
        await fit(p)
        await p.screenshot({ path: `.test-output/map-${w}-${name}.png` })
      }
      await open(p, 2)
      await check('tilt')
      await cmd(p, 'pick:5')
      await p.locator('.drawer summary').click()
      await check('regle')
      await p.keyboard.press('Escape')
      await cmd(p, 'table')
      await check('table')
      await p.keyboard.press('Escape')
      for (const tab of ['deck', 'action', 'setup', 'contracts']) {
        await cmd(p, 'tab:' + tab)
        await check(tab)
        if (tab === 'action') await cmd(p, 'tab:deck')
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
