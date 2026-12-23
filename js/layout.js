// On a wide window the cards of a page sit in two columns. Phones keep the single column as it is written.
export const wide = matchMedia('(min-width: 1000px)');

const from = n => (el, i) => i >= n;
const are = selector => el => el.matches(selector);

/** Which blocks of each page go to the right column (counted after the title and the tabs). */
const RIGHT = {
  home: el => el.matches('.home-side'),
  'tasks/daily': from(1),
  'tasks/weekly': from(1),
  'tasks/casa': are('.card-title, .list'),
  'tasks/focus': are('.stats, details'),
  'tasks/obiceiuri': are('.year-card'),
  'vision/anul': are('.wheel-card, .month-card, .letter-card'),
  'health/sleep': are('.group-label, .list'),
  'health/cycle': el => !el.matches('.wheel, .period-row'),
  'health/moods': from(2),
  'health/lenses': from(1),
  'health/fitness': from(2),
  'calatorii/harta': are('.map-score, .group-label, .chips, .list, .map-cont'),
  'bani/buget': el => el.matches('section.glass') && !el.querySelector('.tips, [data-act="fin-reviewed"]'),
  'bani/cheltuieli': are('.card-title, .list'),
  'bani/venituri': from(4),
  'bani/conturi': are('.card-title, .list'),
};
const FIRST_TAB = { tasks: 'daily', health: 'sleep', bani: 'buget' };

export function twoColumns(root, name, sub) {
  const key = name === 'home' ? name : `${name}/${sub || FIRST_TAB[name] || ''}`;
  root.dataset.page = key;
  const goesRight = RIGHT[key];
  if (!wide.matches || !goesRight) return;
  const blocks = [...root.children].filter(el => !el.matches('.topbar, nav.segmented'));
  const right = blocks.filter(goesRight);
  if (!right.length || right.length === blocks.length) return;
  const cols = document.createElement('div');
  cols.className = 'cols';
  const a = document.createElement('div'), b = document.createElement('div');
  blocks.forEach(el => (right.includes(el) ? b : a).append(el));
  cols.append(a, b);
  root.append(cols);
}
