import test from 'node:test';import assert from 'node:assert/strict';import {quoteMixedOrder,quoteRun,DEFAULT_RUN} from '../src/lib/workbench-engine.mjs';
const m=[{amount:100,waste:0,price:25}];
test('distinct mixed jobs round plate counts independently, charge fixed order costs once',()=>{
 const x={...DEFAULT_RUN,overhead:5,shipping:4,shippingRevenue:3,fixed:.3,margin:30};
 const jobs=[{hours:8,units:8,quantity:9,materials:m},{hours:2,units:3,quantity:4,materials:m}];
 const r=quoteMixedOrder(x,jobs);
 assert.deepEqual(r.lines.map(l=>l.runs),[2,2]);
 const expected=jobs.reduce((s,j)=>s+quoteRun({...x,...j},j.materials).production,0);
 assert.ok(Math.abs(r.production-expected)<1e-9);assert.ok(Math.abs(r.expenses-expected-9)<1e-9);
 assert.ok(Math.abs(r.fee-(r.gross*.08+.3))<1e-9);assert.ok(r.margin>=30);
 assert.equal(r.quantity,13);assert.ok(r.hours>20);
});
test('one job gives same item quote as single-run engine',()=>{const r=quoteMixedOrder(DEFAULT_RUN,[{hours:8,units:1,quantity:1,materials:m}]);assert.equal(r.lines[0].unit,11.44);assert.equal(r.gross,11.44)});
test('zero production allocates required subtotal by unit quantity; invalid jobs fail',()=>{
 const x={...DEFAULT_RUN,watts:0,machine:0,prep:0,finish:0,fixed:0,fee:0,margin:0,minOrder:10};
 const j={hours:0,units:1,quantity:2,materials:[{amount:0,waste:0,price:0}]};
 const r=quoteMixedOrder(x,[j,{...j,quantity:3}]);assert.equal(r.lines[0].unit,2);assert.equal(r.lines[1].unit,2);
 assert.throws(()=>quoteMixedOrder(x,[{...j,units:0}]));assert.throws(()=>quoteMixedOrder(x,[]));
});
