const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('profit-advisor.js','utf8');
const start = source.indexOf('function snapshot(){');
const end = source.indexOf('\nfunction cheapestDelivery()',start);
assert(start >= 0 && end > start);
const values = {qty:1, materialPack:1000, materialPackCost:20, materialUsed:100, ppPrintTimeHours:2, ppPrintTimeMinutes:0};
const context = {
  num: id => values[id] || 0,
  $: id => ({value: values[id] || 0}),
  printerData: () => ({watts:0,lifetime:0,price:0}),
  document: {getElementById: () => null},
  window: {PrintProfitPricing:{fromControls:()=>0}}
};
vm.createContext(context);
vm.runInContext(source.slice(start,end)+'\nresult=snapshot();',context);
assert.equal(context.result.base,2);
assert.equal(context.result.breakEven,2);
assert(Math.abs(context.result.target30 - 2/0.7) < 1e-10);
assert(source.includes("batchView?'batch':'print'"));
assert(source.includes('material usage, material cost or print time is missing'));
console.log('Advisor single-price inputs and warning checks passed.');

