import test from 'node:test'
import assert from 'node:assert/strict'
import { presets } from '../public/games.js'
import { validate } from '../public/rules.js'
import { settings, deal, botMove } from '../game.js'
import { pack, unpack, freeTitle, fileName } from '../public/gamefile.js'

test('Chaque jeu exporté puis importé revient à l’identique', () => {
  for (const [key, cfg] of Object.entries(presets)) {
    const game = unpack(pack({ key, cfg, secret: 'x' }))
    assert.deepEqual(Object.keys(game), ['key', 'cfg'])
    assert.equal(game.key, key)
    // JSON leaves out the undefined values of the built-in models.
    const plain = JSON.parse(JSON.stringify(cfg))
    for (const k in plain) assert.deepEqual(game.cfg[k], plain[k], key + ' ' + k)
    validate(game.cfg)
  }
  assert.ok(!pack({ key: 'rami', cfg: presets.rami, secret: 'x' }).includes('secret'))
})
test('Un fichier abîmé, étranger, futur ou trop gros est refusé avec un message', () => {
  const good = JSON.parse(pack({ key: 'prisme', cfg: presets.prisme }))
  const edit = (fn) => {
    const v = structuredClone(good)
    fn(v)
    return JSON.stringify(v)
  }
  for (const [text, message] of [
    ['coucou', /pas un jeu CardMania/],
    ['{}', /pas un jeu CardMania/],
    ['null', /pas un jeu CardMania/],
    [edit((v) => (v.version = 9)), /version plus récente/],
    [edit((v) => (v.key = 'pirate')), /abîmé/],
    [JSON.stringify(good).replace('"key":"prisme"', '"key":"__proto__"'), /abîmé/],
    [edit((v) => (v.cfg = null)), /abîmé/],
    [edit((v) => delete v.cfg.rules), /abîmé/],
    [edit((v) => (v.cfg.rules = [null])), /abîmé/],
    [edit((v) => (v.cfg.rules.at(-1).then[0].op = 'pirate')), /abîmé/],
    [edit((v) => (v.cfg.version = 1)), /abîmé/],
    ['x'.repeat(60001), /trop gros/],
  ])
    assert.throws(() => unpack(text), message, text.slice(0, 60))
})
test('Un titre déjà pris reçoit un numéro sans dépasser 40 caractères', () => {
  assert.equal(freeTitle('Tilt', []), 'Tilt')
  assert.equal(freeTitle('Tilt', ['Tilt', 'Tilt 2']), 'Tilt 3')
  const long = 'a'.repeat(40),
    next = freeTitle(long, [long])
  assert.ok(next.length <= 40 && next !== long)
})
test('Le nom du fichier reste simple', () => {
  assert.equal(fileName('Été <b>'), 'ete-b.cardmania.json')
  assert.equal(fileName('★'), 'jeu.cardmania.json')
})
test('Un jeu importé se joue jusqu’au bout, modèle ou variante, seul ou en équipes', () => {
  const variant = structuredClone(presets.prisme)
  variant.title = 'Tilt cruel'
  variant.rules[5].then = [{ op: 'nextDraw', value: 4 }, { op: 'skip' }]
  const list = [
    ['prisme', presets.prisme, 4],
    ['prisme', variant, 5],
    ['prisme', { ...variant, teamFormats: ['2v2'], teamFormat: '2v2' }, 4],
    ['tarot', presets.tarot, 4],
    ['rami', presets.rami, 3],
    ['poker', presets.poker, 4],
  ]
  for (const [key, source, n] of list) {
    const { cfg } = unpack(pack({ key, cfg: source }))
    const r = {
      cfg: settings(key, cfg),
      players: Array.from({ length: n }, (_, i) => ({ name: 'J' + i })),
    }
    if (cfg.teamFormat === '2v2') r.players.forEach((p, i) => (p.team = i % 2))
    deal(r)
    for (let i = 0; i < 3000 && r.phase === 'playing'; i++) botMove(r)
    assert.equal(r.phase, 'finished', cfg.title)
    assert.doesNotMatch(r.result, /Aucun coup trouvé/, cfg.title)
  }
})
