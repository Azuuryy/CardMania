import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { start, action, submit, fit } from './start.js'
import { pack, unpack } from '../public/gamefile.js'
import { presets } from '../public/games.js'

const { page, stop, url } = await start()
try {
  const text = pack({ key: 'prisme', cfg: { ...presets.prisme, title: 'Tilt <b>maison</b>' } })
  const stored = (p) => p.evaluate(() => JSON.parse(localStorage.games || '[]').map((g) => g.cfg.title))
  const p = await page(1200, 860)
  await action(p, 'saved')
  await action(p, 'import')
  for (const [bad, message] of [
    ['', /Choisis un fichier/],
    ['coucou', /pas un jeu/],
    [text.replace('"version":1', '"version":9'), /plus récente/],
  ]) {
    await p.fill('dialog textarea', bad)
    await submit(p)
    await p.locator('dialog [role=alert]').getByText(message).waitFor()
  }
  assert.deepEqual(await stored(p), [])
  await p.locator('dialog input[type=file]').setInputFiles({
    name: 'gros.json',
    mimeType: 'application/json',
    buffer: Buffer.alloc(70000, 'a'),
  })
  await p
    .locator('dialog [role=alert]')
    .getByText(/trop gros/)
    .waitFor()
  await p.fill('dialog textarea', text)
  await submit(p)
  await p.locator('.entry').waitFor()
  assert.deepEqual(await stored(p), ['Tilt <b>maison</b>'])
  assert.equal(await p.locator('.entry strong').innerText(), 'Tilt <b>maison</b>')

  const [file] = await Promise.all([p.waitForEvent('download'), action(p, 'export-0')])
  assert.equal(file.suggestedFilename(), 'tilt-b-maison-b.cardmania.json')
  const path = '.test-output/export.cardmania.json'
  await file.saveAs(path)
  assert.equal(unpack(await readFile(path, 'utf8')).cfg.title, 'Tilt <b>maison</b>')
  await action(p, 'import')
  await p.locator('dialog input[type=file]').setInputFiles(path)
  await p.locator('.entry').nth(1).waitFor()
  assert.deepEqual(await stored(p), ['Tilt <b>maison</b>', 'Tilt <b>maison</b> 2'])

  const boxes = await p
    .locator('.entry > .row button')
    .evaluateAll((all) => all.map((el) => el.getBoundingClientRect().toJSON()))
  for (const [i, a] of boxes.entries()) {
    assert.ok(a.height >= 44)
    for (const b of boxes.slice(i + 1))
      assert.ok(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top)
  }
  await action(p, 'delete-0')
  await p.locator('.entry').nth(1).waitFor({ state: 'detached' })
  assert.deepEqual(await stored(p), ['Tilt <b>maison</b> 2'])
  await action(p, 'undo')
  await p.locator('.entry').nth(1).waitFor()
  assert.deepEqual(await stored(p), ['Tilt <b>maison</b>', 'Tilt <b>maison</b> 2'])

  // A full or refused storage must never pretend that the game was saved.
  await p.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('plein', 'QuotaExceededError')
    }
  })
  await action(p, 'import')
  await p.fill('dialog textarea', text)
  await submit(p)
  await p.getByText('Enregistrement impossible', { exact: false }).first().waitFor()
  assert.equal(await p.locator('.entry').count(), 2)
  await p.close()

  // Two tabs share the same games without erasing each other's.
  const one = await page(1000, 800)
  const two = await one.context().newPage()
  two.setDefaultTimeout(4500)
  await two.goto(url)
  const add = async (tab, title) => {
    await action(tab, 'saved')
    await action(tab, 'import')
    await tab.fill('dialog textarea', pack({ key: 'rami', cfg: { ...presets.rami, title } }))
    await submit(tab)
    await tab.locator('.entry', { hasText: title }).waitFor()
  }
  await add(one, 'Un')
  await action(two, 'saved')
  await two.locator('.entry', { hasText: 'Un' }).waitFor()
  await action(two, 'edit-0')
  await two.locator('[data-cmd="tab:setup"]').click()
  await two.locator('[data-cmd="set:hand"]').click()
  await two.fill('[name=hand]', '6')
  await add(one, 'Deux')
  await action(one, 'delete-0')
  await one.locator('.entry').nth(1).waitFor({ state: 'detached' })
  await two.locator('[data-cmd=save]').click()
  await two.locator('#toast').getByText('Enregistré').waitFor()
  assert.deepEqual(await stored(two), ['Deux', 'Un'])
  await one.locator('.entry', { hasText: 'Un' }).waitFor()
  await one.close()

  const host = await page(1000, 800)
  await host.locator('.tile.prisme').click()
  await submit(host)
  await host.waitForURL(/salon=/)
  const guest = await page(390, 844)
  await guest.goto(host.url())
  await submit(guest)
  await action(guest, 'rules')
  await action(guest, 'keep')
  await guest.locator('#toast').getByText('ajouté à Mes jeux', { exact: false }).waitFor()
  assert.deepEqual(await stored(guest), ['Tilt !'])
  assert.match(
    (await Promise.all([guest.waitForEvent('download'), action(guest, 'share')]))[0].suggestedFilename(),
    /^tilt/,
  )
  await guest.goto(url)
  await fit(guest)
  console.log('OK : importer, exporter, supprimer, annuler, stockage refusé et copie par un invité.')
} finally {
  await stop()
}
