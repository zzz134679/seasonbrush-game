// SEASONBRUSH almanac — the painter's field guide to the island.
//
// A DOM overlay that sits beside the canvas game (game.js owns the world;
// this module only reads its public state hook, window.__SB.state()).
// It gives the open world a memory: how much of the island each season has
// repainted, which quests are done, and what each brush verb is for, so a
// player who wanders off the quest chain can always answer "where was I,
// and what does this season do here?" without leaving the game.
//
// Open with G or the Guide button, close with G, Esc, or a tap outside.
// Everything is local: no network, no storage, no assets.

const SEASON_CARDS = [
  {
    id: 'spring',
    icon: '🌸',
    name: 'Spring',
    verb: 'Melt & bloom',
    colour: '#ff7eb6',
    soft: 'rgba(255,126,182,.16)',
    does: 'Paint snowfields into flower meadows and drag across the ice ' +
      'gate until it cracks, melts, and stepping stones bloom across ' +
      'the river. Spring on open water grows lily pads you can walk on.',
    where: 'Start: the snowline west of the river, then east to the gate.',
    countKey: 'spring',
    countLabel: 'tiles bloomed',
  },
  {
    id: 'summer',
    icon: '☀️',
    name: 'Summer',
    verb: 'Dry & ripen',
    colour: '#ffb52e',
    soft: 'rgba(255,181,46,.16)',
    does: 'Bake the southern swamp into firm, walkable ground and paint ' +
      'the three fruit trees until their fruit turns gold, then walk up ' +
      'to pick each one.',
    where: 'South meadows: the swamp and the orchard above it.',
    countKey: 'summer',
    countLabel: 'tiles sunned',
  },
  {
    id: 'autumn',
    icon: '🍂',
    name: 'Autumn',
    verb: 'Leaf whirlwinds',
    colour: '#ff8c42',
    soft: 'rgba(255,140,66,.16)',
    does: 'Paint the great leaf pile at the foot of the cliffs and a ' +
      'whirlwind of leaves rises. Step into it and ride the wind up to ' +
      'the summit plateau and its shrine.',
    where: 'North-east woods, at the end of the painter\u2019s path.',
    countKey: 'autumn',
    countLabel: 'tiles turned',
  },
  {
    id: 'winter',
    icon: '❄️',
    name: 'Winter',
    verb: 'Freeze & cross',
    colour: '#7fd4ff',
    soft: 'rgba(127,212,255,.16)',
    does: 'Paint a lake or the river and the surface freezes into ice ' +
      'that carries your weight. The lake\u2019s heart, and its light ' +
      'spirit, are only reachable on foot across the ice.',
    where: 'The lake east of the woods, and the river anywhere.',
    countKey: 'winter',
    countLabel: 'tiles frozen',
  },
];

const QUEST_GUIDE = [
  ['gate', 'Melt the ice gate', 'Drag spring east across the gate.'],
  ['spirits3', 'Gather 3 light spirits', 'Follow the star on the minimap.'],
  ['freeze', 'Walk the ice', 'Freeze the lake, cross to its heart.'],
  ['whirl', 'Ride the whirlwind', 'Autumn on the leaf pile, then step in.'],
  ['fruit', 'Pick 3 ripe fruits', 'Summer ripens; your feet harvest.'],
  ['all', 'Restore the island', '5 shrines lit and 6 spirits gathered.'],
];

const REGION_NOTES = [
  ['Snowfield', 'North-west. The island starts frozen; your first spring ' +
    'ribbon is already blooming behind you.'],
  ['Flower valley', 'South-west. Spring shrine, cherry trees, easy spirits.'],
  ['The river', 'Runs north to south. One bridge, one ice gate, many ' +
    'places to freeze a crossing of your own.'],
  ['Autumn woods', 'North-east. Leaf pile, whirlwind, cliff-ringed summit.'],
  ['The lake', 'East. Freeze it to reach the spirit on the island heart.'],
  ['Summer meadows', 'South. Swamp, orchard, and the summer shrine.'],
];

// Painting milestones: small celebrations for free-roam painters, so
// repainting the island for its own sake is recognised too.
const MILESTONES = [
  [150, '🌱 First strokes — 150 tiles repainted.'],
  [300, '🎨 The island is changing colour — 300 tiles.'],
  [500, '🖌️ Half a landscape — 500 tiles repainted.'],
  [800, '🌈 A painter of seasons — 800 tiles.'],
  [1200, '🏝️ The whole island wears your seasons — 1200 tiles.'],
];

function gameState() {
  try {
    return window.__SB && window.__SB.state ? window.__SB.state() : null;
  } catch {
    return null;
  }
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

class Almanac {
  constructor() {
    this.open = false;
    this.seenMilestones = new Set();
    this.lastPainted = 0;
    this.buildButton();
    this.buildPanel();
    this.buildToast();
    this.bindKeys();
    // Poll the world a few times a second: cheap, and the panel is only
    // re-rendered while it is open.
    this.timer = setInterval(() => this.tick(), 400);
  }

  buildButton() {
    const button = el('button', 'almanac-button', '📖 Guide');
    button.type = 'button';
    button.title = 'Season almanac (G)';
    button.setAttribute('aria-label', 'Open the season almanac');
    button.addEventListener('click', () => this.toggle());
    document.getElementById('stage').appendChild(button);
    this.button = button;
  }

  buildToast() {
    const toast = el('div', 'almanac-toast');
    toast.setAttribute('role', 'status');
    document.getElementById('stage').appendChild(toast);
    this.toast = toast;
    this.toastUntil = 0;
  }

  buildPanel() {
    const shade = el('div', 'almanac-shade');
    shade.hidden = true;
    const panel = el('section', 'almanac-panel');
    panel.setAttribute('aria-label', 'Season almanac');
    const head = el('header', 'almanac-head');
    const titleBox = el('div');
    titleBox.appendChild(el('h2', null, '📖 Season Almanac 四季图鉴'));
    titleBox.appendChild(el('p', 'almanac-sub',
      'Four brushes, one island. Every lock opens with a different season.'));
    const close = el('button', 'almanac-close', '✕');
    close.type = 'button';
    close.setAttribute('aria-label', 'Close the almanac');
    close.addEventListener('click', () => this.toggle(false));
    head.append(titleBox, close);
    this.summary = el('div', 'almanac-summary');
    this.cards = el('div', 'almanac-cards');
    this.quests = el('div', 'almanac-quests');
    this.regions = el('div', 'almanac-regions');
    const foot = el('footer', 'almanac-foot',
      'WASD / arrows move · drag to paint · 1–4 or Q/E switch brush · ' +
      'Shift sprint · M sound · G this guide');
    panel.append(head, this.summary, this.cards, this.quests,
      this.regions, foot);
    shade.appendChild(panel);
    shade.addEventListener('pointerdown', (event) => {
      if (event.target === shade) this.toggle(false);
    });
    document.getElementById('stage').appendChild(shade);
    this.shade = shade;
  }

  bindKeys() {
    addEventListener('keydown', (event) => {
      const key = event.key.toLowerCase();
      if (key === 'g') this.toggle();
      if (key === 'escape' && this.open) this.toggle(false);
    });
  }

  toggle(force) {
    this.open = force != null ? force : !this.open;
    this.shade.hidden = !this.open;
    this.button.classList.toggle('on', this.open);
    if (this.open) this.render();
  }

  showToast(text) {
    this.toast.textContent = text;
    this.toast.classList.add('show');
    this.toastUntil = performance.now() + 4200;
  }

  tick() {
    const state = gameState();
    if (!state) return;
    if (this.toastUntil && performance.now() > this.toastUntil) {
      this.toast.classList.remove('show');
      this.toastUntil = 0;
    }
    const painted = state.paintedTiles || 0;
    for (const [at, text] of MILESTONES) {
      if (painted >= at && this.lastPainted < at &&
          !this.seenMilestones.has(at)) {
        this.seenMilestones.add(at);
        // The pre-painted opening ribbon is not the player's doing, so
        // only celebrate milestones crossed while actually playing.
        if (this.lastPainted > 0) this.showToast(text);
      }
    }
    this.lastPainted = painted;
    if (this.open) this.render(state);
  }

  render(state = gameState()) {
    if (!state) return;
    this.renderSummary(state);
    this.renderCards(state);
    this.renderQuests(state);
    this.renderRegions();
  }

  renderSummary(state) {
    const painted = state.paintedTiles || 0;
    // The island is roughly 4,600 land tiles; the meter is a painter's
    // progress bar, not a completion gate.
    const pct = Math.min(100, Math.round(painted / 46));
    this.summary.replaceChildren();
    const stats = [
      ['✨ Spirits', `${state.spirits}/6`],
      ['⛩ Shrines', `${state.shrines}/5`],
      ['🍑 Fruit', `${state.fruitPicked}/3`],
      ['🖌️ Repainted', `${painted} tiles`],
    ];
    for (const [label, value] of stats) {
      const chip = el('div', 'almanac-chip');
      chip.append(el('span', 'almanac-chip-label', label),
        el('strong', null, value));
      this.summary.appendChild(chip);
    }
    const meter = el('div', 'almanac-meter');
    const fill = el('div', 'almanac-meter-fill');
    fill.style.width = `${pct}%`;
    meter.appendChild(fill);
    const caption = el('p', 'almanac-meter-caption',
      state.finished
        ? '🏆 Island restored — free-roam painting unlocked.'
        : `Island repainted: about ${pct}% of its land wears a season ` +
          'you chose.');
    this.summary.append(meter, caption);
  }

  renderCards(state) {
    this.cards.replaceChildren();
    for (const card of SEASON_CARDS) {
      const node = el('article', 'almanac-card');
      node.style.setProperty('--season', card.colour);
      node.style.background = card.soft;
      if (state.season === card.id) node.classList.add('current');
      const head = el('h3', null, `${card.icon} ${card.name}`);
      const verb = el('p', 'almanac-verb', card.verb);
      const does = el('p', null, card.does);
      const where = el('p', 'almanac-where', card.where);
      const count = state.counts ? state.counts[card.countKey] || 0 : 0;
      const tally = el('p', 'almanac-tally',
        `${count} ${card.countLabel}` +
        (state.season === card.id ? ' · brush in hand' : ''));
      node.append(head, verb, does, where, tally);
      this.cards.appendChild(node);
    }
  }

  renderQuests(state) {
    this.quests.replaceChildren();
    this.quests.appendChild(el('h3', null, '🧭 The painter\u2019s route'));
    const list = el('ol', 'almanac-route');
    const done = new Set(state.questsDone || []);
    let currentMarked = false;
    for (const [id, name, hint] of QUEST_GUIDE) {
      const item = el('li');
      const isDone = done.has(id);
      const isCurrent = !isDone && !currentMarked;
      if (isCurrent) currentMarked = true;
      item.className = isDone ? 'done' : isCurrent ? 'current' : '';
      const mark = isDone ? '✓' : isCurrent ? '➤' : '·';
      item.append(
        el('span', 'almanac-mark', mark),
        el('strong', null, name),
        el('span', 'almanac-hint', hint),
      );
      list.appendChild(item);
    }
    this.quests.appendChild(list);
  }

  renderRegions() {
    if (this.regions.childElementCount) return; // static text, render once
    this.regions.appendChild(el('h3', null, '🗺️ Regions of the island'));
    const grid = el('div', 'almanac-region-grid');
    for (const [name, note] of REGION_NOTES) {
      const cell = el('div', 'almanac-region');
      cell.append(el('strong', null, name), el('p', null, note));
      grid.appendChild(cell);
    }
    this.regions.appendChild(grid);
  }
}

// Boot after the canvas game so window.__SB exists when we first poll.
if (document.readyState === 'loading') {
  addEventListener('DOMContentLoaded', () => new Almanac());
} else {
  new Almanac();
}
