import { library, predicates, sections, actionEvents, inputOf } from './library.js'
import { presets } from './games.js'
import { esc } from './html.js'
import { icon } from './art.js'
import { toolbar } from './toolbar.js'

const fresh = (list, prefix) => {
  let n = list.length + 1
  while (list.some((x) => x.id === prefix + n)) n++
  return prefix + n
}
const btn = (cmd, body, cls = 'soft', title = '') =>
  '<button type="button" class="' +
  cls +
  '" data-cmd="flow:' +
  cmd +
  '" ' +
  (title ? 'aria-label="' + title + '" title="' + title + '"' : '') +
  '>' +
  body +
  '</button>'
const plus = icon('plus')
const clean = (s) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
const hasInput = {
  one: 'Le joueur choisit une carte.',
  many: 'Le joueur choisit une ou plusieurs cartes.',
  optional: 'Le joueur peut choisir des cartes à remplacer.',
  slot: 'Le joueur vise une carte du centre.',
  adjacent: 'Le joueur vise une pile de valeur voisine.',
}
const sources = Object.entries(presets).filter(([, p]) => p.phases.length)

// Editors for the phases, their moves and the preparation. The map shows them, `sel` says which one is open.
export function workshop(cfg, field, { toast, removed }) {
  let insert = null
  const state = (sel) => {
    const page = sel.type === 'opening' ? -1 : sel.i
    const phase = cfg.phases[page]
    const move = sel.type === 'move' ? phase?.moves[sel.j] : null
    const steps = page === -1 ? cfg.opening : move?.steps
    const base = 'phases.' + page
    return { page, phase, move, steps, base, path: base + '.moves.' + sel.j }
  }
  function palette(setup) {
    const list = Object.entries(library).filter(
      ([id, meta]) =>
        id !== 'redeal' &&
        id !== 'matchNext' &&
        id !== 'stackDraw' &&
        (!setup || (!meta.input && !['again', 'skip', 'choose', 'rank', 'forfeit'].includes(id))),
    )
    return (
      '<div class="palette"><div class="row"><h3>Choisir une étape</h3>' +
      btn('cancel', icon('close'), 'tool', 'Fermer la bibliothèque') +
      '</div><input type="search" class="find-op" placeholder="Rechercher une action…" aria-label="Rechercher une action"><div class="inventory">' +
      Object.entries(sections)
        .map(
          ([category, label]) =>
            '<section><h4>' +
            label +
            '</h4>' +
            list
              .filter(([, meta]) => meta.section === category)
              .map(([id, meta]) =>
                btn('use:' + id, plus + '<span>' + esc(meta.label) + '</span>', 'op-pick'),
              )
              .join('') +
            '</section>',
        )
        .join('') +
      '</div><small hidden class="no-match">Aucune action trouvée.</small></div>'
    )
  }
  function renderSteps(steps, prefix) {
    const setup = prefix === 'opening'
    const destinations = Object.fromEntries(cfg.phases.map((p, j) => [p.id, j + 1 + ' · ' + p.name]))
    const rows = steps
      .map((s, j) => {
        if (j === insert) return palette(setup)
        const meta = library[s.op],
          path = prefix + '.' + j
        let params = ''
        if (meta.arg === 'phase') params = field(path + '.value', 'Destination', destinations)
        if (meta.arg === 'number')
          params =
            '<div class="qty">' +
            (s.value === 'limit'
              ? '<strong>Seuil · ' + esc(cfg.limit) + '</strong>'
              : field(
                  path + '.value',
                  s.op === 'peek' ? 'Durée en secondes' : 'Quantité',
                  'number',
                  999,
                )) +
            btn('link:' + j, s.value === 'limit' ? 'Valeur fixe' : 'Utiliser le seuil', 'link-op') +
            '</div>'
        return (
          '<article class="op-row"><div class="op-heading"><b>' +
          (j + 1) +
          '</b>' +
          btn('edit:' + j, esc(meta.label) + icon('edit'), 'op-title', 'Modifier cette action') +
          '<div class="op-tools">' +
          (j ? btn('up:' + j, '↑', 'tool', 'Monter') : '') +
          (j < steps.length - 1 ? btn('down:' + j, '↓', 'tool', 'Descendre') : '') +
          btn('remove:' + j, icon('close'), 'tool', 'Supprimer cette action') +
          '</div></div><div class="op-fields">' +
          field(path + '.if', 'Exécuter si', predicates) +
          params +
          '</div></article>'
        )
      })
      .join('')
    return (
      '<div class="op-stack">' +
      rows +
      (insert === steps.length ? palette(setup) : btn('add', plus + 'Ajouter une étape', 'add add-op')) +
      '</div>'
    )
  }
  const starter = () =>
    '<p>Sans phase, chacun joue, pioche ou passe selon les réglages de la partie. Les phases ajoutent tes propres coups, avec leurs conditions et leur enchaînement.</p>' +
    btn('phase', plus + 'Créer une phase', 'key main') +
    '<label>Reprendre les phases d’un modèle<select class="flow-source">' +
    sources.map(([id, p]) => '<option value="' + id + '">' + esc(p.title) + '</option>').join('') +
    '</select></label><p>Tu gardes tes cartes, tes règles et tes réglages. Vérifie ensuite la distribution et le seuil.</p>' +
    btn('import', 'Copier les phases', 'key')
  const opening = () =>
    '<p>Après la distribution, ces étapes se suivent dans l’ordre. La première phase s’ouvre ensuite.</p>' +
    renderSteps(cfg.opening, 'opening')
  function phaseEditor(sel) {
    const { phase, page, base } = state(sel)
    return (
      field(base + '.name', 'Nom de la phase', 'text', 40) +
      field(base + '.normal', 'Garder les commandes de base', 'toggle') +
      '<p>' +
      (phase.normal
        ? 'Jouer, piocher, passer et miser suivent les réglages de la partie.'
        : 'Seuls les coups de cette phase sont possibles. Un coup doit passer la main ou changer de phase.') +
      '</p><div class="keys">' +
      btn('more:' + page, plus + 'Coup', 'key') +
      '</div>'
    )
  }
  function moveEditor(sel) {
    const { move, path } = state(sel)
    return (
      field(path + '.name', 'Nom du coup', 'text', 35) +
      field(path + '.when', 'Possible quand', predicates) +
      '<section class="logic then"><h3>Ce qui se passe, dans l’ordre</h3><p>' +
      esc(hasInput[inputOf(move)] || 'Aucune carte à choisir.') +
      '</p>' +
      (move.event === 'pass'
        ? '<p>« Noter que ce joueur a joué » le retire du tour de parole. « Se retirer de la manche » l’exclut des mises suivantes. « Déclarer forfait » termine la manche en faveur des adversaires.</p>'
        : '') +
      renderSteps(move.steps, path + '.steps') +
      '</section>' +
      field(path + '.event', 'Déclenche les règles du moment', actionEvents)
    )
  }
  const tools = {
    phase: ({ i }) =>
      toolbar({
        order: {
          at: i + 1,
          total: cfg.phases.length,
          less: 'flow:earlier',
          more: 'flow:later',
          names: ['Avancer', 'Reculer'],
          across: true,
        },
        copy: 'flow:duplicate',
        drop: 'flow:drop',
      }),
    move: () => toolbar({ copy: 'flow:copy', drop: 'flow:delete' }),
  }
  // Applies a command and returns what should be open afterwards.
  function click(cmd, arg, sel, root) {
    const { phase, move, steps, page } = state(sel || {}),
      index = +arg
    const pos = insert
    const full = (what) => {
      toast('Maximum ' + what + '.')
      return sel
    }
    insert = null
    switch (cmd) {
      case 'phase':
        if (cfg.phases.length >= 12) return full('douze phases')
        cfg.phases.push({
          id: fresh(cfg.phases, 'phase'),
          name: 'Phase ' + (cfg.phases.length + 1),
          normal: true,
          moves: [],
        })
        return { type: 'phase', i: cfg.phases.length - 1 }
      case 'import': {
        const preset = presets[root.querySelector('.flow-source').value]
        cfg.phases = structuredClone(preset.phases)
        cfg.opening = structuredClone(preset.opening)
        return null
      }
      case 'duplicate': {
        if (cfg.phases.length >= 12) return full('douze phases')
        const p = structuredClone(phase)
        p.id = fresh(cfg.phases, 'phase')
        p.name = (p.name + ' · copie').slice(0, 40)
        for (const m of p.moves)
          for (const s of m.steps) if (s.op === 'go' && s.value === phase.id) s.value = p.id
        cfg.phases.splice(page + 1, 0, p)
        return { type: 'phase', i: page + 1 }
      }
      case 'earlier':
      case 'later': {
        const target = page + (cmd === 'earlier' ? -1 : 1)
        cfg.phases.splice(page, 1)
        cfg.phases.splice(target, 0, phase)
        return { type: 'phase', i: target }
      }
      case 'drop':
        removed(cfg.phases, page, 'Phase supprimée.')
        if (!cfg.phases.length) cfg.opening = []
        return null
      case 'more':
      case 'copy': {
        const k = cmd === 'copy' ? page : index
        const { moves } = cfg.phases[k]
        if (moves.length >= 12) return full('douze coups par phase')
        const id = fresh(moves, 'action')
        const m =
          cmd === 'copy'
            ? { ...structuredClone(move), id, name: (move.name + ' · copie').slice(0, 35) }
            : { id, name: 'Nouveau coup', when: 'always', event: 'manual', steps: [] }
        return { type: 'move', i: k, j: moves.push(m) - 1 }
      }
      case 'delete':
        removed(phase.moves, sel.j, 'Coup supprimé.')
        return null
      case 'up':
      case 'down':
        steps.splice(index + (cmd === 'up' ? -1 : 1), 0, steps.splice(index, 1)[0])
        break
      case 'remove':
        steps.splice(index, 1)
        break
      case 'add':
        if (steps.length >= 32) return full('32 étapes')
        insert = steps.length
        break
      case 'edit':
        insert = index
        break
      case 'link':
        steps[index].value = steps[index].value === 'limit' ? 1 : 'limit'
        break
      case 'use': {
        const meta = library[arg]
        const step = { op: arg, if: steps[pos]?.if || 'always' }
        if (meta.arg === 'phase') step.value = cfg.phases[0].id
        if (meta.arg === 'number') step.value = 1
        steps.splice(pos, 1, step)
        break
      }
    }
    return sel
  }
  function filter(el) {
    const q = clean(el.value)
    const catalog = el.closest('.palette')
    for (const section of catalog.querySelectorAll('section')) {
      for (const btn of section.querySelectorAll('button'))
        btn.hidden = !clean(section.querySelector('h4').textContent + ' ' + btn.textContent).includes(q)
      section.hidden = !section.querySelector('button:not([hidden])')
    }
    catalog.querySelector('.no-match').hidden = !!catalog.querySelector('section:not([hidden])')
  }
  return {
    editors: { starter, opening, phase: phaseEditor, move: moveEditor },
    tools,
    click,
    filter,
    choosing: () => insert !== null,
    cancel: () => (insert = null),
  }
}
