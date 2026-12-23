import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const app=await readFile(new URL('../index.html',import.meta.url),'utf8');
const pkg=JSON.parse(await readFile(new URL('../package.json',import.meta.url),'utf8'));

test('V1.8 calculates cent-accurate repayment suggestions without writing settlements',()=>{
  const start=app.indexOf('function getSettlementSuggestions()');
  const end=app.indexOf('\nfunction renderSettlementSuggestions()',start);
  assert.ok(start>=0&&end>start,'Settlement suggestion algorithm must exist.');
  const fn=app.slice(start,end);
  for(const fragment of ['Math.round(Number(value||0)*100)','const debtors=','const creditors=','Math.min(debtors[d].amount,creditors[c].amount)','return out;']) {
    assert.ok(fn.includes(fragment),'Missing calculation detail: '+fragment);
  }
  assert.ok(app.includes('openSettlementModal(null,{from_user_id,to_user_id,amount:Number(amount)})'),'Suggestions must prefill rather than auto-save.');
});

test('V1.8 protects CSV export against spreadsheet formula injection',()=>{
  const start=app.indexOf('function exportExpensesCsv()');
  const end=app.indexOf('\nfunction ',start+1);
  assert.ok(start>=0&&end>start,'CSV export function must exist.');
  const fn=app.slice(start,end);
  for(const fragment of ['trimStart()','[\'=\',\'+\',\'-\',\'@\'].some(prefix=>normalized.startsWith(prefix))','safe.replace','text/csv;charset=utf-8;','expense_date||\'\'','memberName(e.paid_by_user_id)','link.download=name+\'-expenses.csv\'']) {
    assert.ok(fn.includes(fragment),'Missing CSV safety/export detail: '+fragment);
  }
  const expensesStart=app.indexOf('function renderExpenses()');
  const expensesEnd=app.indexOf('\nfunction ',expensesStart+1);
  const expensesView=app.slice(expensesStart,expensesEnd);
  const itineraryStart=app.indexOf('function renderItinerary()');
  const itineraryEnd=app.indexOf('\nfunction ',itineraryStart+1);
  const itineraryView=app.slice(itineraryStart,itineraryEnd);
  assert.ok(expensesView.includes('data-action="export-csv"'),'CSV control belongs in Shared Expenses.');
  assert.ok(!itineraryView.includes('data-action="export-csv"'),'Expense CSV control must not appear in Itinerary.');
  assert.ok(app.includes("if(action==='export-csv')exportExpensesCsv();"));
});

test('V1.8 package metadata remains dependency-free and synchronized',()=>{
  assert.ok(['1.8.0','1.9.0','2.0.0','2.1.0','2.2.0'].includes(pkg.version),'V1.8 functionality remains in the V1.9 package.');
  assert.equal(pkg.dependencies,undefined);
  assert.ok(pkg.scripts['test:security'].includes('tests/v1-8-settlement-export.test.js'));
});
