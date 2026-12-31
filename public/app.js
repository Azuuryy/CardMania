import { logo, icon, hero, tile, avatar, colors } from './art.js'
import { presets, items, allowed, effects } from './games.js'

const $ = (s) => document.querySelector(s)
const modal = $('dialog')
const esc = (t) =>
  String(t)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const read = (key, fallback) => JSON.parse(localStorage.getItem(key) || 'null') ?? fallback
const save = (key, v) => localStorage.setItem(key, JSON.stringify(v))
let profile = read('profile', { name: 'Joueur' + Math.floor(100 + Math.random() * 900), avatar: 1 })
let sound = read('sound', true),
  library = read('games', []),
  saved = false
let room = null,
  ws,
  selected = [],
  reconnect,
  toastTimer,
  ctx,
  draft = '',
  pending = false
const invite = new URLSearchParams(location.search).get('salon')
const fields = (f) => Object.fromEntries(new FormData(f))
const btn = (action, label, cls = '', attrs = '') =>
  `<button type="button" class="${cls}" data-action="${action}" ${attrs}>${label}</button>`
const tool = (action, symbol, title) =>
  btn(action, icon(symbol), 'tool', `title="${title}" aria-label="${title}"`)
const submit = (label, cls = 'primary') => `<button class="${cls}" type="submit">${label}</button>`
const nameInput = () =>
  `<label>Pseudo<input name="name" maxlength="18" value="${esc(profile.name)}" required pattern=".*\\S.*"></label>`
function toast(message) {
  const notice = $('#toast') || Object.assign(document.createElement('div'), { id: 'toast' })
  notice.setAttribute('role', 'status')
  ;(modal.open ? modal : document.body).append(notice)
  notice.textContent = message
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (notice.textContent = ''), 3500)
}
function clickSound(high = false) {
  if (!sound || !window.AudioContext) return
  ctx ??= new AudioContext()
  const tone = ctx.createOscillator(),
    gain = ctx.createGain(),
    t = ctx.currentTime
  tone.frequency.setValueAtTime(high ? 740 : 400, t)
  tone.frequency.exponentialRampToValueAtTime(high ? 900 : 160, t + 0.065)
  gain.gain.setValueAtTime(0.035, t)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.08)
  tone.connect(gain).connect(ctx.destination)
  tone.start()
  tone.stop(t + 0.08)
}
function show(title, html, form, wide = false) {
  modal.className = wide ? 'wide' : ''
  modal.innerHTML =
    `<div class="row"><h2 id="modal-title">${title}</h2>${tool('close', 'close', 'Fermer')}</div>` + html
  if (form)
    modal.querySelector('form').onsubmit = (e) => {
      e.preventDefault()
      form(fields(e.target), e.target)
    }
  if (!modal.open) modal.showModal()
  modal.scrollTop = 0
  modal.querySelector('[autofocus]')?.focus()
}
function header() {
  $('header').innerHTML = `<div class="wrap row">
    ${btn(room ? 'exit' : 'home', logo + 'CardMania', 'brand')}
    ${room ? '' : `<nav>${btn('home', 'Jouer', saved ? '' : 'active')}${btn('saved', 'Mes jeux', saved ? 'active' : '')}</nav>`}
    <div class="end">${tool('sound', sound ? 'sound' : 'mute', sound ? 'Couper le son' : 'Activer le son')}${tool('help', 'help', 'Aide')}
    ${room ? btn('exit', icon('back') + 'Quitter', 'soft') : btn('profile', avatar(profile.avatar) + '<span>' + esc(profile.name) + '</span>' + icon('down'), 'profile')}</div>
  </div>`
}
const meta = (cfg) => `${icon('users')} ${cfg.min}–${cfg.max} joueurs`
const games = () => (saved ? library : Object.entries(presets).map(([key, cfg]) => ({ key, cfg })))
function home() {
  header()
  $('main').innerHTML = `<div class="wrap">
    ${
      saved
        ? ''
        : `<section class="hero">
      <div class="intro"><h1>Vos cartes,<br><em>vos règles.</em></h1>
      <p>Créez un salon, invitez vos amis et personnalisez les règles de vos jeux de cartes.</p>
      <div class="actions">${btn('create', icon('plus') + 'Créer un salon', 'primary')}${btn('join', icon('enter') + 'Rejoindre', 'outline')}</div></div>
      <div class="drawing">${hero()}</div>
    </section>`
    }
    <section class="catalog"><div class="row"><h2>${saved ? 'Mes jeux' : 'Choisir un jeu'}</h2>
      ${btn('new', icon('plus') + 'Créer un jeu', 'soft')}</div>
      <div class="tiles">${games()
        .map(
          ({ key, cfg }, i) => `<div class="entry">
        ${btn('game-' + i, `<strong>${esc(cfg.title)}</strong><small>${meta(cfg)}</small><b>${icon('arrow')}</b>${tile(key)}`, 'tile ' + key)}
        ${saved ? `<div class="row">${btn('edit-' + i, icon('edit') + 'Modifier')}${btn('delete-' + i, 'Supprimer')}</div>` : ''}</div>`,
        )
        .join('')}</div>
      ${saved && !library.length ? '<p class="empty">Tes variantes enregistrées sur ce navigateur apparaîtront ici. Crée un jeu à partir d’un modèle pour commencer.</p>' : ''}
    </section></div>`
}
function choose(edit) {
  const options = Object.keys(presets)
    .map((key) => ({ key, cfg: presets[key] }))
    .concat(edit ? [] : library)
  show(
    edit ? 'Choisir un modèle' : 'Créer un salon',
    `<p>${edit ? 'Adapte les cartes et les règles, puis enregistre ta variante.' : 'Quel jeu veux-tu proposer à tes amis ?'}</p><div class="stack">` +
      options
        .map(({ key, cfg }, i) =>
          btn(
            'pick-' + i,
            `<span class="mini ${key}">${tile(key)}</span><span>${esc(cfg.title)}<small>${meta(cfg)}</small></span>${icon('arrow')}`,
            'choice',
          ),
        )
        .join('') +
      '</div>',
  )
  modal.querySelectorAll('.choice').forEach(
    (el, i) =>
      (el.onclick = () => {
        const { key, cfg } = options[i]
        if (edit) editor(key, { ...cfg, title: 'Mon ' + cfg.title })
        else create(key, cfg)
      }),
  )
}
function updateProfile(name, index = profile.avatar) {
  profile = { name: name.trim(), avatar: Number(index) }
  save('profile', profile)
  header()
}
function create(key, cfg) {
  show(
    esc(cfg.title),
    `<form><div class="banner ${key}">${tile(key)}</div>
    <div class="row"><small>${meta(cfg)}</small>${btn('custom', icon('settings') + 'Règles', 'soft')}</div>
    <p>${esc(cfg.notes)}</p>${nameInput()}${submit(icon('plus') + 'Créer le salon')}</form>`,
    ({ name }) => {
      updateProfile(name)
      send({ op: 'create', key, cfg, ...profile })
    },
  )
  modal.querySelector('[data-action=custom]').onclick = () => editor(key, cfg, 'create')
}
function join(code = '') {
  show(
    'Rejoindre un salon',
    `<form><label>Code du salon<input name="code" class="code" placeholder="ABC123" required minlength="6" maxlength="6" autocomplete="off" autofocus value="${esc(code.slice(0, 6))}"></label>
    ${nameInput()}${submit(icon('enter') + 'Rejoindre')}</form>`,
    ({ name, code }) => {
      updateProfile(name)
      send({ op: 'join', code: code.trim().toUpperCase(), ...profile })
    },
  )
}
function effectOptions(cfg, values) {
  return Object.entries(effects)
    .map(
      ([field, label]) =>
        `<label class="effect">${label}<select name="${field}"><option value="">Aucun</option>${values.map((v) => `<option value="${esc(v)}" ${cfg[field] === v ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></label>`,
    )
    .join('')
}
function editor(key, cfg, target = 'save', index = -1) {
  const text = (label, name, max) =>
    `<label>${label}<input required maxlength="${max}" name="${name}" value="${esc(cfg[name])}"></label>`
  const num = (label, name, min, max) =>
    `<label>${label}<input type="number" name="${name}" min="${min}" max="${max}" required value="${cfg[name]}"></label>`
  const toggle = (label, name) =>
    `<label class="toggle"><input type="checkbox" name="${name}" ${cfg[name] ? 'checked' : ''}>${label}</label>`
  show(
    'Règles du jeu',
    `<form>
    ${text('Nom du jeu', 'title', 32)}
    <div class="row"><strong>Modèle · ${presets[key].title}</strong><small>${meta(cfg)}</small></div>
    ${
      cfg.mode === 'tarot'
        ? '<p>78 cartes · Chien de 6 cartes à 3 ou 4 joueurs, de 3 à 5 joueurs. Enchères et points libres.</p>'
        : text('Valeurs, de la plus faible à la plus forte', 'ranks', 180) +
          text('Familles ou symboles', 'suits', 50) +
          '<small>Sépare les éléments par des espaces. 24 valeurs et 6 familles maximum, 4 caractères par élément.</small><div class="samples"></div>'
    }
    <div class="pair">${cfg.hand ? num('Cartes par joueur', 'hand', 1, 30) : ''}${num('Jetons par joueur', 'tokens', 0, 9999)}</div>
    ${cfg.mode === 'climb' ? toggle('Autoriser les paires et les groupes', 'groups') + toggle('Autoriser une valeur identique', 'equal') : ''}
    ${cfg.mode === 'free' ? toggle('Jouer à tour de rôle', 'turns') : ''}
    ${
      cfg.mode === 'match'
        ? `<label>Défausse autorisée<select name="match">${Object.entries({
            either: 'Même couleur ou valeur',
            suit: 'Même couleur',
            rank: 'Même valeur',
          })
            .map(([v, t]) => `<option value="${v}" ${cfg.match === v ? 'selected' : ''}>${t}</option>`)
            .join('')}</select></label>`
        : ''
    }
    ${cfg.mode === 'match' ? '<strong>Effets des cartes jouées</strong><div id="effects">' + effectOptions(cfg, items(cfg.ranks)) + '</div>' : ''}
    <label>Consignes à lire entre joueurs<textarea name="notes" required maxlength="900" rows="4">${esc(cfg.notes)}</textarea></label>
    <small>Le moteur applique les paramètres ci-dessus. Les consignes écrites restent à l’appréciation des joueurs.</small>
    ${submit(target === 'save' ? 'Enregistrer dans mes jeux' : target === 'room' ? 'Appliquer au salon' : 'Continuer')}
    </form>`,
    (data, f) => {
      const next = { ...cfg, ...data, tokens: +data.tokens, hand: +(data.hand || 0) }
      for (const box of f.querySelectorAll('[type=checkbox]')) next[box.name] = box.checked
      if (!next.title.trim() || !next.notes.trim()) return toast('Renseigne un titre et des consignes.')
      for (const name of ['ranks', 'suits']) {
        const list = items(next[name])
        if (
          !list.length ||
          new Set(list).size !== list.length ||
          list.length > (name === 'ranks' ? 24 : 6) ||
          list.some((s) => [...s].length > 4)
        )
          return toast('Vérifie les symboles, leur longueur et les doublons.')
      }
      if (key === 'prisme') {
        const used = Object.keys(effects)
          .map((field) => next[field])
          .filter(Boolean)
        if (new Set(used).size !== used.length)
          return toast('Choisis une valeur différente pour chaque effet.')
      }
      const size = items(next.ranks).length * items(next.suits).length
      if (size < Math.max(1, next.hand) * next.min + Number(key === 'prisme'))
        return toast('Paquet trop petit pour ce jeu.')
      if (target === 'create') return create(key, next)
      if (target === 'room') return send({ op: 'config', key, cfg: next })
      if (index >= 0) library[index] = { key, cfg: next }
      else library.push({ key, cfg: next })
      save('games', library)
      saved = true
      modal.close()
      home()
    },
    true,
  )
  if ($('.samples')) {
    const preview = (event) => {
      const f = fields(modal.querySelector('form')),
        ranks = items(f.ranks),
        suits = items(f.suits)
      if (event?.target.name === 'ranks' && $('#effects'))
        $('#effects').innerHTML = effectOptions(f, ranks.slice(0, 24))
      $('.samples').innerHTML =
        suits
          .slice(0, 6)
          .map((symbol, suit) => card({ symbol, suit, value: ranks[0] || '?' }, cfg))
          .join('') +
        '<small>' +
        ranks.length * suits.length +
        ' cartes</small>'
    }
    modal.querySelector('form').oninput = preview
    preview()
  }
}
function card(c, cfg) {
  const paint =
    cfg.mode === 'match'
      ? ['#ff655d', '#67baff', '#ffd344', '#59dbab', '#bf91ff', '#ffa1ce'][c.suit]
      : 'var(--paper)'
  const color = cfg.mode === 'match' ? '#17151f' : ['♥', '♦'].includes(c.symbol) ? '#d42639' : '#161423'
  const effect =
    cfg.mode === 'match' ? Object.keys(effects).find((field) => cfg[field] === c.value) : null
  const badge = effect
    ? `<small title="${effects[effect]}">${{ draw: '+2', skip: '⊘', reverse: '⇄' }[effect]}</small>`
    : ''
  return `<span class="card" style="--paint:${paint};--color:${color}"><b class="${c.value.length > 2 ? 'long' : ''}">${esc(c.value)}</b><i class="${c.symbol.length > 1 ? 'long' : ''}">${esc(c.symbol)}</i>${badge}</span>`
}

function connect() {
  clearTimeout(reconnect)
  ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws')
  ws.onopen = () => {
    const session = JSON.parse(sessionStorage.getItem('seat') || 'null')
    if (session) send({ op: 'resume', ...session })
  }
  ws.onclose = () => {
    pending = false
    if (room) toast('Connexion perdue. Reconnexion…')
    reconnect = setTimeout(connect, 1200)
  }
  ws.onmessage = (e) => {
    const data = JSON.parse(e.data)
    if (data.error) {
      pending = false
      return toast(data.error)
    }
    if (data.session) sessionStorage.setItem('seat', JSON.stringify(data.session))
    if (data.left || data.expired) {
      sessionStorage.removeItem('seat')
      history.replaceState(null, '', '/')
      draft = ''
      selected = []
      room = null
      pending = false
      modal.close()
      home()
      if (data.expired) toast('Session expirée ou déjà ouverte.')
    }
    if (data.room) {
      const next = data.room
      if (!room || room.phase !== next.phase || (pending && room.revision !== next.revision)) {
        modal.close()
        pending = false
        selected = []
      }
      if (next.phase === 'playing' && next.turn === next.me && room?.turn !== next.turn) clickSound(true)
      if (!room) history.replaceState(null, '', '/?salon=' + next.code)
      const same = room?.revision === next.revision
      room = next
      if (!same) selected = []
      header()
      renderRoom()
    }
  }
}
function send(msg) {
  if (ws.readyState !== WebSocket.OPEN)
    return toast('Connexion au serveur en cours. Réessaie dans un instant.')
  if (msg.op === 'config') pending = true
  ws.send(JSON.stringify({ ...msg, revision: room?.revision }))
}
const act = (action, extra = {}) => send({ op: 'act', action, ...extra })
const isHost = () => room.players[room.me].host
function renderRoom() {
  const { cfg, players, me, code, phase, key, log, chat, turn } = room
  const host = isHost(),
    waiting = phase === 'lobby'
  const focus = document.activeElement?.id === 'msg'
  const seats = players
    .map(
      (p, i) => `<div class="seat ${!waiting && cfg.turns && turn === i ? 'current' : ''}">
    ${avatar(p.avatar)}<div><strong>${esc(p.name)}${i === me ? ' (toi)' : ''}</strong>
    <small>${!p.online ? 'Hors ligne' : waiting ? (p.host ? 'Hôte' : p.bot ? 'Robot' : 'Invité') : p.count + (p.count > 1 ? ' cartes' : ' carte') + (['tarot', 'free'].includes(cfg.mode) ? ' · ' + p.tricks + (p.tricks > 1 ? ' plis' : ' pli') : '') + (cfg.tokens ? ' · ' + p.tokens + ' jetons' : '')}</small></div>
    ${waiting && p.bot && host ? tool('remove-' + i, 'close', 'Retirer le robot') : ''}</div>`,
    )
    .join('')
  $('main').innerHTML = `<div class="wrap room">
    <div class="row heading"><h2>${esc(cfg.title)}</h2><div class="actions">${btn('copy', 'Salon <b>' + code + '</b>' + icon('copy'), 'soft')}
      ${btn('rules', icon('settings') + 'Règles', 'outline')}</div></div>
    <div class="board"><section class="surface">
    ${
      waiting
        ? `<div class="banner ${key}">${tile(key)}</div>
      <div class="row"><h3>Joueurs · ${players.length}/${cfg.max}</h3>
      ${host && key !== 'libre' && players.length < cfg.max ? btn('bot', icon('plus') + 'Robot', 'soft') : ''}</div>
      <div class="seats">${seats}</div>
      <p>${players.length < cfg.min ? 'Il faut au moins ' + cfg.min + ' joueurs pour commencer.' : host ? 'Tout le monde est là ?' : 'En attente du lancement par l’hôte.'}</p>
      <div class="actions">${host ? btn('start', icon('play') + 'Lancer la partie', 'primary', players.length < cfg.min || players.some((p) => !p.online) ? 'disabled' : '') : ''}${btn('copy', icon('copy') + 'Inviter par lien', 'outline')}</div>`
        : `<div class="seats">${seats}</div><div id="play"></div>`
    }
    </section>
    <aside><h3>Activité</h3><div class="feed" aria-live="polite">${
      log
        .slice(-4)
        .map((t) => '<p>' + esc(t) + '</p>')
        .join('') || '<p>Salon ouvert · ' + code + '</p>'
    }</div>
      <h3>Discussion</h3><div class="chat" aria-live="polite">${chat.map((m) => `<p><b>${esc(m.name)}</b> ${esc(m.text)}</p>`).join('') || '<p>Aucun message.</p>'}</div>
      <form id="chat"><input id="msg" aria-label="Message" maxlength="180" required placeholder="Écrire un message…" autocomplete="off" value="${esc(draft)}"><button class="tool send" aria-label="Envoyer le message">${icon('send')}</button></form>
      ${host && !waiting ? btn('reset', 'Retour au salon', 'soft') : ''}
    </aside></div></div>`
  if (!waiting) displayPlay()
  $('.chat').scrollTop = $('.chat').scrollHeight
  $('#msg').oninput = (e) => {
    draft = e.target.value
  }
  $('#chat').onsubmit = (e) => {
    e.preventDefault()
    if (draft.trim()) {
      send({ op: 'chat', text: draft })
      draft = ''
      $('#msg').value = ''
    }
  }
  if (focus) $('#msg').focus({ preventScroll: true })
}
function displayPlay() {
  const { cfg, pile, hand, phase, players, me, turn, discard, taker, stock, dog, winner, pot } = room
  const mine = !cfg.turns || turn === me,
    tarot = cfg.mode === 'tarot',
    free = cfg.mode === 'free'
  const finished = phase === 'finished',
    full = tarot && pile.length === players.length
  const play = mine && !full && (!discard || taker === me)
  const valid = discard
    ? selected.length === discard
    : allowed(
        cfg,
        pile,
        hand.filter((c) => selected.includes(c.id)),
      )
  const status = finished
    ? winner
      ? esc(winner) + ' remporte la manche !'
      : 'Manche terminée'
    : discard
      ? me === taker
        ? 'Écarte ' + discard + ' cartes'
        : 'Écart en cours…'
      : full
        ? 'Le gagnant peut ramasser le pli'
        : !cfg.turns
          ? 'Jeu libre'
          : mine
            ? 'À toi de jouer'
            : 'Au tour de ' + esc(players[turn].name)
  $('#play').innerHTML = `<div class="felt">
    <h3 aria-live="polite">${status}</h3>
    <div class="pile">${pile.map((c) => card(c, cfg)).join('') || '<span>Table vide</span>'}</div>
    ${cfg.tokens ? `<div class="actions">Pot · ${pot} ${!finished ? btn('bet', 'Miser', 'soft', !players[me].tokens ? 'disabled' : '') + btn('collect', 'Encaisser', 'soft', !pot ? 'disabled' : '') : ''}</div>` : ''}
    </div>
    ${
      finished
        ? isHost()
          ? btn('start', 'Rejouer', 'primary')
          : '<p>En attente de l’hôte.</p>'
        : `
    <div class="actions moves">
      ${!full && (!discard || me === taker) ? btn(discard ? 'discard' : 'play', discard ? 'Écarter' : 'Jouer' + (selected.length ? ' (' + selected.length + ')' : ''), 'primary', play && valid ? '' : 'disabled') : ''}
      ${free || cfg.mode === 'match' ? btn('draw', 'Piocher (' + stock + ')', 'outline', mine && (!free || stock) ? '' : 'disabled') : ''}
      ${cfg.mode === 'climb' || (free && cfg.turns) ? btn('pass', 'Passer', 'outline', mine && (free || pile.length) ? '' : 'disabled') : ''}
      ${dog ? btn('dog', 'Prendre le chien (' + dog + ')', 'outline') : ''}
      ${full || (free && pile.length) ? btn('trick', 'Ramasser le pli', 'outline') : ''}
    </div>
    <div class="hand">${hand.map((c) => btn('card-' + c.id, card(c, cfg), 'hand-card', `aria-pressed="${selected.includes(c.id)}" ${play ? '' : 'disabled'}`)).join('')}</div>`
    }
  `
}
function confirmAction(title, text, label, fn) {
  show(title, `<form><p>${text}</p>${submit(label)}</form>`, () => {
    modal.close()
    fn()
  })
}
document.addEventListener('click', async (e) => {
  const button = e.target.closest('button')
  if (!button) return
  clickSound()
  const a = button.dataset.action
  if (!a) return
  const [op, n] = a.split('-'),
    i = Number(n)
  switch (op) {
    case 'close':
      return modal.close()
    case 'home':
    case 'saved':
      saved = op === 'saved'
      return home()
    case 'sound':
      sound = !sound
      save('sound', sound)
      header()
      return
    case 'profile':
      return show(
        'Mon profil',
        `<form>${nameInput()}<div class="avatars">${colors.map((_, j) => `<label><input type="radio" name="avatar" value="${j}" aria-label="Avatar ${j + 1}" ${j === profile.avatar ? 'checked' : ''}>${avatar(j)}</label>`).join('')}</div>${submit('Enregistrer')}</form>`,
        (d) => {
          updateProfile(d.name, d.avatar)
          modal.close()
        },
      )
    case 'help':
      return show(
        'Comment jouer ?',
        `<p>Choisis un jeu ou crée ta variante. Dans le salon, copie le lien pour tes amis. Ils peuvent aussi saisir le code à six caractères.</p><p>Ajoute des robots pour essayer seul, sauf en table libre. Sur la table, sélectionne tes cartes puis valide avec « Jouer ». Les règles sont consultables à tout moment.</p><p>Les variantes sont enregistrées dans ce navigateur. Les salons sont temporaires. Après une coupure, tu as une minute pour revenir.</p>`,
      )
    case 'new':
      return choose(true)
    case 'create':
      return choose(false)
    case 'join':
      return join()
    case 'game':
      return create(games()[i].key, games()[i].cfg)
    case 'edit':
      return editor(library[i].key, library[i].cfg, 'save', i)
    case 'delete':
      return confirmAction('Supprimer ce jeu ?', esc(library[i].cfg.title), 'Supprimer', () => {
        library.splice(i, 1)
        save('games', library)
        home()
      })
    case 'copy': {
      const url = location.origin + '/?salon=' + room.code
      try {
        await navigator.clipboard.writeText(url)
        toast('Lien d’invitation copié.')
      } catch {
        show('Inviter par lien', `<input readonly autofocus value="${esc(url)}">`)
        modal.querySelector('input').select()
      }
      return
    }
    case 'rules': {
      const { cfg, key, phase } = room
      if (isHost() && phase === 'lobby') return editor(key, cfg, 'room')
      const mode = cfg.mode
      const list =
        mode === 'match'
          ? Object.entries(effects)
              .filter(([field]) => cfg[field])
              .map(([field, label]) => `<p><b>${esc(cfg[field])}</b> · ${label}</p>`)
              .join('')
          : ''
      return show(
        esc(cfg.title),
        `<p>${esc(cfg.notes)}</p>${list}<p>${esc(cfg.ranks)} · ${esc(cfg.suits)}</p><p>${cfg.tokens} jetons par joueur · ${cfg.turns ? 'Tour par tour' : 'Jeu libre'}</p><p>${mode === 'climb' ? (cfg.groups ? 'Groupes acceptés' : 'Cartes seules') + ' · ' + (cfg.equal ? 'Égalité acceptée' : 'Valeur supérieure') : mode === 'match' ? { either: 'Même couleur ou valeur', suit: 'Même couleur', rank: 'Même valeur' }[cfg.match] : ''}</p>`,
      )
    }
    case 'exit':
      return confirmAction(
        'Quitter le salon ?',
        room.phase === 'playing'
          ? 'La manche prendra fin pour tout le monde.'
          : 'Tu quitteras cette table.',
        'Quitter',
        () => send({ op: 'leave' }),
      )
    case 'reset':
      return confirmAction(
        'Retour au salon ?',
        'La manche et les mises seront effacées.',
        'Retour au salon',
        () => send({ op: 'lobby' }),
      )
    case 'start':
    case 'bot':
    case 'remove':
      return send({ op, index: i })
    case 'card':
      if (selected.includes(i)) selected = selected.filter((id) => id !== i)
      else if (
        room.cfg.mode === 'match' ||
        (room.cfg.mode === 'tarot' && !room.discard) ||
        (room.cfg.mode === 'climb' && !room.cfg.groups)
      )
        selected = [i]
      else selected.push(i)
      displayPlay()
      return $(`[data-action="card-${i}"]`)?.focus({ preventScroll: true })
    case 'bet':
      return show(
        'Miser des jetons',
        `<form><label>Mise<input name="amount" type="number" autofocus min="1" max="${room.players[room.me].tokens}" value="1" required></label>${submit('Valider la mise')}</form>`,
        (d) => {
          modal.close()
          act('bet', { amount: +d.amount })
        },
      )
    case 'play':
    case 'discard':
      return act(op, { ids: selected })
    case 'collect':
    case 'draw':
    case 'pass':
    case 'dog':
    case 'trick':
      return act(op)
  }
})
home()
connect()
if (invite && !sessionStorage.getItem('seat')) join(invite)
