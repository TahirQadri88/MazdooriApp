// Ledger maths shared by the rider dashboard (RiderPayDash) and the admin
// ledger (AdminLedger). Pure functions only — no React, no Firebase — so they
// can be unit-tested. Behaviour is intentionally identical to the inline code
// these replaced; see src/lib/ledger.test.js.

// YYYY-MM-DD in the device's local time zone.
export const getLocalDateStr = (d = new Date()) => {
  const offset = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - offset).toISOString().split('T')[0];
};

// Date boundaries used by the period filters.
// NOTE: 'week' means the last 7 days including today (rolling), not Mon–Sun.
//       'month' has no upper bound (anything dated from the 1st onward).
export const getPeriodBounds = (now = new Date()) => {
  const today = getLocalDateStr(now);
  const sevenAgo = new Date(now.getTime());
  sevenAgo.setDate(sevenAgo.getDate() - 6);
  return {
    today,
    weekStart: getLocalDateStr(sevenAgo),
    monthStart: today.slice(0, 7) + '-01',
  };
};

// Returns a predicate (entry) => boolean for the selected period.
// period: 'today' | 'week' | 'month' | 'custom' | 'all'
export const makeInPeriod = (period, { customStart, customEnd, now } = {}) => {
  const { today, weekStart, monthStart } = getPeriodBounds(now);
  return (d) => {
    if (period === 'today')  return d.date === today;
    if (period === 'week')   return d.date >= weekStart && d.date <= today;
    if (period === 'month')  return d.date >= monthStart;
    if (period === 'custom') return d.date >= customStart && d.date <= customEnd;
    return true;
  };
};

const sumFare   = (arr) => arr.reduce((s, d) => s + (d.finalFare || 0), 0);
const sumAmount = (arr) => arr.reduce((s, a) => s + (a.amount || 0), 0);
const isBill    = (a) => a.type === 'bill_paid';

// trips:    finalized dispatches for ONE rider
// advances: riderAdvances entries for the same rider
//           type 'bill_paid' adds to what is owed; every other type
//           ('payment', 'advance', …) is money already paid out.
//
//   openingBalance = (fare + bills − payments) before the period
//   subtotal       = openingBalance + periodFare + periodBills
//   netBalance     = subtotal − periodPayments      (= all-time balance)
export const computeLedger = ({ trips, advances, period, inPeriod }) => {
  const periodTrips = trips.filter(inPeriod);
  const periodAdv   = advances.filter(inPeriod);

  const preTrips = period === 'all' ? [] : trips.filter((d) => !inPeriod(d));
  const preAdv   = period === 'all' ? [] : advances.filter((a) => !inPeriod(a));

  const openingBalance =
    sumFare(preTrips) + sumAmount(preAdv.filter(isBill)) - sumAmount(preAdv.filter((a) => !isBill(a)));

  const periodFare     = sumFare(periodTrips);
  const periodBills    = sumAmount(periodAdv.filter(isBill));
  const periodPayments = sumAmount(periodAdv.filter((a) => !isBill(a)));
  const subtotal       = openingBalance + periodFare + periodBills;
  const netBalance     = subtotal - periodPayments;

  return { periodTrips, periodAdv, openingBalance, periodFare, periodBills, periodPayments, subtotal, netBalance };
};
