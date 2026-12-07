// Finance building blocks. Personal data (the Notion import) is not in the code: it lives in each person's
// synced data, so a new phone starts empty.

/** Expense categories: key, label, colour. */
export const CATS = [
  ['casa', 'Chirie & casă', '#c8b4f2'],
  ['mancare', 'Mâncare', '#ffd36e'],
  ['masina', 'Mașină', '#9fd3f5'],
  ['rate', 'Rate', '#a98cf0'],
  ['cumparaturi', 'Cumpărături', '#f48fb1'],
  ['frumusete', 'Frumusețe', '#ffb3c7'],
  ['abonamente', 'Abonamente', '#8fc0e8'],
  ['tofu', 'Animale de companie', '#ffb38a'],
  ['sanatate', 'Sănătate & sport', '#8fdcb4'],
  ['dezvoltare', 'Studii & dezvoltare', '#b39ddb'],
  ['calatorii', 'Călătorii', '#80cbc4'],
  ['cadouri', 'Cadouri & ieșiri', '#ff8a80'],
  ['altele', 'Altele', '#cfc4d4'],
];

/** Income sources offered when logging income; sources already used are offered too. */
export const SOURCES = ['Salariu', 'Bonuri de masă', 'Freelance', 'Vânzări', 'Cadouri', 'Din economii', 'Extra'];

const VERSION = 1;

/** First run: the usual accounts, to start from. */
export function seedFinance(state, update) {
  // Accounts used to store a running balance; now they keep the starting amount and the balance is worked out.
  // The stored balances had been mixed up by sync; all accounts began at 0 and everything since is logged, so start from 0.
  if (state.fin.accounts.some(a => !('start' in a))) update(s => s.fin.accounts.forEach(a => {
    if (!('start' in a)) { a.start = 0; delete a.balance; }
  }));
  if ((state.fin.seeded || 0) >= VERSION) return;
  update(s => {
    const f = s.fin;
    if (!f.accounts.length) f.accounts = [
      { id: 'card', name: 'Card (cont curent)', start: 0, savings: false },
      { id: 'economii', name: 'Economii', start: 0, savings: true },
      { id: 'bonuri', name: 'Card bonuri de masă', start: 0, savings: false },
      { id: 'cash', name: 'Cash', start: 0, savings: false },
    ];
    f.seeded = VERSION;
  });
}
