// Crash tests: render the real rider and admin screens with sample data and
// click through their filters/tabs. Firebase is mocked — nothing is read from
// or written to the live database. A screen that throws while rendering
// (the "blank screen" bugs of June 2026) fails these tests.
import React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import { getLocalDateStr } from './lib/ledger';

// Any function imported from Firebase becomes a harmless stub.
const stubModule = (overrides = {}) => new Proxy({ __esModule: true, ...overrides }, {
  get: (target, key) => (key in target ? target[key] : jest.fn(() => ({}))),
});
jest.mock('firebase/app', () => stubModule({ getApps: () => [] }));
jest.mock('firebase/auth', () => stubModule({ signInAnonymously: () => Promise.resolve() }));
jest.mock('firebase/firestore', () => stubModule());

const { RiderPayDash, AdminApproval, AdminLedger, RidesReports } = require('./App');

global.IS_REACT_ACT_ENVIRONMENT = true;

// ── Sample data ───────────────────────────────────────────────────────────────
const day = (offset) => { const d = new Date(); d.setDate(d.getDate() + offset); return getLocalDateStr(d); };

const riders = [
  { id: 'admin1', name: 'Tahir', type: 'bike', roles: ['admin'] },
  { id: 'bike1', name: 'Meraj Ali', type: 'bike', roles: ['rider'] },
  // Older rickshaw profiles have NO roles array — this crashed the app in June.
  { id: 'rick1', name: 'Abdul Ghafoor Rickshaw', type: 'rickshaw' },
];

let n = 0;
const trip = (riderId, riderType, offset, extra = {}) => ({
  id: `d${++n}`, riderId, riderType, riderName: riders.find(r => r.id === riderId).name,
  date: day(offset), createdAt: Date.now() - n * 1000, toArea: 'Bhains Colony', partyName: 'Party',
  distanceKm: 28, finalFare: 2500, farePerUnit: 2500, rickshawCount: 1,
  entryStatus: 'finalized', status: 'delivered', codAmount: 0, ...extra,
});

const dispatches = [
  trip('bike1', 'bike', 0, { finalFare: 600, toArea: 'Saddar' }),
  trip('bike1', 'bike', -3, { finalFare: 450, codAmount: 5000 }),
  trip('bike1', 'bike', -40, { finalFare: 700 }),
  trip('bike1', 'bike', 0, { entryStatus: 'pending', finalFare: 500 }),
  trip('rick1', 'rickshaw', 0, { rickshawCount: 2, finalFare: 5000, toArea: 'Sohrab Goth Bus Adda → R17 Warehouse' }),
  trip('rick1', 'rickshaw', -2, { toArea: 'Unlisted Custom Area', distanceKm: 0 }),
  trip('rick1', 'rickshaw', -35, { finalFare: 3500 }),
  trip('rick1', 'rickshaw', -1, { entryStatus: 'pending' }),
  trip('rick1', 'bykea', -1, { entryStatus: 'pending', riderType: 'bykea' }),
];

const riderAdvances = [
  { id: 'a1', riderId: 'rick1', type: 'bill_paid', amount: 1800, date: day(-1), note: 'T' },
  { id: 'a2', riderId: 'rick1', type: 'payment', amount: 4000, date: day(-30), note: 'Ovais' },
  { id: 'a3', riderId: 'bike1', type: 'payment', amount: 1000, date: day(0), note: 'Salary Payment' },
  { id: 'a4', riderId: 'bike1', type: 'advance', amount: 200, date: day(-2) },
];

const rickshawAreaRates = [{ id: 'r1', area: 'Bhains Colony', farePerRickshaw: 2500, notes: 'Landhi' }];
const showToast = jest.fn();

// ── Helpers ───────────────────────────────────────────────────────────────────
let container, root, pageErrors;
const onError = (e) => pageErrors.push(e.error || e.message);

beforeEach(() => {
  pageErrors = [];
  window.addEventListener('error', onError);
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  window.removeEventListener('error', onError);
  expect(pageErrors).toEqual([]);
});

const render = (el) => act(() => { root.render(el); });
const buttons = () => [...container.querySelectorAll('button')];
const clickText = (text) => {
  const btn = buttons().find(b => b.textContent.trim().startsWith(text));
  if (!btn) throw new Error(`No button starting with "${text}". Buttons: ${buttons().map(b => b.textContent.trim()).join(' | ')}`);
  act(() => { btn.click(); });
};
const text = () => container.textContent;

// ── Tests ─────────────────────────────────────────────────────────────────────
describe('rider dashboard (My Pay)', () => {
  test('bike rider: every period filter renders', () => {
    render(<RiderPayDash dispatches={dispatches} ridesUser={riders[1]} riderAdvances={riderAdvances} showToast={showToast} />);
    for (const p of ['Today', 'Week', 'Month', 'All', 'Custom']) {
      clickText(p);
      expect(text()).toContain('Meraj Ali');
    }
  });

  test('rickshaw rider without roles: every Urdu period filter renders', () => {
    render(<RiderPayDash dispatches={dispatches} ridesUser={riders[2]} riderAdvances={riderAdvances} showToast={showToast} />);
    for (const p of ['آج', 'ہفتہ', 'ماہ', 'سب', 'تاریخ']) {
      clickText(p);
      expect(text()).toContain('Abdul Ghafoor Rickshaw');
    }
  });

  test('all-time net due is correct (fare + T bills − payments)', () => {
    render(<RiderPayDash dispatches={dispatches} ridesUser={riders[2]} riderAdvances={riderAdvances} showToast={showToast} />);
    clickText('سب');
    // finalized rickshaw fares 5000 + 2500 + 3500 = 11000; +1800 bill; −4000 payment = 8800
    expect(text()).toContain('Rs.8,800');
  });
});

describe('admin screens', () => {
  test('approval queue: every type filter renders', () => {
    render(<AdminApproval dispatches={dispatches} showToast={showToast} ridesUser={riders[0]} />);
    expect(text()).toContain('3 awaiting approval');
    clickText('🟢 Bike');   expect(text()).toContain('1 awaiting approval');
    clickText('🟡 Rickshaw'); expect(text()).toContain('1 awaiting approval');
    clickText('🔵 Bykea');  expect(text()).toContain('1 awaiting approval');
    clickText('All');
  });

  test('ledger: every period renders and every rider card expands', () => {
    render(<AdminLedger dispatches={dispatches} riders={riders} riderAdvances={riderAdvances} showToast={showToast} />);
    for (const p of ['Today', 'Week', 'Month', 'All', 'Custom']) {
      clickText(p);
      clickText('Meraj Ali');               // expand
      clickText('Abdul Ghafoor Rickshaw');  // expand the other (collapses first)
    }
    expect(text()).not.toContain('Tahir'); // admins are not listed
  });

  test('reports: every report tab renders, cost analysis cards expand', () => {
    render(<RidesReports dispatches={dispatches} riders={riders} rickshawAreaRates={rickshawAreaRates} showToast={showToast} />);
    for (const preset of ['Today', 'Yesterday', 'This Week', 'This Month', 'All Time']) {
      clickText(preset);
      for (const t of ['Summary', 'Per Rider', 'Bykea', 'By Area', 'COD Recovery', 'Cost Analysis']) clickText(t);
    }
    // Cost Analysis, All Time: both rider cards expand to their breakdowns
    clickText('Meraj Ali');
    clickText('Abdul Ghafoor Rickshaw');
    expect(text()).toContain('Landhi');   // rickshaw category from rickshawAreaRates.notes
    expect(text()).toContain('Saddar');   // bike area breakdown
  });
});
