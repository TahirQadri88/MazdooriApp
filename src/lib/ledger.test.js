import { getLocalDateStr, getPeriodBounds, makeInPeriod, computeLedger } from './ledger';

// ── Reference: the ORIGINAL inline code from RiderPayDash / AdminLedger, copied
// verbatim (only `new Date()` replaced by an injected `now`). The new module must
// produce identical numbers for every period on random data.
function referenceLedger({ myFin, myAdv, period, customStart, customEnd, now }) {
  const today      = getLocalDateStr(now);
  const sevenAgo   = new Date(now.getTime()); sevenAgo.setDate(sevenAgo.getDate() - 6);
  const weekStart  = getLocalDateStr(sevenAgo);
  const monthStart = today.slice(0, 7) + '-01';
  const inPeriod = d => {
    if (period === 'today')  return d.date === today;
    if (period === 'week')   return d.date >= weekStart && d.date <= today;
    if (period === 'month')  return d.date >= monthStart;
    if (period === 'custom') return d.date >= customStart && d.date <= customEnd;
    return true;
  };
  const periodTrips = myFin.filter(inPeriod);
  const periodAdv   = myAdv.filter(inPeriod);
  const preTrips = period === 'all' ? [] : myFin.filter(d => !inPeriod(d));
  const preAdv   = period === 'all' ? [] : myAdv.filter(a => !inPeriod(a));
  const preFare     = preTrips.reduce((s, d) => s + (d.finalFare || 0), 0);
  const preBills    = preAdv.filter(a => a.type === 'bill_paid').reduce((s, a) => s + (a.amount || 0), 0);
  const prePayments = preAdv.filter(a => a.type !== 'bill_paid').reduce((s, a) => s + (a.amount || 0), 0);
  const openingBalance = preFare + preBills - prePayments;
  const periodFare     = periodTrips.reduce((s, d) => s + (d.finalFare || 0), 0);
  const periodBills    = periodAdv.filter(a => a.type === 'bill_paid').reduce((s, a) => s + (a.amount || 0), 0);
  const periodPayments = periodAdv.filter(a => a.type !== 'bill_paid').reduce((s, a) => s + (a.amount || 0), 0);
  const subtotal       = openingBalance + periodFare + periodBills;
  const netBalance     = subtotal - periodPayments;
  return { periodTrips, periodAdv, openingBalance, periodFare, periodBills, periodPayments, subtotal, netBalance };
}

// Small deterministic PRNG so failures are reproducible.
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
}

const NOW = new Date(2026, 5, 23, 15, 0, 0); // 23 June 2026, 3pm local
const dayStr = (offset) => { const d = new Date(NOW.getTime()); d.setDate(d.getDate() + offset); return getLocalDateStr(d); };

function randomData(rand) {
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];
  const n = Math.floor(rand() * 40);
  const myFin = Array.from({ length: n }, (_, i) => ({
    id: `t${i}`, date: dayStr(-Math.floor(rand() * 70) + (rand() < 0.05 ? 3 : 0)), // a few future-dated
    finalFare: rand() < 0.05 ? undefined : Math.round(rand() * 7000),
  }));
  const m = Math.floor(rand() * 15);
  const myAdv = Array.from({ length: m }, (_, i) => ({
    id: `a${i}`, date: dayStr(-Math.floor(rand() * 70)),
    type: pick(['payment', 'bill_paid', 'advance', undefined]),
    amount: rand() < 0.05 ? undefined : Math.round(rand() * 30000),
  }));
  return { myFin, myAdv };
}

describe('computeLedger matches the original inline code exactly', () => {
  const PERIODS = ['today', 'week', 'month', 'all', 'custom'];
  test.each(PERIODS)('period=%s on 500 random ledgers', (period) => {
    const rand = rng(period.length * 7919);
    for (let i = 0; i < 500; i++) {
      const { myFin, myAdv } = randomData(rand);
      const customStart = dayStr(-Math.floor(rand() * 40));
      const customEnd   = dayStr(-Math.floor(rand() * 10));
      const expected = referenceLedger({ myFin, myAdv, period, customStart, customEnd, now: NOW });
      const inPeriod = makeInPeriod(period, { customStart, customEnd, now: NOW });
      const actual = computeLedger({ trips: myFin, advances: myAdv, period, inPeriod });
      expect(actual).toEqual(expected);
    }
  });
});

describe('ledger arithmetic', () => {
  const allTime = (trips, advances) =>
    computeLedger({ trips, advances, period: 'all', inPeriod: makeInPeriod('all', { now: NOW }) });

  test('Abdul Ghafoor June example: fare + T bills − payments = net due', () => {
    const trips = [{ date: '2026-06-14', finalFare: 76950 }];
    const advances = [
      { date: '2026-06-14', type: 'bill_paid', amount: 84430 },
      { date: '2026-06-22', type: 'payment',   amount: 154880 },
    ];
    const r = allTime(trips, advances);
    expect(r.periodFare).toBe(76950);
    expect(r.periodBills).toBe(84430);
    expect(r.subtotal).toBe(161380);
    expect(r.periodPayments).toBe(154880);
    expect(r.netBalance).toBe(6500);
  });

  test('T bills add to the balance; payments and advances subtract', () => {
    const r = allTime([], [
      { date: '2026-06-01', type: 'bill_paid', amount: 1000 },
      { date: '2026-06-01', type: 'payment',   amount: 300 },
      { date: '2026-06-01', type: 'advance',   amount: 200 },
    ]);
    expect(r.periodBills).toBe(1000);
    expect(r.periodPayments).toBe(500);
    expect(r.netBalance).toBe(500);
  });

  test('missing fare / amount count as zero', () => {
    const r = allTime([{ date: '2026-06-01' }, { date: '2026-06-01', finalFare: 100 }],
                      [{ date: '2026-06-01', type: 'payment' }]);
    expect(r.periodFare).toBe(100);
    expect(r.netBalance).toBe(100);
  });

  test('opening balance carries everything before the period', () => {
    const trips = [{ date: '2026-05-10', finalFare: 5000 }, { date: '2026-06-20', finalFare: 1500 }];
    const advances = [{ date: '2026-05-20', type: 'payment', amount: 2000 }];
    const r = computeLedger({ trips, advances, period: 'month', inPeriod: makeInPeriod('month', { now: NOW }) });
    expect(r.openingBalance).toBe(3000);
    expect(r.periodFare).toBe(1500);
    expect(r.netBalance).toBe(4500);
  });

  test('net balance is the same whichever period is selected', () => {
    const rand = rng(42);
    for (let i = 0; i < 200; i++) {
      const { myFin, myAdv } = randomData(rand);
      const nets = ['today', 'week', 'month', 'all'].map((period) =>
        computeLedger({ trips: myFin, advances: myAdv, period, inPeriod: makeInPeriod(period, { now: NOW }) }).netBalance);
      expect(new Set(nets).size).toBe(1);
    }
  });
});

describe('period boundaries', () => {
  test('bounds for 23 June 2026', () => {
    expect(getPeriodBounds(NOW)).toEqual({ today: '2026-06-23', weekStart: '2026-06-17', monthStart: '2026-06-01' });
  });

  test('week = rolling last 7 days including today', () => {
    const inWeek = makeInPeriod('week', { now: NOW });
    expect(inWeek({ date: '2026-06-17' })).toBe(true);
    expect(inWeek({ date: '2026-06-16' })).toBe(false);
    expect(inWeek({ date: '2026-06-23' })).toBe(true);
    expect(inWeek({ date: '2026-06-24' })).toBe(false);
  });

  test('custom range is inclusive on both ends', () => {
    const f = makeInPeriod('custom', { customStart: '2026-06-14', customEnd: '2026-06-22', now: NOW });
    expect(f({ date: '2026-06-14' })).toBe(true);
    expect(f({ date: '2026-06-22' })).toBe(true);
    expect(f({ date: '2026-06-13' })).toBe(false);
    expect(f({ date: '2026-06-23' })).toBe(false);
  });

  test('week start crosses a month boundary correctly', () => {
    const b = getPeriodBounds(new Date(2026, 6, 3, 9, 0, 0)); // 3 July
    expect(b.weekStart).toBe('2026-06-27');
    expect(b.monthStart).toBe('2026-07-01');
  });

  test('late-night local time stays on the local date', () => {
    expect(getLocalDateStr(new Date(2026, 5, 23, 23, 59, 0))).toBe('2026-06-23');
    expect(getLocalDateStr(new Date(2026, 5, 24, 0, 1, 0))).toBe('2026-06-24');
  });
});
