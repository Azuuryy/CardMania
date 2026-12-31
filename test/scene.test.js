import test from 'node:test'
import assert from 'node:assert/strict'
import { layout, slot, seat, hit, mateSlot, mateAt } from '../public/scene/layout.js'
import { front, describe, back } from '../public/scene/faces.js'
import { appended } from '../public/html.js'
import { presets } from '../public/games.js'
import { deck } from '../game.js'

// Window sizes minus the 52 px game header.
const sizes = [
  [320, 516],
  [375, 760],
  [812, 323],
  [1440, 848],
  [1920, 1028],
]
const each = (fn) => {
  for (const [width, height] of sizes)
    for (const hand of [0, 1, 7, 26, 30, 43, 52]) {
      const L = layout({
        hand,
        players: 4,
        me: 0,
        stock: true,
        dock: width < 700 ? 100 : 60,
        width,
        height,
      })
      fn(L, { width, height, hand, at: `${hand} cartes en ${width}×${height}` })
    }
}

test('Toute la main tient à l’écran et chaque carte garde une bande visible', () => {
  each((L, { width, height, hand, at }) => {
    for (let i = 0; i < hand; i++) {
      const p = slot(L, i)
      assert.ok(p.x - L.cw / 2 >= 0 && p.x + L.cw / 2 <= width, at)
      assert.ok(p.y - L.ch / 2 >= 0 && p.y + L.ch / 2 <= height, at)
    }
    if (hand > 1) assert.ok(L.step >= 18 && L.rows <= 4, at)
    assert.ok(L.felt.h >= 80, at + ' : table trop basse ' + L.felt.h)
    assert.ok(L.felt.y + L.felt.h < L.top, at + ' : la table recouvre la main')
  })
})
test('La bande visible d’une carte désigne cette carte', () => {
  each((L, { hand, at }) => {
    for (let i = 0; i < hand; i++) {
      const p = slot(L, i)
      const last = p.row === L.rows - 1
      const x = p.x - L.cw / 2 + Math.min(L.step || L.cw, L.cw) / 2
      const y = last ? p.y : p.y - L.ch / 2 + L.rowGap / 2
      assert.equal(hit(L, x, y), i, at + ', carte ' + i)
    }
    assert.equal(hit(L, L.cx, L.top - 40), null)
  })
})
test('Les adversaires restent à l’écran et séparés, quel que soit le siège du joueur', () => {
  for (const [width, height] of sizes)
    for (let players = 2; players <= 8; players++)
      for (let me = 0; me < players; me++) {
        const L = layout({ hand: 7, players, me, dock: width < 700 ? 100 : 60, width, height })
        const spots = Array.from({ length: players }, (_, i) => i)
          .filter((i) => i !== me)
          .map((i) => seat(L, i))
        for (const [i, a] of spots.entries()) {
          assert.ok(a.x >= 20 && a.x <= width - 20 && a.y >= 18 && a.y < height, `${players} joueurs`)
          for (const b of spots.slice(i + 1))
            assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= 44, `${players} joueurs en ${width}`)
        }
      }
})

test('La main d’un coéquipier tient au-dessus de son portrait, carte par carte', () => {
  for (const [width, height] of sizes)
    for (const [players, group] of [
      [4, 2],
      [6, 2],
      [6, 3],
      [8, 2],
      [8, 4],
    ])
      for (let me = 0; me < players; me++)
        for (const count of [1, 7, 13, 26]) {
          const mates = {}
          for (let i = 0; i < players; i++) if (i !== me && i % group === me % group) mates[i] = count
          const L = layout({ hand: 7, players, me, mates, dock: width < 700 ? 100 : 60, width, height })
          const at = `${count} cartes, ${players} joueurs, ${width}×${height}`
          assert.ok(L.felt.h >= 80 && L.felt.y + L.felt.h < L.top, at + ' : table trop basse')
          const boxes = Object.keys(mates).map((i) => {
            const cards = Array.from({ length: count }, (_, k) => mateSlot(L, +i, k))
            const w = L.cw * cards[0].s
            assert.ok(w >= 26, at + ' : trop petit ' + w)
            for (const [k, c] of cards.entries()) {
              assert.ok(
                c.x - w / 2 >= 0 && c.x + w / 2 <= L.W && c.y - w * 0.9 >= 0,
                at + ' : hors écran',
              )
              assert.ok(c.y + w * 0.7 <= seat(L, +i).y - 20, at + ' : portrait caché')
              // The strip left visible designates its card.
              const last = !cards[k + 1] || cards[k + 1].y - c.y > w * 0.3
              const x = last ? c.x : (c.x + cards[k + 1].x - w) / 2
              const found = mateAt(L, x, c.y - w * 0.5)
              assert.deepEqual(found, { seat: +i, k }, at)
            }
            const xs = cards.map((c) => c.x)
            return [Math.min(...xs) - w / 2, Math.max(...xs) + w / 2]
          })
          boxes.sort((a, b) => a[0] - b[0])
          boxes.slice(1).forEach((b, i) => assert.ok(b[0] >= boxes[i][1], at + ' : mains superposées'))
        }
})

test('Chaque carte des 16 jeux a un dessin et une description', () => {
  assert.match(back, /^<svg/)
  for (const cfg of Object.values(presets))
    for (const c of deck(cfg)) {
      assert.match(front(c, cfg), /^<svg/)
      assert.ok(describe(c, cfg).trim(), cfg.title)
      assert.doesNotMatch(front(c, cfg) + describe(c, cfg), /undefined|NaN/, cfg.title + ' ' + c.value)
    }
})
test('Les textes d’une variante ne deviennent jamais du HTML', () => {
  const c = { id: 1, value: '<img>', symbol: '<b>', suit: 0, type: 'normal' }
  for (const cfg of [presets.president, presets.prisme]) {
    assert.doesNotMatch(front(c, cfg), /<img>|<b>/)
    assert.match(front(c, cfg), /&lt;img&gt;/)
    assert.doesNotMatch(describe(c, cfg), /<img>|<b>/)
  }
})
test('Une famille personnalisée est dessinée avec son propre symbole', () => {
  const c = { id: 1, value: '4', symbol: 'X', suit: 0, type: 'normal' }
  assert.match(front(c, presets.president), />X</)
  const cards = deck(presets.tarot)
  const trump = cards.find((c) => c.type === 'trump'),
    free = cards.find((c) => c.type === 'free')
  assert.match(front(trump, presets.tarot), /data-kind="trump"/)
  assert.match(front(free, presets.tarot), /data-kind="free"/)
})
test('Les nouvelles lignes d’une liste tronquée sont retrouvées', () => {
  assert.deepEqual(appended(['a', 'b', 'c'], ['b', 'c', 'd']), ['d'])
  assert.deepEqual(appended(['a', 'a'], ['a', 'a', 'a']), ['a'])
  assert.deepEqual(appended(['a'], ['a']), [])
  assert.deepEqual(appended(['a'], ['x', 'y']), ['x', 'y'])
  assert.deepEqual(appended([], ['a']), ['a'])
})
