import { icon } from './art.js'
import { esc } from './html.js'
import { library } from './library.js'
import { items, allSuits, passes } from './rules.js'
import { glyph, effectIcon } from './desk.js'
import { canStack, universal } from './policy.js'
import { available } from './teams.js'
import { objective } from './score.js'
import { face } from './scene/faces.js'
import { zones, zoneOf, orderOf, cardOf, sentence, links, moveText, stepText } from './rulemap.js'

const add = (cmd, title) =>
  `<button type="button" class="ghost" data-cmd="${cmd}" aria-label="${esc(title)}" title="${esc(title)}">${icon('plus')}</button>`
export const zone = (title, tools, body, cls = '', attrs = '') =>
  `<section class="zone ${cls}" ${attrs}><div class="inside"><div class="head"><h3>${title}</h3>${tools}</div>${body}</div></section>`

export function sampleCard(c, cfg) {
  const action = c.test === 'card' ? cfg.actionCards.find((a) => a.id === c.value) : null
  if (c.test === 'card' && !action) return ''
  const value = action ? action.face || action.name : c.value
  const special =
    !items(cfg.ranks).includes(value) && cfg.extras.find((g) => items(g.ranks).includes(value))
  const card = { value, suit: 0, symbol: special ? special.symbol : allSuits(cfg)[0] || '?' }
  if (special) Object.assign(card, { suit: items(cfg.suits).length, type: special.type })
  if (action && !action.face)
    Object.assign(card, {
      actionId: action.id,
      type: action.neutral ? 'wild' : 'action',
      symbol: action.neutral ? '' : card.symbol,
    })
  return face(card, cfg)
}
const badge = (symbol, label, title, cls = '') =>
  `<span class="effect-badge ${cls}" aria-hidden="true" title="${esc(title)}">${glyph(symbol)}${esc(label)}</span>`
const effectSymbols = {
  ...effectIcon,
  selfDraw: 'hand',
  clear: 'eraser',
  matchNext: 'hash',
  forfeit: 'flag',
  trick: 'crown',
  take: 'inbox',
  pot: 'hand-coins',
  win: 'trophy',
  rank: 'crown',
  score: 'gem',
  teams: 'users',
  end: 'circle-stop',
  next: 'arrow-right',
  previous: 'arrow-left',
  blind: 'ghost',
  inspect: 'eye',
  split: 'shuffle',
  reveal: 'eye',
}
const groups = {
  table: 'layers',
  hand: 'hand',
  hidden: 'ghost',
  turn: 'arrow-right',
  money: 'coins',
  points: 'trophy',
}
const symbolOf = (op) => effectSymbols[op] || groups[library[op]?.section] || 'zap'
const conditionIcons = {
  suit: 'palette',
  rank: 'hash',
  playable: 'hand',
  wild: 'sparkles',
  action: 'zap',
  ordinary: 'layers',
  last: 'flag',
  stacked: effectIcon.stackDraw,
}
export function choiceBadge(kind, key, part, cfg) {
  if (kind === 'card') {
    const rule = cfg.rules.find(
      (r) =>
        !r.off && r.on === 'play' && r.when.some((c) => c.test === 'card' && c.value === key && !c.not),
    )
    return rule?.then.length
      ? effectBadges(rule, cfg, rule.name, true)
      : badge('zap', '', 'Carte action')
  }
  if (kind === 'condition') return badge(conditionIcons[key], '', '')
  if (kind === 'effect')
    return key === 'accept' ? '' : badge(key === 'return' ? 'rotate-ccw' : 'ban', '', '')
  if (key === 'nextDraw')
    return canStack(part) ? badge(effectIcon.stackDraw, '', 'Cumulable', 'stack') : ''
  return badge(symbolOf(key), '', '')
}
function effectBadges(r, cfg, description, compact = false) {
  const badges = []
  for (const step of r.then) {
    const { op, value } = step
    const name = sentence({ ...r, then: [step] }, cfg).then
    if (op === 'stackDraw' || op === 'nextDraw') {
      badges.push(
        badge(
          canStack(step) ? effectIcon.stackDraw : null,
          '+' + value,
          name,
          canStack(step) ? 'stack' : 'draw',
        ),
      )
      if (step.dispute) badges.push(badge('shield', '', 'Contestation possible', 'challenge'))
      if (op === 'stackDraw' && !step.keep) badges.push(badge('ban', '', 'Tour sauté après la pioche'))
    } else {
      const symbol = symbolOf(op)
      const short = op === 'peek' ? value + ' s' : (value ?? '')
      badges.push(badge(symbol, compact || r.then.length > 1 ? short : name, name))
    }
  }
  if (badges.length > 5) badges.splice(4, Infinity, badge(null, '+' + (badges.length - 4), description))
  return `<span class="effect-badges" aria-hidden="true">${badges.join('')}</span>`
}
function ruleCard(cfg, i, on) {
  const r = cfg.rules[i],
    n = orderOf(cfg.rules, i),
    c = cardOf(r),
    text = sentence(r, cfg)
  const picture = c && sampleCard(c, cfg)
  const mark = n ? `<span class="rank" aria-label="Ordre ${n}">${n}</span>` : ''
  const phase = r.phase && cfg.phases.find((p) => p.id === r.phase)
  const notes = [
    phase && 'Pendant ' + phase.name,
    r.scope === 'first' && 'Prioritaire',
    r.scope === 'global' && 'Universelle',
    r.detached ? 'Carte retirée' : r.off && 'Désactivée',
  ].filter(Boolean)
  const chips = notes.map((t) => `<span class="chip">${esc(t)}</span>`).join('')
  const place = zoneOf(r) === 'end' && r.on !== 'play' ? zones[r.on] + ' : ' : ''
  const attrs = `type="button" data-cmd="pick:${i}" data-rule="${i}" title="${esc(r.name)}" aria-pressed="${on}"`
  if (picture)
    return `<button class="card-rule ${r.off ? 'off' : ''}" ${attrs} aria-label="${esc([text.when, text.then, ...notes].join(' · '))}">${mark}<span class="picture">${picture}</span><b>${esc(text.when.replace(/^Carte /, ''))}</b>${effectBadges(r, cfg, text.then)}${chips}</button>`
  return `<button class="rule ${n ? 'ranked' : ''} ${r.off ? 'off' : ''}" ${attrs}>${mark}<span class="text">${esc(place + text.when)}${text.then ? `<b>${esc(text.then)}</b>` : ''}</span>${chips}</button>`
}
function ruleZone(cfg, id, sel, empty) {
  const all = cfg.rules.map((r, i) => i).filter((i) => zoneOf(cfg.rules[i]) === id)
  const card = (i) => ruleCard(cfg, i, sel?.type === 'rule' && sel.i === i)
  const pictured = (i) => cardOf(cfg.rules[i]) && sampleCard(cardOf(cfg.rules[i]), cfg)
  const cards = all.filter(pictured),
    others = all.filter((i) => !pictured(i))
  const body =
    (cards.length ? `<div class="card-rules">${cards.map(card).join('')}</div>` : '') +
    others.map(card).join(id === 'guard' ? '<span class="and">et</span>' : '')
  return zone(
    zones[id],
    add('add:' + id, 'Ajouter une règle : ' + zones[id]),
    body || `<p>${empty}</p>`,
    '',
    `data-zone="${id}"`,
  )
}
const arrow = `<div class="arrow" aria-hidden="true">${icon('back')}</div>`
export const freeZones = (cfg) => {
  const used = new Set(cfg.rules.map(zoneOf))
  if (!cfg.phases.length) for (const id of ['guard', 'play', 'end']) used.add(id)
  return Object.keys(zones).filter((id) => !used.has(id))
}
function turn(cfg, sel) {
  const free = freeZones(cfg),
    shown = Object.keys(zones).filter((id) => !free.includes(id))
  const column = (list) =>
    list.length
      ? `<div class="column">${list
          .map((id) =>
            ruleZone(
              cfg,
              id,
              sel,
              {
                guard: 'Aucune limite : toute carte peut être posée.',
                end: 'Personne ne gagne encore. Ajoute une règle de victoire.',
              }[id] || 'Rien de spécial ne se passe.',
            ),
          )
          .join('')}</div>`
      : ''
  const more = free.length
    ? `<button type="button" class="key" data-cmd="moments" aria-haspopup="true">${icon('plus')}${cfg.phases.length ? 'Règle' : 'Autre moment'}</button>`
    : ''
  const columns = [
    column(shown.filter((id) => id === 'guard')),
    column(shown.filter((id) => !['guard', 'end'].includes(id))),
    column(shown.filter((id) => id === 'end')),
  ].filter(Boolean)
  const ordered = cfg.rules.filter((r) => !universal(r)).length
  return `${cfg.phases.length ? '<h3 class="title">Règles en plus des coups</h3>' : ''}
    ${ordered > 1 ? '<p class="lead">Les numéros donnent l’ordre d’application des effets.</p>' : ''}
    ${columns.length ? `<div class="turn" data-columns="${columns.length}">${columns.join(arrow)}</div>` : ''}
    <div class="map-tools">${more}${cfg.phases.length ? '' : `<button type="button" class="key" data-cmd="starter">${icon('plus')}Phases de jeu</button>`}</div>`
}
function flow(cfg, sel) {
  const ways = links(cfg.phases)
  const nameOf = (id) => cfg.phases.find((p) => p.id === id)?.name || 'phase retirée'
  const move = (p, k) => (m, j) => {
    const next = ways.filter((l) => l.from === p.id && l.move === m.id).map((l) => l.to)
    return `<button type="button" class="rule move" data-cmd="move:${k}:${j}" data-go="${esc(next.join(' '))}" aria-pressed="${sel?.type === 'move' && sel.i === k && sel.j === j}">
      <b>${esc(m.name || 'Sans nom')}</b><span class="text">${esc(moveText(m, cfg) || (next.length ? '' : 'Aucune étape'))}</span>${next.map((id) => `<span class="chip">Vers ${esc(nameOf(id))}</span>`).join('')}</button>`
  }
  const setup = cfg.opening.map((s) => esc(stepText(s, cfg)))
  return `<p class="lead">${cfg.phases.length > 1 ? '« Vers » indique la phase qui suit un coup. ' : ''}Chaque carte blanche est un coup possible.</p>
  <div class="graph"><svg class="links" aria-hidden="true"></svg>
    ${zone(
      'Préparation',
      '',
      `<button type="button" class="rule" data-cmd="opening" aria-pressed="${sel?.type === 'opening'}"><span class="text">${setup.length ? setup.join('<br>') : 'Rien après la distribution.'}</span></button>`,
      'opening',
    )}
    ${cfg.phases
      .map((p, k) =>
        zone(
          `<button type="button" data-cmd="phase:${k}" aria-pressed="${sel?.type === 'phase' && sel.i === k}">${k + 1}. ${esc(p.name || 'Phase')}${icon('edit')}</button>`,
          add('flow:more:' + k, 'Ajouter un coup dans ' + (p.name || 'cette phase')),
          (p.normal ? '<p>Jouer, piocher, passer et miser restent possibles.</p>' : '') +
            p.moves.map(move(p, k)).join('') +
            (p.normal || p.moves.length ? '' : '<p>Aucun coup possible.</p>'),
          'phase',
          `data-phase="${esc(p.id)}"`,
        ),
      )
      .join('')}
    <button type="button" class="key" data-cmd="flow:phase">${icon('plus')}Phase</button></div>`
}
function tableRules(cfg, sel, teams) {
  const tile = (cmd, title, detail) =>
    `<button type="button" class="rule" data-cmd="${cmd}" aria-pressed="${sel?.type === cmd}"><b>${title}</b><span>${esc(detail)}</span></button>`
  const turns = [cfg.turns ? 'Chacun son tour' : 'Tous en même temps']
  if (cfg.turns && cfg.pass !== 'none') turns.push(passes[cfg.pass])
  if (cfg.interrupt && cfg.interrupt !== 'off')
    turns.push(cfg.selfCut ? 'Coupe hors tour, même sur sa propre carte' : 'Coupe hors tour')
  const a = cfg.announcement
  const options = [tile('turns', 'Tours, passes et coupes', turns.join(' · '))]
  if (teams)
    options.push(
      tile(
        'hands',
        'Mains des coéquipiers',
        cfg.shareHands ? 'Mains visibles entre coéquipiers' : 'Mains privées',
      ),
    )
  if ((!cfg.phases.length && cfg.turns) || a)
    options.push(
      tile(
        'announcement',
        'Annonce obligatoire',
        a
          ? `« ${a.label} » à ${a.count} carte${a.count > 1 ? 's' : ''} · oubli +${a.penalty}`
          : 'Désactivée',
      ),
    )
  options.push(
    tile('finish', 'Fin de partie', cfg.winAt ? 'Premier à ' + objective(cfg) : 'Sans limite'),
  )
  return zone(
    'Règles de table',
    '',
    '<div class="table-options">' + options.join('') + '</div>',
    'table-rules',
  )
}

export function mapHtml(cfg, sel) {
  const allowed = available(cfg)
  const modes = Object.values(allowed)
  const teams = Object.keys(allowed).some((m) => m !== 'solo')
  const people = cfg.min === cfg.max ? cfg.min : cfg.min + ' à ' + cfg.max
  return (
    zone(
      'Autour de la table',
      '',
      `<button type="button" class="rule around" data-cmd="table" aria-pressed="${sel?.type === 'table'}">
        <span>${icon('users')}${people} joueur${cfg.max > 1 ? 's' : ''}</span>
        <span>${modes.map((m) => `<i class="chip">${m}</i>`).join('') || 'Aucun format'}</span>
      </button>`,
    ) +
    (cfg.phases.length ? flow(cfg, sel) : '') +
    turn(cfg, sel) +
    tableRules(cfg, sel, teams)
  )
}

/* The links are measured on screen: a forward link curves, a backward one runs under the phases. */
export function drawLinks(root) {
  const svg = root.querySelector('.links')
  if (!svg || getComputedStyle(svg).display === 'none') return
  const o = svg.getBoundingClientRect(),
    phases = [...root.querySelectorAll('.phase')]
  const box = (el) => {
    const b = el.getBoundingClientRect()
    return { left: b.left - o.x, right: b.right - o.x, top: b.top - o.y, bottom: b.bottom - o.y }
  }
  const floor = Math.max(...phases.map((p) => box(p).bottom))
  const paths = []
  let lane = 0
  for (const move of root.querySelectorAll('.move'))
    for (const id of move.dataset.go.split(' ').filter(Boolean)) {
      const target = phases.find((p) => p.dataset.phase === id),
        home = move.closest('.phase')
      if (!target || target === home) continue
      const a = box(move),
        b = box(target),
        x1 = a.right,
        y1 = (a.top + a.bottom) / 2
      if (b.left > box(home).left) {
        const x2 = b.left - 8,
          y2 = b.top + 44
        paths.push(
          `M${x1} ${y1}C${x1 + 50} ${y1} ${x2 - 50} ${y2} ${x2} ${y2}M${x2 - 13} ${y2 - 10}L${x2} ${y2}L${x2 - 13} ${y2 + 10}`,
        )
      } else {
        const y = floor + 34 + lane++ * 16,
          x = box(home).right + 24,
          x2 = (b.left + b.right) / 2,
          y2 = b.bottom + 16
        paths.push(
          `M${x1} ${y1}H${x - 14}Q${x} ${y1} ${x} ${y1 + 14}V${y - 14}Q${x} ${y} ${x - 14} ${y}H${x2 + 14}Q${x2} ${y} ${x2} ${y - 14}V${y2}M${x2 - 10} ${y2 + 13}L${x2} ${y2}L${x2 + 10} ${y2 + 13}`,
        )
      }
    }
  root.querySelector('.graph').style.paddingBottom = lane ? 50 + lane * 16 + 'px' : ''
  svg.innerHTML = ['under', 'over']
    .map((cls) => paths.map((d) => `<path class="${cls}" d="${d}"/>`).join(''))
    .join('')
}
