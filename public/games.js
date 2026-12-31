export const effects = {
  skip: 'Sauter le prochain tour',
  reverse: 'Inverser le sens',
  draw: 'Faire piocher deux cartes au suivant',
}
export const presets = {
  president: {
    title: 'Président',
    mode: 'climb',
    min: 2,
    max: 8,
    hand: 0,
    tokens: 0,
    ranks: '3 4 5 6 7 8 9 10 V D R A 2',
    suits: '♠ ♥ ♣ ♦',
    equal: false,
    groups: true,
    turns: true,
    match: 'either',
    notes:
      'Pose autant de cartes que le joueur précédent ou passe jusqu’au prochain pli. Les cartes jouées ensemble doivent avoir la même valeur. Le dernier à avoir joué relance. Vide ta main en premier pour gagner.',
  },
  tarot: {
    title: 'Tarot',
    mode: 'tarot',
    min: 3,
    max: 5,
    hand: 0,
    tokens: 0,
    ranks: '1 2 3 4 5 6 7 8 9 10 V C D R',
    suits: '♠ ♥ ♣ ♦',
    turns: true,
    notes:
      'Tarot en gestion libre. Annoncez vos enchères entre vous. Le preneur peut prendre le chien puis écarter autant de cartes. Jouez chacun une carte. Le gagnant du pli le ramasse et relance. Gérez les obligations de couleur, l’Excuse et le score entre vous.',
  },
  prisme: {
    title: 'Prisme',
    mode: 'match',
    min: 2,
    max: 8,
    hand: 7,
    tokens: 0,
    ranks: '1 2 3 4 5 6 7 8 9 10 11 12 13 14 15',
    suits: '● ▲ ◆ ✦',
    turns: true,
    match: 'either',
    skip: '13',
    reverse: '14',
    draw: '15',
    notes:
      'Défausse une carte compatible avec la dernière carte jouée. Piocher termine ton tour. Le premier à vider sa main gagne.',
  },
  libre: {
    title: 'Table libre',
    mode: 'free',
    min: 1,
    max: 8,
    hand: 5,
    tokens: 100,
    ranks: '2 3 4 5 6 7 8 9 10 V D R A',
    suits: '♠ ♥ ♣ ♦',
    turns: false,
    notes:
      'Inventez vos règles. Piochez, posez des cartes et ramassez les plis. Misez des jetons et récupérez le pot. L’hôte peut mettre fin à la manche.',
  },
}

export function items(text) {
  return text.trim().split(/\s+/).filter(Boolean)
}

export function allowed(config, pile, cards) {
  if (!cards.length) return false
  const { mode, groups, equal, match } = config
  const top = pile.at(-1),
    first = cards[0]
  if (mode === 'free') return true
  if (mode === 'climb') {
    return (
      (groups || cards.length === 1) &&
      cards.every((c) => c.rank === first.rank) &&
      (!top ||
        (pile.length === cards.length && (equal ? first.rank >= top.rank : first.rank > top.rank)))
    )
  }
  if (cards.length !== 1) return false
  if (mode === 'tarot' || !top) return true
  return (match !== 'rank' && top.suit === first.suit) || (match !== 'suit' && top.rank === first.rank)
}
