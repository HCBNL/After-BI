/**
 * School fees, held to their sums.
 *
 * Money is the one place a rounding slip or a wrong status is a phone call
 * from a parent. This checks the arithmetic in `src/lib/fees.ts` that every
 * fee screen and every receipt uses.
 *
 *   npm run check:fees
 */

const f = await import('../src/lib/fees.ts');

let bad = 0;
const eq = (got, want, name) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) bad += 1;
  console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${name}${ok ? '' : `  → got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`);
};

const sch = { total: 150000, dueDate: '2026-10-15' };
eq(f.feeStanding(sch, null, '2026-10-01').status, 'unpaid', 'no account yet: owes the whole schedule');
eq(f.feeStanding(sch, null, '2026-10-01').balance, 150000, '…all 150,000 of it');
eq(f.feeStanding(sch, { paid: 50000, discount: 0 }, '2026-10-01').status, 'part-paid', 'part paid');
eq(f.feeStanding(sch, { paid: 50000, discount: 0 }, '2026-10-20').overdue, true, 'overdue after the due date with a balance');
eq(f.feeStanding(sch, { paid: 100000, discount: 50000 }).status, 'paid', 'discount + payments = paid in full');
eq(f.feeStanding(sch, { paid: 160000, discount: 0 }).balance, -10000, 'paid ahead shows a negative balance');
eq(f.feeStanding(sch, { paid: 160000, discount: 0 }).status, 'overpaid', '…and says so');
eq(f.feeStanding(sch, { paid: 0, discount: 999999 }).payable, 0, 'a discount larger than the bill cannot go below zero');
eq(f.feeStanding(null, { paid: 5000, discount: 0 }).status, 'no-fees', 'no schedule set: no fees');
eq(f.feeStanding(sch, { paid: 75000, discount: 0 }).percent, 50, 'progress is paid over payable');

eq(f.parseNaira('12,500'), 12500, 'commas');
eq(f.parseNaira('₦ 12 500'), 12500, 'naira sign and spaces');
eq(f.parseNaira('12500.00'), 12500, 'kobo zeros');
eq(Number.isNaN(f.parseNaira('12k')), true, 'nonsense refused');
eq(Number.isNaN(f.parseNaira('-5')), true, 'negative refused');

eq(f.cleanItems([{ label: ' Tuition ', amount: '120,000' }, { label: '', amount: '' }, { label: 'PTA', amount: 5000 }]), [{ label: 'Tuition', amount: 120000 }, { label: 'PTA', amount: 5000 }], 'items tidied, blank rows dropped');
let threw = '';
try { f.cleanItems([{ label: 'Books', amount: 'abc' }]); } catch (e) { threw = e.message; }
eq(threw, '“Books” needs an amount in naira.', 'a bad amount is refused by name');
eq(f.sumItems([{ label: 'a', amount: 1 }, { label: 'b', amount: 2 }]), 3, 'sum');

eq(f.receiptNumber(123, new Date('2026-09-26')), 'R-2026-000123', 'receipt number');
eq(f.money(1250000), '₦1,250,000', 'money');
eq(f.money(-10000), '−₦10,000', 'negative money');

eq(f.nairaInWords(0), 'Zero naira only', 'zero in words');
eq(f.nairaInWords(5), 'Five naira only', 'five');
eq(f.nairaInWords(115), 'One hundred and fifteen naira only', '115');
eq(f.nairaInWords(250000), 'Two hundred and fifty thousand naira only', '250,000');
eq(f.nairaInWords(1250500), 'One million, two hundred and fifty thousand, five hundred naira only', '1,250,500');
eq(f.nairaInWords(1000050), 'One million and fifty naira only', '1,000,050');
eq(f.nairaInWords(45750), 'Forty-five thousand, seven hundred and fifty naira only', '45,750');

if (bad) process.exit(1);
