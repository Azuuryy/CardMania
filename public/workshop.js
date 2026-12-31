import { library, predicates, sections, actionEvents, inputOf } from './library.js'
import { presets } from './games.js'
import { esc } from './table.js'
import { icon } from './art.js'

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
  one: '1 carte',
  many: 'Sélection',
  optional: 'Échange facultatif',
  slot: 'Échange au centre',
  adjacent: 'Pile voisine',
}
const sources = Object.entries(presets).filter(([, p]) => p.phases.length)

export function workshop(cfg, field, toast) {
  let page = 0,
    choice = 0,
    insert = null
  const state = () => {
    const phase = cfg.phases[page]
    const move = phase?.moves[choice]
    const steps = page === -1 ? cfg.opening : move?.steps
    const base = 'phases.' + page
    const path = base + '.moves.' + choice
    return { phase, move, steps, base, path }
  }
  function palette() {
    const setup = page === -1
    const list = Object.entries(library).filter(
      ([id, meta]) => !setup || (!meta.input && !['again', 'skip', 'choose', 'rank'].includes(id)),
    )
    return (
      '<div class="palette"><div class="row"><h3>Bibliothèque d’actions</h3>' +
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
    const destinations = Object.fromEntries(cfg.phases.map((p, j) => [p.id, j + 1 + ' · ' + p.name]))
    const rows = steps
      .map((s, j) => {
        if (j === insert) return palette()
        const meta = library[s.op],
          path = prefix + '.' + j
        let params = ''
        if (meta.arg === 'phase') params = field(path + '.value', 'Destination', destinations)
        if (meta.arg === 'number')
          params =
            '<div class="qty">' +
            (s.value === 'limit'
              ? '<strong>Seuil · ' + esc(cfg.limit) + '</strong>'
              : field(path + '.value', 'Quantité', 'number', 999)) +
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
      (insert === steps.length ? palette() : btn('add', plus + 'Ajouter une action', 'outline add-op')) +
      '</div>'
    )
  }
  function render() {
    const { phase, move, steps, base, path } = state()
    if (!cfg.phases.length)
      return (
        '<div class="sheet flow-sheet"><h3>Déroulement de la partie</h3><p>Les commandes de base suivent les réglages de Partie. Ajoute une phase pour définir tes propres boutons, conditions et transitions.</p>' +
        btn('phase', plus + 'Créer une phase', 'primary') +
        '<div class="box"><h3>Réutiliser un déroulement</h3><small>Copie la préparation et les phases d’un modèle. Tu gardes tes cartes, tes règles et tes paramètres. Vérifie ensuite la distribution et le seuil.</small><select class="flow-source" aria-label="Modèle de phases">' +
        sources.map(([id, p]) => '<option value="' + id + '">' + esc(p.title) + '</option>').join('') +
        '</select>' +
        btn('import', 'Copier les phases') +
        '</div></div>'
      )
    const phaseNav =
      '<div class="phase-nav">' +
      btn('select:-1', 'Départ', page === -1 ? 'active' : '') +
      cfg.phases
        .map((p, j) =>
          btn(
            'select:' + j,
            '<b>' + (j + 1) + '</b><span>' + esc(p.name || 'Phase') + '</span>',
            page === j ? 'active' : '',
          ),
        )
        .join('') +
      btn('phase', plus + 'Phase', 'soft') +
      '</div>'
    const intro = '<div class="sheet flow-sheet">' + phaseNav
    if (page === -1)
      return (
        intro +
        '<h3>Préparation</h3><small>Après la distribution, exécute ces actions dans l’ordre puis ouvre la première phase.</small>' +
        renderSteps(steps, 'opening') +
        '</div>'
      )
    const head =
      '<div class="phase-head">' +
      field(base + '.name', 'Nom de la phase', 'text', 40) +
      '<div class="op-tools">' +
      (page ? btn('earlier', '←', 'tool', 'Avancer la phase') : '') +
      (page + 1 < cfg.phases.length ? btn('later', '→', 'tool', 'Reculer la phase') : '') +
      btn('duplicate', 'Dupliquer') +
      btn('drop', icon('close'), 'tool', 'Retirer la phase') +
      '</div></div>' +
      field(base + '.normal', 'Garder les commandes de base de la table', 'toggle')
    const moves =
      '<div class="move-tabs">' +
      phase.moves
        .map((m, j) => btn('button:' + j, esc(m.name || 'Bouton'), j === choice ? 'active' : ''))
        .join('') +
      btn('more', plus + 'Bouton', 'soft') +
      '</div>'
    const help = phase.normal
      ? 'Jouer, piocher, passer et miser suivent les réglages de Partie.'
      : 'Seuls les boutons de cette phase sont disponibles. Ajoute une action pour passer la main ou changer de phase.'
    if (!move) return intro + head + '<small>' + help + '</small>' + moves + '</div>'
    return (
      intro +
      head +
      '<small>' +
      help +
      '</small>' +
      moves +
      '<div class="move-panel"><div class="row"><h3>Bouton de jeu</h3><div class="op-tools">' +
      btn('copy', 'Dupliquer') +
      btn('delete', icon('close'), 'tool', 'Retirer le bouton') +
      '</div></div><div class="grid-fields">' +
      field(path + '.name', 'Libellé', 'text', 35) +
      field(path + '.when', 'Disponible si', predicates) +
      field(path + '.event', 'Événement émis', actionEvents) +
      '</div><small>' +
      esc(hasInput[inputOf(move)] || 'Sans sélection') +
      ' · Les actions se lisent de haut en bas.</small>' +
      renderSteps(steps, path + '.steps') +
      '</div></div>'
    )
  }
  function click(cmd, arg, modal) {
    const { phase, move, steps } = state(),
      index = +arg
    const pos = insert
    insert = null
    switch (cmd) {
      case 'select':
        page = index
        choice = 0
        break
      case 'button':
        choice = index
        break
      case 'phase':
        if (cfg.phases.length >= 12) return toast('Maximum douze phases.')
        page = cfg.phases.length
        choice = 0
        cfg.phases.push({
          id: fresh(cfg.phases, 'phase'),
          name: 'Phase ' + (page + 1),
          normal: true,
          moves: [],
        })
        break
      case 'import': {
        const preset = presets[modal.querySelector('.flow-source').value]
        cfg.phases = structuredClone(preset.phases)
        cfg.opening = structuredClone(preset.opening)
        page = choice = 0
        break
      }
      case 'duplicate': {
        if (cfg.phases.length >= 12) return toast('Maximum douze phases.')
        const p = structuredClone(phase)
        p.id = fresh(cfg.phases, 'phase')
        p.name = (p.name + ' · copie').slice(0, 40)
        for (const m of p.moves)
          for (const s of m.steps) if (s.op === 'go' && s.value === phase.id) s.value = p.id
        cfg.phases.splice(++page, 0, p)
        choice = 0
        break
      }
      case 'earlier':
      case 'later': {
        const target = page + (cmd === 'earlier' ? -1 : 1)
        cfg.phases.splice(page, 1)
        cfg.phases.splice(target, 0, phase)
        page = target
        break
      }
      case 'drop':
        cfg.phases.splice(page, 1)
        if (!cfg.phases.length) cfg.opening = []
        page = choice = 0
        break
      case 'more':
      case 'copy': {
        if (phase.moves.length >= 12) return toast('Maximum douze boutons par phase.')
        const id = fresh(phase.moves, 'action')
        const m =
          cmd === 'copy'
            ? { ...structuredClone(move), id, name: (move.name + ' · copie').slice(0, 35) }
            : { id, name: 'Mon action', when: 'always', event: 'manual', steps: [] }
        choice = phase.moves.push(m) - 1
        break
      }
      case 'delete':
        phase.moves.splice(choice, 1)
        choice = 0
        break
      case 'up':
      case 'down':
        steps.splice(index + (cmd === 'up' ? -1 : 1), 0, steps.splice(index, 1)[0])
        break
      case 'remove':
        steps.splice(index, 1)
        break
      case 'add':
        if (steps.length >= 32) return toast('Maximum 32 actions.')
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
  return { render, click, filter, cancel: () => (insert = null) }
}
