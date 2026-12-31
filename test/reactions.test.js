import test from 'node:test'
import assert from 'node:assert/strict'
import { act, botMove, deal, nextReaction, inspectionView } from '../public/engine.js'
import { validate, canDraw, legalPlay, mayReport } from '../public/rules.js'
import { presets } from '../public/games.js'
import { pack, unpack } from '../public/gamefile.js'
import { read, buttons, playableCards, calls } from '../public/scene/center.js'

const announcement = {
  label: 'Une carte !',
  count: 1,
  audience: 'opponents',
  seconds: 0,
  penalty: 2,
  falsePenalty: 0,
}
const stack = (value, replies = []) => ({
  op: 'stackDraw',
  value,
  same: true,
  replies,
  optional: true,
  keep: false,
})
function config() {
  const cfg = structuredClone(presets.prisme)
  const rule = cfg.rules.find((r) => r.when[0]?.value === 'draw')
  rule.then = [stack(2, ['four'])]
  cfg.actionCards.push({ id: 'four', name: 'Force 4', neutral: true, copies: 2, icon: '' })
  cfg.rules.push({ ...rule, name: 'Quatre', when: [{ test: 'card', value: 'four' }], then: [stack(4)] })
  cfg.announcement = { ...announcement }
  return cfg
}
let seq = 1000
function card(value, symbol = 'Rouge') {
  const actionId = ['draw', 'four'].includes(value) ? value : undefined
  return { id: seq++, value, symbol, type: actionId ? 'action' : 'normal', actionId, rank: 0, suit: 0 }
}
function room(patch = {}, cfg = config()) {
  const r = {
    cfg: validate({ ...cfg, ...patch }),
    players: ['A', 'B', 'C', 'D'].map((name) => ({ name })),
  }
  deal(r)
  r.pile = [card('3')]
  for (const p of r.players) p.hand = [card('draw'), card('7')]
  return r
}
const go = (r, i, action, more = {}) => act(r, r.players[i], { action, ...more })
const play = (r, i, at = 0, more = {}) =>
  go(r, i, 'play', { ids: [r.players[i].hand[at].id], reaction: r.debt?.id, ...more })
const view = (r, i) => ({ ...r, stock: r.stock.length, hand: r.players[i].hand, me: i })
const pick = (after, limit = 1, when = 'always') => ({ drawPolicy: { when, after, limit } })

const challengeRule = () => ({
  condition: 'suit',
  success: { effect: 'return', extra: 0, keep: true },
  failure: { effect: 'accept', extra: 2, keep: false },
})
function challengeRoom(condition = 'suit', setup = () => {}) {
  const cfg = config()
  const rule = cfg.rules.at(-1),
    step = rule.then[0]
  step.dispute = { ...challengeRule(), condition }
  rule.then.push({ op: 'choose' })
  setup(step, cfg)
  return room({}, cfg)
}
test('Contestation · plusieurs critères, cartes différentes, choix de la branche et sous-actions ordonnées', () => {
  for (const [any, more, ok] of [
    [false, ['rank', 'ordinary'], true],
    [false, ['wild'], false],
    [true, ['wild'], true],
  ]) {
    const r = challengeRoom('suit', (s) => {
      Object.assign(s.dispute, { more, any })
      s.dispute.success.then = [
        { op: 'peek', who: 'challenger', value: 5 },
        { op: 'tokens', who: 'actor', value: 3 },
        { op: 'reverse' },
      ]
      s.dispute.failure.then = [
        { op: 'points', who: 'challenger', value: 7 },
        { op: 'peek', who: 'actor', value: 2 },
      ]
    })
    r.players[0].hand = [wild(), card('8'), card('3', 'Bleu')]
    play(r, 0)
    go(r, 0, 'color', { value: 'Vert' })
    go(r, 1, 'dispute', { reaction: r.debt.id })
    assert.equal(r.direction, ok ? -1 : 1)
    assert.equal(r.players[1].points, ok ? 0 : 7)
    assert.equal(r.players[0].tokens, r.cfg.tokens + (ok ? 3 : 0))
    const viewer = ok ? 1 : 0
    assert.equal(inspectionView(r, viewer).cards.length, 2)
    assert.equal(inspectionView(r, viewer).owner, 1 - viewer)
    assert.equal(inspectionView(r, viewer).seconds, ok ? 5 : 2)
    assert.equal(inspectionView(r, 2).cards, undefined)
    assert.equal(inspectionView(r, 1 - viewer).cards, undefined)
    assert.equal(r.players[1 - viewer].hand.length, ok ? 6 : 8)
  }
})
test('Consultation ordinaire · sens du jeu, expiration sans nouvelle action et secret en jeu aveugle', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 10000 })
  const cfg = config()
  cfg.rules.at(-1).then = [
    { op: 'peek', target: 'previous', value: 3 },
    { op: 'peek', target: 'next', value: 2 },
  ]
  cfg.rules.find((v) => v.when[0]?.value === 'draw').then[0].replies = []
  const r = room({ announcement: undefined }, cfg)
  r.players[0].hand = [wild(), card('8')]
  play(r, 0)
  assert.equal(inspectionView(r, 0).owner, 3)
  assert.equal(inspectionView(r, 0).remaining, 3000)
  assert.deepEqual(inspectionView(r, 0).cards, r.players[3].hand)
  const wake = nextReaction(r)
  t.mock.timers.tick(3000)
  assert.equal(inspectionView(r, 0).owner, 1)
  wake.fire()
  assert.equal(nextReaction(r).delay, 2000)
  r.board = { blind: true }
  assert.equal(inspectionView(r, 0), null)
  r.board = null
  t.mock.timers.tick(2000)
  assert.equal(inspectionView(r, 0), null)
  nextReaction(r).fire()
  assert.deepEqual(r.inspections, [])
})
test('Import · refuse les critères inconnus, doublons, effets récursifs, cibles et durées invalides', () => {
  for (const patch of [
    { more: ['fake'] },
    { more: ['suit'] },
    { any: 2 },
    ...[
      { op: 'stackDraw', value: 2 },
      { op: 'peek', value: 0 },
      { op: 'peek', value: 100 },
      { op: 'peek', value: 3, who: 'all' },
      { op: 'points', value: 1, then: [] },
    ].map((s) => ({ failure: { ...challengeRule().failure, then: [s] } })),
  ])
    assert.throws(() => challengeRoom('suit', (s) => Object.assign(s.dispute, patch)), /contestation/)
})
const wild = () => ({ ...card('four', ''), type: 'wild' })
test('Contestation sans cumul · preuve figée avant le choix de couleur, responsabilité et rejeu', () => {
  const r = challengeRoom('suit', (step, cfg) => {
    cfg.rules.find((v) => v.when[0]?.value === 'draw').then[0].replies = []
    Object.assign(step, { noStack: true, same: false })
  })
  r.color = 'Bleu'
  r.players[0].hand = [wild(), card('3', 'Bleu')]
  play(r, 0)
  assert.equal(r.stage, 'color')
  assert.equal(r.debt, null)
  r.players[0].hand[0].symbol = 'Rouge'
  go(r, 0, 'color', { value: 'Rouge' })
  assert.deepEqual(r.debt.replies, [])
  assert.equal(r.debt.reference, 'Bleu')
  const reaction = r.debt.id
  assert.throws(() => go(r, 2, 'dispute', { reaction }))
  assert.throws(() => go(r, 1, 'dispute', { reaction: reaction - 1 }))
  assert.throws(() => play(r, 1))
  assert.equal(r.verdict, null)
  go(r, 1, 'dispute', { reaction })
  assert.equal(r.players[0].hand.length, 5)
  assert.equal(r.players[1].hand.length, 2)
  assert.equal(r.turn, 1)
  assert.equal(r.color, 'Rouge')
  assert.equal(r.disputeProof, null)
  assert.equal(r.debt, null)
  assert.equal(r.verdict, 'Contestation justifiée')
  assert.throws(() => go(r, 1, 'dispute', { reaction }))
  play(r, 1, 1)
  assert.equal(r.verdict, null)
})
test('Contestation refusée · ni le joker ni la nouvelle couleur ne comptent, supplément et tour sauté', () => {
  const r = challengeRoom()
  r.players[0].hand = [wild(), card('9', 'Bleu'), { ...wild(), symbol: 'Rouge' }]
  play(r, 0)
  go(r, 0, 'color', { value: 'Bleu' })
  go(r, 1, 'dispute', { reaction: r.debt.id, success: true })
  assert.equal(r.players[0].hand.length, 2)
  assert.equal(r.players[1].hand.length, 8)
  assert.equal(r.turn, 2)
  assert.equal(r.verdict, 'Contestation refusée')
})
test('Cumul · seul le dernier ajout est contestable, le total précédent reste dû', () => {
  const r = challengeRoom()
  r.players[1].hand[0] = wild()
  play(r, 0)
  const old = r.debt.id
  assert.throws(() => go(r, 1, 'dispute', { reaction: old }))
  play(r, 1)
  go(r, 1, 'color', { value: 'Rouge' })
  assert.throws(() => go(r, 2, 'dispute', { reaction: old }))
  assert.equal(r.debt.total, 6)
  go(r, 2, 'dispute', { reaction: r.debt.id })
  assert.deepEqual(
    r.players.map((p) => p.hand.length),
    [1, 5, 4, 2],
  )
  assert.equal(r.turn, 2)
  assert.equal(r.pickState.paid, true)
})
test('Joker · les cartes reçues après la pose ne font pas partie de la preuve', () => {
  for (const prior of ['Rouge', 'Bleu']) {
    const r = challengeRoom('suit', (s) => {
      s.dispute.success.extra = 2
      s.dispute.failure.keep = true
      s.dispute.failure.then = [{ op: 'peek', who: 'challenger', value: 3 }]
    })
    r.color = prior
    const original = card('8', 'Bleu')
    r.players[0].hand = [wild(), original]
    r.players[1].hand = [card('8', 'Vert'), card('3', 'Vert')]
    r.stock = Array.from({ length: 10 }, () => card('5', 'Rouge'))
    play(r, 0)
    const notice = r.notices[0].id
    go(r, 0, 'color', { value: 'Vert' })
    const reaction = r.debt.id
    go(r, 2, 'report', { reaction: notice })
    assert.equal(r.players[0].hand.length, 3)
    go(r, 1, 'dispute', { reaction })
    assert.equal(r.turn, 1)
    assert.equal(r.color, 'Vert')
    assert.equal(r.disputeProof, null)
    if (prior === 'Rouge') {
      assert.equal(r.verdict, 'Contestation refusée')
      assert.equal(r.players[1].hand.length, 8)
      assert.deepEqual(inspectionView(r, 1).cards, [original])
      assert.equal(inspectionView(r, -1).cards, undefined)
      assert.equal(inspectionView(r, 2).cards, undefined)
      assert.equal(canDraw(r, r.players[1]), false)
      play(r, 1)
    } else {
      assert.equal(r.verdict, 'Contestation justifiée')
      assert.equal(r.players[0].hand.length, 9)
      assert.equal(r.players[1].hand.length, 2)
      assert.equal(inspectionView(r, 1), null)
      assert.ok(canDraw(r, r.players[1]))
    }
  }
})

test('Joker · sur deux ajouts de quatre, la deuxième couleur de référence décide seule', () => {
  for (const valid of [true, false]) {
    const r = challengeRoom('suit', (s) => {
      s.dispute.success.extra = 2
      s.dispute.failure.keep = true
    })
    r.players[0].hand = [wild(), card('0', valid ? 'Bleu' : 'Rouge')]
    r.players[1].hand = [wild(), card('7', valid ? 'Bleu' : 'Rouge')]
    r.players[2].hand = [card('3'), card('7')]
    r.stock = Array.from({ length: 14 }, () => card('5'))
    play(r, 0)
    go(r, 0, 'color', { value: 'Bleu' })
    const first = r.debt.id
    play(r, 1)
    go(r, 1, 'color', { value: 'Vert' })
    assert.equal(r.debt.reference, 'Bleu')
    assert.equal(r.debt.total, 8)
    const controls = buttons(read(view(r, 2), []), [])
    assert.match(controls, /Contester \+4/)
    assert.match(controls, /Piocher 8/)
    assert.throws(() => go(r, 2, 'dispute', { reaction: first }))
    go(r, 2, 'dispute', { reaction: r.debt.id })
    assert.equal(r.players[1].hand.length, valid ? 7 : 1)
    assert.equal(r.players[2].hand.length, valid ? 6 : 12)
    assert.equal(r.turn, 3)
    assert.match(r.log.at(-1), /ne peut rien poser/)
  }
})

test('Contestation configurable · autre carte jouable, annulation et refus paramétré', () => {
  for (const valid of [true, false]) {
    const r = challengeRoom('playable', (s) => {
      s.dispute.success = { effect: 'cancel', keep: false, extra: 0 }
      s.dispute.failure = { effect: 'return', keep: true, extra: 3 }
    })
    r.players[0].hand = [wild(), card(valid ? '3' : '7', 'Bleu')]
    play(r, 0)
    go(r, 0, 'color', { value: 'Bleu' })
    go(r, 1, 'dispute', { reaction: r.debt.id })
    assert.equal(r.players[0].hand.length, valid ? 1 : 8)
    assert.equal(r.players[1].hand.length, 2)
    assert.equal(r.turn, valid ? 2 : 1)
  }
})
test('Contestation · import invalide refusé et abandon de la contestation en payant ou en répondant', () => {
  for (const bad of [
    null,
    {},
    { ...challengeRule(), condition: 'anything' },
    { ...challengeRule(), failure: { effect: 'return', extra: -1, keep: false } },
  ])
    assert.throws(
      () =>
        challengeRoom('rank', (s) => {
          s.dispute = bad
        }),
      /contestation/,
    )
  for (const pay of [true, false]) {
    const r = challengeRoom('rank')
    r.players[0].hand = [wild(), card('3')]
    r.players[1].hand = [wild(), card('6')]
    play(r, 0)
    go(r, 0, 'color', { value: 'Bleu' })
    const reaction = r.debt.id
    if (pay) go(r, 1, 'pay', { reaction })
    else {
      play(r, 1)
      go(r, 1, 'color', { value: 'Rouge' })
      assert.throws(() => go(r, 2, 'dispute', { reaction }))
      go(r, 2, 'dispute', { reaction: r.debt.id })
    }
    assert.equal(r.disputeProof, null)
    assert.equal(r.debt, null)
    assert.equal(r.players[0].hand.length, 1)
    assert.equal(r.players[pay ? 1 : 2].hand.length, pay ? 6 : 12)
  }
})

test('Les options passent par les fichiers existants, sans modifier les modèles', () => {
  const cfg = { ...config(), ...pick('last') }
  const restored = unpack(pack({ key: 'prisme', cfg })).cfg
  assert.deepEqual(restored, JSON.parse(JSON.stringify(cfg)))
  assert.equal(presets.prisme.drawPolicy, undefined)
  const blocked = config()
  blocked.rules.unshift({
    name: 'Blocage',
    on: 'play',
    off: false,
    any: false,
    scope: 'first',
    when: [],
    then: [{ op: 'reverse' }],
  })
  assert.throws(() => validate(blocked), /prioritaire/)
  const bad = config()
  bad.rules.at(-1).off = true
  assert.throws(() => validate(bad), /absente/)
  bad.rules.at(-1).off = false
  bad.rules.at(-1).then.push({ op: 'skip' })
  assert.throws(() => validate(bad), /incompatible/)
  assert.throws(() => room(pick('until', 1)))
  assert.throws(() => room({ announcement: { ...announcement, label: '  ' } }))
  assert.throws(() => room({ announcement: { ...announcement, seconds: 121 } }))
  const extra = config()
  extra.rules.push({
    name: 'Rejouer',
    on: 'draw',
    any: false,
    off: false,
    when: [],
    then: [{ op: 'again' }],
  })
  assert.throws(() => room(pick('any'), extra), /Après une pioche/)
  const legacy = room({}, extra)
  go(legacy, 0, 'draw')
  assert.equal(legacy.turn, 0)
})

test('Cumul 2 → 4 → 8, annonce simultanée et dernière carte prioritaire', () => {
  const r = room()
  r.players[1].hand[0].symbol = 'Bleu'
  r.players[2].hand[0] = card('four', 'Vert')
  play(r, 0)
  assert.equal(r.debt.total, 2)
  assert.equal(r.players[1].hand.length, 2)
  const first = r.debt.id
  assert.throws(() => go(r, 1, 'draw'))
  assert.throws(() => go(r, 1, 'pass'))
  assert.throws(() => play(r, 1, 1))
  assert.deepEqual([...playableCards(read(view(r, 1), []))], [r.players[1].hand[0].id])
  play(r, 1)
  assert.equal(r.debt.total, 4)
  assert.throws(() => go(r, 2, 'pay', { reaction: first }))
  play(r, 2)
  assert.equal(r.debt.total, 8)
  const id = r.notices.at(-1).id
  assert.throws(() => play(r, 3))
  go(r, 0, 'report', { reaction: id })
  assert.equal(r.players[2].hand.length, 3)
  assert.equal(r.turn, 3)
  assert.throws(() => go(r, 1, 'report', { reaction: id }))
  assert.equal(r.debt.total, 8)
  go(r, 3, 'pay', { reaction: r.debt.id })
  assert.equal(r.players[3].hand.length, 10)
  assert.equal(r.turn, 0)
  assert.equal(r.debt, null)
})

test('À deux, payer le cumul rend la main au dernier poseur sans deuxième saut', () => {
  const r = room({ interrupt: 'origin' })
  r.players.length = 2
  play(r, 0)
  play(r, 1)
  assert.equal(r.debt.total, 4)
  assert.equal(r.turn, 0)
  go(r, 0, 'pay', { reaction: r.debt.id })
  assert.equal(r.players[0].hand.length, 5)
  assert.equal(r.turn, 1)
  assert.equal(r.debt, null)
  assert.equal(r.log.filter((line) => line.includes('saute son tour')).length, 1)
})

test('Coupe suspendue durant le cumul, réponse du +2 au +4 activable et liée par identifiant', () => {
  const cfg = config()
  cfg.actionCards.find((c) => c.id === 'draw').name = 'Duo'
  cfg.rules.at(-1).then[0].replies = ['draw']
  const r = room({ interrupt: 'cutter', selfCut: true }, cfg)
  r.players[0].hand.push(card('draw'))
  r.players[1].hand[0] = card('four')
  play(r, 0)
  assert.equal(read(view(r, 0), []).cutting, false)
  assert.throws(() => play(r, 0, 1))
  assert.throws(() => play(r, 3))
  assert.equal(r.debt.total, 2)
  play(r, 1)
  play(r, 2)
  assert.equal(r.debt.total, 8)
  assert.equal(r.turn, 3)
})

test('Obligation de répondre, choix de couleur, épuisement et jeu après la pénalité', () => {
  const cfg = config()
  cfg.rules.find((r) => r.when[0]?.value === 'draw').then[0].optional = false
  const s = cfg.rules.at(-1).then[0]
  Object.assign(s, { keep: true, same: false, replies: ['draw'] })
  cfg.rules.at(-1).then.push({ op: 'choose' })
  const r = room({ recycle: false }, cfg)
  r.players[1].hand[0] = card('four')
  play(r, 0)
  assert.throws(() => go(r, 1, 'pay', { reaction: r.debt.id }), /répondre/)
  play(r, 1)
  assert.equal(r.stage, 'color')
  assert.equal(r.turn, 1)
  go(r, 1, 'color', { value: 'Rouge' })
  assert.equal(r.turn, 2)
  assert.equal(r.debt.total, 6)
  assert.deepEqual(r.debt.replies, ['draw'])
  r.stock = [card('3')]
  go(r, 2, 'pay', { reaction: r.debt.id })
  assert.equal(r.players[2].hand.length, 3)
  assert.equal(r.turn, 2)
  assert.equal(r.pickState.paid, true)
  assert.throws(() => go(r, 2, 'draw'))
  go(r, 2, 'finish')
  assert.equal(r.turn, 3)
})

test('Pioche immédiate, victoire avant le cumul, robots et sens inverse', () => {
  const cfg = config()
  const s = cfg.rules.find((r) => r.when[0]?.value === 'draw').then[0]
  Object.assign(s, { same: false, replies: [] })
  const r = room({}, cfg)
  r.direction = -1
  botMove(r)
  assert.equal(r.players[3].hand.length, 4)
  assert.equal(r.turn, 2)
  assert.equal(r.notices.at(-1).said, true)
  assert.equal(r.debt, null)
  r.players[2].hand = [card('draw')]
  play(r, 2)
  assert.equal(r.phase, 'finished')
  assert.equal(r.notices.length, 0)
  assert.equal(r.debt, null)
  const q = room()
  botMove(q)
  botMove(q)
  assert.equal(q.debt.total, 4)
  q.players[2].hand = [card('9')]
  botMove(q)
  assert.equal(q.turn, 3)
  assert.equal(q.players[2].hand.length, 5)
})

test('Annonce · préparation sans sélection, seuil réel, pioche et signalement permanent', () => {
  const r = room()
  const controls = (i) => calls(read(view(r, i), []))
  assert.match(controls(0), /data-action="arm"/)
  assert.doesNotMatch(controls(1), /data-action="arm"/)
  assert.match(controls(1), /no-report.*disabled/)
  go(r, 0, 'draw', { armed: true })
  assert.equal(r.notices.length, 0)
  assert.ok(!r.log.some((l) => l.includes(announcement.label)))
  r.players[1].hand.push(card('3'))
  assert.doesNotMatch(controls(1), /data-action="arm"/)
  play(r, 1, 1, { armed: true })
  assert.equal(r.notices.length, 0)
  play(r, 2, 1)
  assert.match(controls(1), /data-action="report-\d+"/)
  assert.doesNotMatch(controls(2), /data-action="announce-/)
  assert.throws(() => go(r, 2, 'announce', { reaction: r.notices[0].id }), /avant la pose/)
  go(r, 1, 'report', { reaction: r.notices[0].id })
  assert.match(controls(1), /no-report.*disabled/)
  r.players[3].hand = [card('9', 'Bleu'), card('8', 'Bleu')]
  assert.doesNotMatch(controls(3), /data-action="arm"/)
})

test('Annonce · une paire jouable peut atteindre le seuil, pas une carte interdite', () => {
  const r = room({ announcement }, structuredClone(presets.president))
  r.players[0].hand = [card('7'), card('7'), card('8')]
  r.pile = [card('3')]
  const controls = () => calls(read(view(r, 0), []))
  assert.doesNotMatch(controls(), /data-action="arm"/)
  r.pile.push(card('3'))
  assert.match(controls(), /data-action="arm"/)
  go(r, 0, 'play', { ids: r.players[0].hand.slice(0, 2).map((c) => c.id), armed: true })
  assert.equal(r.notices[0].said, true)
})

test('Annonce armée, délai, équipes, faux signalement confirmé une seule fois', () => {
  const r = room({ announcement: { ...announcement, seconds: 5, falsePenalty: 3 } })
  r.players[0].team = r.players[2].team = 0
  play(r, 0, 1, { armed: true })
  const reaction = r.notices.at(-1).id
  assert.equal(r.notices.at(-1).said, true)
  assert.equal(mayReport(r, 2), false)
  assert.throws(() => go(r, 1, 'report', { reaction }))
  go(r, 1, 'report', { reaction, confirmed: true })
  assert.equal(r.players[1].hand.length, 5)
  assert.throws(() => go(r, 3, 'report', { reaction, confirmed: true }))
  r.notices.at(-1).until = Date.now() - 1
  nextReaction(r).fire()
  assert.equal(r.notices.length, 0)
  assert.throws(() => go(r, 0, 'announce', { reaction }))
})

test('Deux délais indépendants survivent à la pose suivante puis expirent séparément', () => {
  const r = room({ announcement: { ...announcement, seconds: 10 } })
  play(r, 0, 1)
  play(r, 1, 1)
  assert.equal(r.notices.length, 2)
  const [a, b] = r.notices
  a.until = Date.now() - 1
  nextReaction(r).fire()
  assert.equal(r.notices.length, 1)
  assert.throws(() => go(r, 3, 'report', { reaction: a.id }))
  assert.throws(() => go(r, 1, 'announce', { reaction: b.id }), /avant la pose/)
  assert.equal(r.notices[0].said, false)
  go(r, 2, 'report', { reaction: b.id })
  assert.equal(r.players[1].hand.length, 3)
  deal(r)
  assert.deepEqual(r.notices, [])
})

test('Un coup refusé ne clôt pas une annonce, une pioche acceptée si', () => {
  const r = room()
  play(r, 0, 1)
  const reaction = r.notices.at(-1).id
  assert.throws(() => go(r, 3, 'draw'))
  assert.throws(() => go(r, 0, 'announce', { reaction }), /avant la pose/)
  assert.ok(mayReport(r, 1))
  go(r, 1, 'draw')
  assert.equal(r.notices.length, 0)
  assert.equal(r.turn, 2)
})

test('Après pioche, seule la nouvelle carte ou toute pose, avec fin de tour distincte du forfait', () => {
  for (const after of ['last', 'any']) {
    const r = room({ ...pick(after), pass: 'forfeit' })
    const c = card('1')
    r.stock = [c, card('1')].reverse()
    go(r, 0, 'draw')
    assert.equal(r.turn, 0)
    assert.equal(r.pickState.card, c.id)
    const m = read(view(r, 0), [])
    assert.match(buttons(m, []), /Terminer mon tour/)
    assert.equal(playableCards(m).size, after === 'any' ? 3 : 1)
    assert.throws(() => go(r, 0, 'pass'))
    assert.throws(() => go(r, 0, 'draw'))
    if (after === 'last') {
      assert.throws(() =>
        play(
          r,
          0,
          r.players[0].hand.findIndex((x) => x.id !== c.id),
        ),
      )
      go(r, 0, 'finish')
    } else
      play(
        r,
        0,
        r.players[0].hand.findIndex((x) => x.value === '7'),
      )
    assert.equal(r.turn, 1)
    assert.equal(r.phase, 'playing')
    assert.equal(r.pickState, null)
  }
})
test('Pioche si bloqué, limite et recyclage jusqu’à la première pose', () => {
  for (const limit of [0, 2]) {
    const r = room(pick('until', limit, 'blocked'))
    assert.throws(() => go(r, 0, 'draw'))
    r.players[0].hand = [card('7', 'Vert')]
    r.stock = [card('2', 'Bleu'), card('9', 'Vert')]
    r.used = [card('3', 'Jaune')]
    go(r, 0, 'draw')
    assert.equal(r.players[0].hand.length, limit ? 3 : 4)
    assert.equal(r.turn, limit ? 1 : 0)
    if (!limit) {
      assert.equal(canDraw(r, r.players[0]), false)
      botMove(r)
      assert.equal(r.turn, 1)
    }
  }
})
test('Pioche épuisée sans passe · laisser jouer le suivant, conclure si tout le monde est bloqué', () => {
  const r = room({ ...pick('last'), recycle: false })
  r.stock = []
  r.players[0].hand = [card('9', 'Bleu')]
  go(r, 0, 'finish')
  assert.equal(r.turn, 1)
  assert.throws(() => go(r, 1, 'finish'))
  for (const p of r.players) p.hand = [card('9', 'Bleu')]
  botMove(r)
  assert.equal(r.phase, 'finished')
  assert.match(r.result, /épuisée/)
})

test('Les groupes jouables interdisent la pioche et le dernier tirage impossible clôt le tour', () => {
  const cfg = structuredClone(presets.president)
  const r = room({ ...pick('any', 1, 'blocked'), draw: true }, cfg)
  r.players[0].hand = [card('7'), card('7')]
  r.pile = [card('3'), card('3')]
  assert.equal(legalPlay(r, r.players[0]).length, 2)
  assert.throws(() => go(r, 0, 'draw'))
  const q = room(pick('last'))
  q.stock = [card('1', 'Bleu')]
  go(q, 0, 'draw')
  assert.equal(q.turn, 1)
})
