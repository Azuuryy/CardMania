import { icon } from './art.js'

/* The tools of the element open in the drawer, always in sight under its title.
   `order` moves it among the others, `power` pauses it, `copy` and `drop` are commands. */
export function toolbar({ order, power, copy, drop }) {
  const tool = (cmd, symbol, name, off = false, cls = '') =>
    `<button type="button" class="tool-key ${cls}" data-cmd="${cmd}" title="${name}" aria-label="${name}" ${off ? 'disabled' : ''}>${icon(symbol)}</button>`
  const parts = [
    order &&
      `<div class="order ${order.across ? 'across' : ''}" role="group" aria-label="Ordre">${tool(order.less, 'up', order.names[0], order.at === 1)}<span class="place" role="img" aria-label="${order.at} sur ${order.total}">${order.at}/${order.total}</span>${tool(order.more, 'down', order.names[1], order.at === order.total)}</div>`,
    power &&
      `<button type="button" class="switch" role="switch" data-cmd="${power.cmd}" aria-label="Règle active" aria-checked="${power.on}"><i></i><span>Active</span></button>`,
    copy && tool(copy, 'copy', 'Dupliquer'),
    drop && tool(drop.cmd || drop, 'trash', drop.name || 'Supprimer', drop.off, 'drop'),
  ].filter(Boolean)
  return `<div class="tools" role="group" aria-label="Actions">${parts.join('')}</div>`
}
