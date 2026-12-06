import test from 'node:test';import assert from 'node:assert/strict';
import {quoteRun,DEFAULT_RUN,parseGcode,parseSliceInfo,gramsFromLength,meshStats,estimatedMeshGrams,readZipEntry,parse3mf} from '../src/lib/workbench-engine.mjs';
const rows=[{amount:100,waste:0,price:25}];
test('baseline matches existing cent-safe quote',()=>{const r=quoteRun(DEFAULT_RUN,rows);assert.equal(r.unit,11.44);assert.ok(Math.abs(r.production-6.7871578947)<1e-9);assert.ok(r.margin>=30)});
test('final underfilled run and failure loss are explicit',()=>{const base={...DEFAULT_RUN,units:8,quantity:9,fail:20,loss:50};const full=quoteRun(base,rows),average=quoteRun({...base,allocation:'average'},rows);assert.equal(full.runCount,2);assert.equal(average.runCount,9/8);assert.ok(full.production>average.production);assert.ok(Math.abs(full.expectedRun/full.attempt-1.125)<1e-10)});
test('multi-material or resin rows, no double count, optional actual profit',()=>{const r=quoteRun({...DEFAULT_RUN,actualPrice:1},[{amount:100,waste:10,price:20},{amount:50,waste:0,price:40}]);assert.equal(r.material,4.2);assert.ok(r.actualProfit<0);assert.throws(()=>quoteRun({...DEFAULT_RUN,margin:92},rows));assert.throws(()=>quoteRun({...DEFAULT_RUN,quantity:1.2},rows))});
test('normal time, tool grams and total never summed twice',()=>{const g=parseGcode('; filament used [g] = 10, 20\n; total filament used [g] = 30\n; estimated printing time (normal mode) = 1h 2m 3s\n; estimated printing time (silent mode) = 9h');assert.deepEqual(g.grams,[10,20]);assert.equal(g.seconds,3723);assert.equal(parseGcode('G1 E100').seconds,null)});
test('Cura length is not represented as measured grams',()=>{const g=parseGcode(';TIME:3600\n;Filament used: 2.5m');assert.equal(g.seconds,3600);assert.equal(g.grams,null);assert.deepEqual(g.metres,[2.5]);assert.ok(Math.abs(gramsFromLength(2.5,1.75,1.24)-7.456)<.01)});
const xml='<config><plate><metadata key="index" value="1"/><metadata key="prediction" value="3600"/><filament id="1" used_g="5.5"/><filament id="2" used_g="2.5"/></plate></config>';
test('3MF sliced plate metadata parses multiple materials',()=>{const p=parseSliceInfo(xml);assert.deepEqual(p[0].grams,[5.5,2.5]);assert.equal(p[0].seconds,3600);assert.equal(parseSliceInfo('<config/>').length,0)});
test('bounded ZIP parser rejects truncated bytes',async()=>{await assert.rejects(()=>readZipEntry(new ArrayBuffer(30),'Metadata/slice_info.config'),/ZIP/);await assert.rejects(()=>parse3mf(new ArrayBuffer(10)))});
test('closed tetrahedron volume and mass; open mesh refuses estimate',()=>{const a=[0,0,0],b=[10,0,0],c=[0,10,0],d=[0,0,10],t=[[...a,...c,...b],[...a,...b,...d],[...a,...d,...c],[...b,...c,...d]];const m=meshStats(t);assert.equal(m.closed,true);assert.ok(Math.abs(m.volumeMm3-1000/6)<1e-9);assert.ok(Math.abs(estimatedMeshGrams(m,1.2,100,0)-.2)<1e-9);const open=meshStats(t.slice(0,3));assert.equal(open.volumeMm3,null);assert.throws(()=>estimatedMeshGrams(open,1.2,50,0))});


import {deflateRawSync} from 'node:zlib';
import {parseSTL} from '../src/lib/workbench-engine.mjs';
function zipped(name,content,method){
 const path=Buffer.from(name),raw=Buffer.from(content),data=method===8?deflateRawSync(raw):raw;
 const local=Buffer.alloc(30);local.writeUInt32LE(0x04034b50);local.writeUInt16LE(20,4);local.writeUInt16LE(method,8);local.writeUInt32LE(data.length,18);local.writeUInt32LE(raw.length,22);local.writeUInt16LE(path.length,26);
 const directory=Buffer.alloc(46);directory.writeUInt32LE(0x02014b50);directory.writeUInt16LE(20,6);directory.writeUInt16LE(method,10);directory.writeUInt32LE(data.length,20);directory.writeUInt32LE(raw.length,24);directory.writeUInt16LE(path.length,28);
 const end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(1,8);end.writeUInt16LE(1,10);end.writeUInt32LE(directory.length+path.length,12);end.writeUInt32LE(local.length+path.length+data.length,16);
 const buf=Buffer.concat([local,path,data,directory,path,end]);return buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength);
}
test('complete stored and deflate 3MF archive fixtures',async()=>{
 for(const method of [0,8]){const p=await parse3mf(zipped('Metadata/slice_info.config',xml,method));assert.equal(p.length,1);assert.deepEqual(p[0].grams,[5.5,2.5])}
 await assert.rejects(()=>parse3mf(zipped('Metadata/other.config',xml,0)),/No supported sliced metadata/);
});
test('actual binary and ASCII STL fixture geometry agree',()=>{
 const points=[[0,0,0,0,10,0,10,0,0],[0,0,0,10,0,0,0,0,10],[0,0,0,0,0,10,0,10,0],[10,0,0,0,10,0,0,0,10]];
 const buf=new ArrayBuffer(84+50*4),view=new DataView(buf);view.setUint32(80,4,true);
 for(const [i,t] of points.entries())for(const [j,n] of t.entries())view.setFloat32(84+i*50+12+j*4,n,true);
 const ascii='solid tetra\n'+points.map(t=>'facet normal 0 0 0\nouter loop\n'+[0,3,6].map(i=>'vertex '+t.slice(i,i+3).join(' ')).join('\n')+'\nendloop\nendfacet').join('\n')+'\nendsolid tetra';
 const a=parseSTL(buf),b=parseSTL(new TextEncoder().encode(ascii).buffer);
 assert.equal(a.closed,true);assert.equal(b.closed,true);assert.equal(a.volumeMm3,b.volumeMm3);assert.deepEqual(a.dimensions,[10,10,10]);
});


test('real-world published metadata excerpts: Prusa and Cura including multiple tools',()=>{
 const prusa=parseGcode('; filament used [g] = 1.76, 0.00, 0.00, 0.00, 0.00\n; total filament used [g] = 1.76\n; estimated printing time (normal mode) = 17m 27s\n; estimated printing time (silent mode) = 17m 28s');
 assert.equal(prusa.seconds,1047);assert.equal(prusa.grams.reduce((a,b)=>a+b,0),1.76);
 // Published Cura issue #21370, header values only.
 const cura=parseGcode(';TIME:546\n;Filament used: 2.45993m');assert.equal(cura.seconds,546);assert.deepEqual(cura.metres,[2.45993]);
 const dual=parseGcode(';TIME:2486\n;Filament used: 2.17575m, 0m');assert.deepEqual(dual.metres,[2.17575,0]);
 assert.throws(()=>parseGcode('GCDE\0binary'),/Binary G-code/);
});
