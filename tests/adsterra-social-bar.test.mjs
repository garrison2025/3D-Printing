import test from 'node:test';
import assert from 'node:assert/strict';
import {socialBarMarkup} from '../scripts/adsterra-markup.mjs';
import {shouldLoadAd,SOCIAL_BAR_SRC,AD_ORIGIN,AD_CONSENT_KEY,installSocialBar} from '../src/assets/adsterra-social-bar.mjs';
const options={live:true,route:'/',lang:'en'};
test('exact supplied Adsterra snippet uses a controlled automatic loader',()=>{
 const html=socialBarMarkup(options);
 assert.ok(html.includes('<template id="adsterra-social-bar-template"><script data-cfasync="false" src="'+SOCIAL_BAR_SRC+'"></script></template>'));
 assert.equal(html.split(SOCIAL_BAR_SRC).length,2);
 assert.match(html,/<details hidden id="ad-preferences"/);assert.doesNotMatch(html,/<details[^>]*\bopen(?:\s|>)/);assert.match(html,/data-ad-allow/);assert.match(html,/data-ad-deny/);
 assert.equal(SOCIAL_BAR_SRC,"https://bauval.org/14/e662b99b6840f9b7302e06fcccd2d17c");
});
test('no ad markup on staging, 404 or emergency-disabled builds',()=>{
 for(const x of [{live:false},{route:'/404/'},{disabled:true}])assert.equal(socialBarMarkup({...options,...x}),'');
});
test('automatically load on official origin, honoring prior opt-out and GPC',()=>{
 for(const origin of ['https://3d-printing-1r7.pages.dev','http://localhost:4173','https://foo.3d-printing-1r7.pages.dev','null'])assert.equal(shouldLoadAd(origin,'allow'),false);
 for(const choice of [null,'allow','unknown'])assert.equal(shouldLoadAd(AD_ORIGIN,choice),true);
 assert.equal(shouldLoadAd(AD_ORIGIN,'deny'),false);
 for(const choice of [null,'allow','deny'])assert.equal(shouldLoadAd(AD_ORIGIN,choice,true),false);
});
test('mocked DOM proves default auto-load, no duplicate script, and reload on opt-out',()=>{
 const listeners={},store=new Map(),inserted=[];let reloads=0;
 const button=(key)=>({addEventListener:(_,fn)=>{listeners[key]=fn}});
 const allow=button('allow'),deny=button('deny'),status={};
 const box={hidden:true,querySelector:s=>s.includes('allow')?allow:s.includes('deny')?deny:status};
 const original={getAttribute:()=>SOCIAL_BAR_SRC};
 const template={content:{querySelector:()=>original}};
 const doc={documentElement:{lang:'en'},getElementById:id=>id==='ad-preferences'?box:id==='adsterra-social-bar-template'?template:inserted.find(x=>x.id===id),createElement:()=>({setAttribute(k,v){this[k]=v}}),body:{appendChild:s=>inserted.push(s)}};
 const win={location:{origin:AD_ORIGIN,reload:()=>reloads++},localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)}};
 installSocialBar(doc,win);assert.equal(inserted.length,1);assert.equal(box.hidden,false);
 listeners.allow();listeners.allow();assert.equal(inserted.length,1);assert.equal(inserted[0].src,SOCIAL_BAR_SRC);assert.equal(inserted[0]['data-cfasync'],'false');assert.equal(store.get(AD_CONSENT_KEY),'allow');
 listeners.deny();assert.equal(store.get(AD_CONSENT_KEY),'deny');assert.equal(reloads,1);
 inserted.length=0;installSocialBar(doc,win);assert.equal(inserted.length,0,'stored opt-out must persist');
 store.delete(AD_CONSENT_KEY);win.navigator={globalPrivacyControl:true};installSocialBar(doc,win);assert.equal(inserted.length,0,'GPC must suppress automatic loading');
 listeners.allow();assert.equal(inserted.length,0,'GPC remains respected');
});
