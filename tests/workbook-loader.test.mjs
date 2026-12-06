import test from 'node:test';
import assert from 'node:assert/strict';
import {loadWorkbook} from '../src/assets/workbook-loader.mjs';
const noWait=async()=>{};
test('temporary workbook errors retry before returning the exact bytes',async()=>{
 const bytes=Uint8Array.from([80,75,3,4]);let calls=0;
 const actual=await loadWorkbook({delay:noWait,fetcher:async()=>++calls===1?new Response('',{status:503}):new Response(bytes)});
 assert.equal(calls,2);assert.deepEqual(new Uint8Array(actual),bytes);
});
test('persistent transport failure uses the generated identical fallback',async()=>{
 let calls=0;const backup=new Uint8Array([80,75,3,4]).buffer;
 assert.equal(await loadWorkbook({delay:noWait,fetcher:async()=>{calls++;return new Response('',{status:503})},backup:async()=>backup}),backup);
 assert.equal(calls,3);
});
test('404 is not silently replaced, malformed HTTP 200 reaches workbook validator',async()=>{
 await assert.rejects(()=>loadWorkbook({delay:noWait,fetcher:async()=>new Response('',{status:404}),backup:async()=>{throw Error('should not run')}}),/404/);
 const invalid=await loadWorkbook({delay:noWait,fetcher:async()=>new Response('invalid')});
 assert.equal(new TextDecoder().decode(invalid),'invalid');
});
