import { avatar, icon, tile } from '../art.js'
import { esc, btn } from '../html.js'
import { canBot } from '../rules.js'
import { available, format, label, limit, minimum, required, sizes, spaces } from '../teams.js'

// Clockwise from the local player, in the order the round will use. Free seats close the circle.
export function lobbySeats({ cfg, me, players }) {
  const seats = players.map((p, i) => ({ i, team: p.team }))
  const groups = sizes(cfg)
  let list
  if (groups.length) {
    const by = groups.map((n, team) => {
      const taken = seats.filter((s) => s.team === team)
      return [
        ...taken,
        ...Array.from({ length: Math.max(0, n - taken.length) }, () => ({ free: true, team })),
      ]
    })
    list = Array.from({ length: Math.max(...groups) }, (_, j) => by.map((g) => g[j]))
      .flat()
      .filter(Boolean)
  } else {
    const room = Math.max(0, limit(cfg) - players.length)
    const shown = Math.min(room, players.length < 2 ? 2 : 1)
    list = [...seats, ...Array.from({ length: shown }, () => ({ free: true }))]
  }
  if (me < 0) return list
  const at = list.findIndex((s) => s.i === me)
  return [...list.slice(at), ...list.slice(0, at)]
}

const entry = (action, symbol, text) => btn(action, icon(symbol) + '<span>' + text + '</span>')
export function mountLobby(root) {
  root.className = 'lobby'
  root.innerHTML = `<div class="arena"><div class="cloth"><i></i></div><div class="ring"></div><div class="middle"></div></div>
    <div class="foot"><p role="status"></p><div class="launch"></div></div>`
  const $ = (s) => root.querySelector(s)
  const ring = $('.ring'),
    nodes = new Map(),
    written = new WeakMap()
  let room,
    open = null
  // Only what changed is written, so a select, a menu or the focus survives other players' news.
  function put(node, html) {
    if (written.get(node) === html) return
    const focused = node.contains(document.activeElement) && document.activeElement.dataset
    node.innerHTML = html
    written.set(node, html)
    if (focused)
      node
        .querySelector(focused.action ? `[data-action="${focused.action}"]` : 'button')
        ?.focus({ preventScroll: true })
  }
  const isHost = () => room.players[room.me]?.host

  function menuFor(seat) {
    const { cfg, players, me } = room,
      host = isHost()
    if (seat.free) {
      if (me < 0)
        return (
          '<strong>Place libre</strong>' +
          entry(seat.team == null ? 'sit' : 'sit-' + seat.team, 'enter', 'Prendre cette place')
        )
      const mine = seat.team != null && players[me].team !== seat.team
      const robot = !host
        ? ''
        : !cfg
          ? '<p>Choisis un jeu pour ajouter des robots.</p>'
          : canBot(cfg)
            ? entry(seat.team == null ? 'bot' : 'bot-' + seat.team, 'plus', 'Ajouter un robot')
            : '<p>Ce jeu se joue sans robot.</p>'
      return `<strong>Place libre</strong>${entry('copy', 'copy', 'Copier le lien')}${mine ? entry(`team-${me}-${seat.team}`, 'users', 'Venir ici') : ''}${robot}`
    }
    const { i, team } = seat,
      p = players[i]
    if (!host && i !== me) return ''
    const free = spaces(room)
    const moves = free.map((n, t) =>
      t !== team && n
        ? entry(
            `team-${i}-${t}`,
            'users',
            'Passer en ' + label(t).toLowerCase().replace(/.$/, 'ABCD'[t]),
          )
        : '',
    )
    const swaps = !host
      ? []
      : players.map((q, j) =>
          free.length && q.team !== team
            ? entry(
                `team-${i}-${q.team}-${j}`,
                'redo',
                'Échanger avec ' + esc(q.name) + ' · ' + 'ABCD'[q.team],
              )
            : '',
        )
    const robot = p.bot && host ? entry('remove-' + i, 'close', 'Retirer le robot') : ''
    const watch =
      i === me && host && players.some((q) => q !== p && q.online && !q.bot)
        ? entry('watch', 'users', 'Passer en spectateur')
        : ''
    const all = moves.join('') + swaps.join('') + robot + watch
    return all && `<strong>${esc(p.name)}</strong>${all}`
  }
  function drawSeats() {
    const list = lobbySeats(room),
      kept = new Set()
    const vacancies = {}
    list.forEach((seat, k) => {
      const p = room.players[seat.i]
      // A free seat is known by its team, so its open menu cannot change side.
      const rank = (vacancies[seat.team] = (vacancies[seat.team] || 0) + 1)
      const id = p ? 'p' + seat.i : 'f' + seat.team + '-' + rank
      let node = nodes.get(id)
      if (!node) {
        node = document.createElement('div')
        nodes.set(id, node)
        ring.append(node)
      }
      kept.add(id)
      node.seat = seat
      node.className = p ? 'seat' + (p.online ? '' : ' away') : 'spot'
      if (seat.team == null) delete node.dataset.group
      else node.dataset.group = seat.team
      const angle = Math.PI / 2 + (k / list.length) * 2 * Math.PI
      node.style.left = (50 + 50 * Math.cos(angle)).toFixed(2) + '%'
      node.style.top = (50 + 50 * Math.sin(angle)).toFixed(2) + '%'
      const group = seat.team == null ? '' : label(seat.team)
      const role = !p ? '' : !p.online ? 'Hors ligne' : p.host ? 'Hôte' : p.bot ? 'Robot' : ''
      const notes = role && group ? `<span class="role">${role} · </span>${group}` : role || group
      const name = p ? esc(p.name) + (seat.i === room.me ? ' (toi)' : '') : 'Place libre'
      const body = `<span class="portrait">${p ? avatar(p.avatar) : icon('plus')}</span><strong title="${name}"${p ? '' : ' class="open-seat"'}>${name}</strong>${notes ? `<small>${notes}</small>` : ''}`
      const active = !!menuFor(seat)
      put(
        node,
        active ? `<button type="button" aria-haspopup="true">${body}</button>` : `<div>${body}</div>`,
      )
    })
    for (const [id, node] of nodes)
      if (!kept.has(id)) {
        node.remove()
        nodes.delete(id)
      }
  }
  function drawMiddle() {
    const { cfg, key, players } = room,
      host = isHost()
    if (!cfg)
      return put(
        $('.middle'),
        `<h2>À quoi on joue ?</h2>${host ? btn('choose', icon('cards') + 'Choisir un jeu', 'key main') : ''}`,
      )
    const modes = available(cfg),
      mode = format(cfg)
    const teams =
      host && Object.keys(modes).length > 1
        ? `<select id="team-mode" aria-label="Format de jeu">${Object.entries(modes)
            .map(([v, text]) => `<option value="${v}" ${v === mode ? 'selected' : ''}>${text}</option>`)
            .join('')}</select>`
        : required(cfg)
          ? `<b class="mode">${mode.replaceAll('v', ' v ')}</b>`
          : ''
    put(
      $('.middle'),
      `<div class="art ${key}">${tile(key)}</div><h2>${esc(cfg.title)}</h2><div class="tools">
      ${host ? btn('choose', icon('cards') + 'Changer', 'key') : ''}${btn('rules', icon('settings') + 'Règles', 'key')}${teams}${host && required(cfg) ? btn('mix', icon('users') + 'Mélanger', 'key') : ''}</div>`,
    )
    // A refused choice goes back to the format in use.
    if ($('#team-mode')) $('#team-mode').value = mode
    for (const option of root.querySelectorAll('#team-mode option'))
      option.disabled = limit({ ...cfg, teamFormat: option.value }) < players.length
  }
  function drawFoot() {
    const { cfg, players } = room,
      host = isHost()
    const missing = minimum(cfg) - players.length,
      away = players.find((p) => !p.online)
    const text = !cfg
      ? host
        ? 'Choisis un jeu pour commencer.'
        : 'L’hôte choisit le jeu.'
      : missing > 0
        ? `Il manque ${missing} joueur${missing > 1 ? 's' : ''} pour commencer.`
        : away
          ? `${away.name} est hors ligne.`
          : host
            ? `${players.length} joueur${players.length > 1 ? 's' : ''} sur ${limit(cfg)}. ${players.length > 1 ? 'Vous pouvez' : 'Tu peux'} commencer.`
            : `${players.find((p) => p.host).name} va lancer la partie.`
    const note = $('.foot p')
    const watching = room.me < 0
    const full = players.length >= limit(cfg)
    const n = room.spectators?.length || 0
    const message = watching
      ? 'Spectateur · ' + (full ? 'Table complète' : 'Une place est libre')
      : text + (n ? ' · ' + n + ' spectateur' + (n > 1 ? 's' : '') : '')
    if (note.textContent !== message) note.textContent = message
    put(
      $('.launch'),
      host
        ? cfg
          ? btn('start', icon('play') + 'Lancer la partie', 'key main')
          : ''
        : watching
          ? btn('sit', icon('enter') + 'Prendre une place', 'key main', full ? 'disabled' : '')
          : btn('watch', icon('users') + 'Passer en spectateur', 'key'),
    )
    const go = $('.launch [data-action=start]')
    if (go) go.disabled = missing > 0 || !!away
  }
  const samePlayer = (a, b) => a?.name === b?.name && a?.avatar === b?.avatar && a?.bot === b?.bot
  function drawMenu() {
    if (!open) return
    const { node, pop, player } = open
    const html =
      node.isConnected && (node.seat.free || samePlayer(player, room.players[node.seat.i]))
        ? menuFor(node.seat)
        : ''
    if (!html) return closeMenu()
    put(pop, html)
    const box = root.getBoundingClientRect(),
      at = node.firstElementChild.getBoundingClientRect()
    const x = at.x - box.x + at.width / 2 - pop.offsetWidth / 2
    pop.style.left = Math.max(8, Math.min(x, box.width - pop.offsetWidth - 8)) + 'px'
    const below = at.bottom - box.y + 8
    const y = below + pop.offsetHeight > box.height - 8 ? at.y - box.y - pop.offsetHeight - 8 : below
    pop.style.top = Math.max(8, Math.min(y, box.height - pop.offsetHeight - 8)) + 'px'
  }
  function closeMenu(back = false) {
    if (!open) return
    const { node, pop } = open
    const inside = pop.contains(document.activeElement)
    open = null
    pop.remove()
    if (back || inside)
      (node.isConnected ? node : root).querySelector('button')?.focus({ preventScroll: true })
  }
  function click(e) {
    const node = e.target.closest('.seat, .spot')
    if (e.target.closest('.pop')) {
      if (e.target.closest('[data-action]')) closeMenu(true)
      return
    }
    const again = open?.node === node
    closeMenu()
    if (again || !node?.querySelector('button') || !root.contains(node)) return
    const pop = document.createElement('div')
    pop.className = 'pop'
    root.append(pop)
    open = { node, pop, player: room.players[node.seat.i] }
    drawMenu()
    pop.querySelector('button')?.focus({ preventScroll: true })
  }
  function escape(e) {
    if (e.key !== 'Escape' || !open || document.querySelector('dialog[open]')) return
    e.preventDefault()
    closeMenu(true)
  }
  document.addEventListener('click', click)
  document.addEventListener('keydown', escape)
  const resize = new ResizeObserver(drawMenu)
  resize.observe(root)
  return {
    update(next) {
      room = next
      drawSeats()
      drawMiddle()
      drawFoot()
      drawMenu()
    },
    // Where everybody sat, so that the table can start from there.
    leave() {
      const from = [...nodes.values()]
        .filter((n) => !n.seat.free)
        .map((n) => ({
          player: room.players[n.seat.i],
          box: n.querySelector('.portrait').getBoundingClientRect(),
        }))
      resize.disconnect()
      document.removeEventListener('click', click)
      document.removeEventListener('keydown', escape)
      root.remove()
      return (p) => {
        const k = from.findIndex((f) => samePlayer(f.player, p))
        return k < 0 ? null : from.splice(k, 1)[0].box
      }
    },
  }
}
