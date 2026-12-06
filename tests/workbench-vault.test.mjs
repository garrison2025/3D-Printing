import test from 'node:test';import assert from 'node:assert/strict';import {emptyLibrary,putRecord,sealLibrary,openLibrary} from '../src/assets/workbench-vault.mjs';
test('encrypted library round trip, wrong key and tampered ciphertext rejected',async()=>{
 const pw='test-only-passphrase-2026';const data=putRecord(emptyLibrary(),'projects','example private name',{quantity:2});
 const raw=await sealLibrary(data,pw);assert.ok(!raw.includes('example private name'));assert.deepEqual(await openLibrary(raw,pw),data);
 await assert.rejects(()=>openLibrary(raw,'wrong-long-passphrase'),/Incorrect passphrase/);
 const obj=JSON.parse(raw);obj.cipher=(obj.cipher[0]==='A'?'B':'A')+obj.cipher.slice(1);await assert.rejects(()=>openLibrary(JSON.stringify(obj),pw),/Incorrect passphrase/);
 const another=await sealLibrary(data,pw);assert.notEqual(raw,another);
});
test('profile name replacement and bounded categories',()=>{let d=putRecord(emptyLibrary(),'printers','A',{watts:120});d=putRecord(d,'printers','A',{watts:90});assert.equal(d.printers.length,1);assert.equal(d.printers[0].value.watts,90);assert.throws(()=>putRecord(d,'bad','A',{}));});
