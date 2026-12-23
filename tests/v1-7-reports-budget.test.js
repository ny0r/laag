import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const app = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));

test('V1.7 offers a print-ready trip report with itinerary, budget, expenses and settlements', () => {
  const start=app.indexOf('function exportTripReport()');
  const end=app.indexOf('\nfunction renderExpenses()',start);
  assert.ok(start>=0 && end>start,'Trip report export function must exist before expense rendering.');
  const report=app.slice(start,end);
  for (const fragment of [
    "window.open('','_blank'",
    'popup.document.write(html)',
    'popup.print()',
    'id="printReport"',
    'Spending by category',
    'Trip itinerary',
    'Expense ledger',
    'Member balances',
    'Repayment history',
    'Reservations',
    'Save as PDF'
  ]) assert.ok(report.includes(fragment),'Missing report export feature: '+fragment);
  assert.ok(report.includes('esc(tripName)'),'Trip names must be HTML-escaped in reports.');
  assert.ok(report.includes('esc(item.title)'),'Itinerary fields must be HTML-escaped in reports.');
  assert.ok(report.includes('esc(expense.title)'),'Expense fields must be HTML-escaped in reports.');
  assert.ok(report.includes('@page{size:A4'),'Report should include a print-friendly A4 layout.');
});

test('V1.7 budget dashboard uses current trip data and exposes accessible usage', () => {
  const start=app.indexOf('function renderExpenses()');
  const end=app.indexOf('\nfunction ',start+1);
  const expenseView=app.slice(start,end);
  for (const fragment of [
    'const budgetDashboard=',
    'budget-dashboard',
    'Spending by category',
    'Member contributions',
    'role="progressbar"',
    'aria-valuenow=',
    'data-action="export-report"',
    'const categoryTotals=',
    'getBalances()'
  ]) assert.ok(expenseView.includes(fragment),'Missing budget dashboard feature: '+fragment);
  assert.ok(app.includes("if(action==='export-report')exportTripReport();"));
  assert.ok(app.includes('data-action="export-report"'));
});

test('V1.7 remains dependency-free and keeps package metadata synchronized', () => {
  assert.ok(['1.7.0','1.8.0','1.9.0','2.0.0','2.1.0','2.2.0'].includes(pkg.version),'V1.7 functionality remains in the V1.9 package.');
  assert.equal(pkg.dependencies,undefined,'No runtime PDF or chart dependency should be introduced.');
  assert.ok(pkg.scripts['test:security'].includes('tests/v1-7-reports-budget.test.js'));
});
