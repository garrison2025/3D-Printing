/** Public probes only, no claim that a spoofed UA is a verified bot. */
import {resolveMx} from 'node:dns/promises';
import fs from 'node:fs';
import {SEARCH_BOTS,USER_BOTS,allowedByRobots} from './robots-policy.mjs';
const origin='https://3dprintcostcalculator.org',aliases=['https://www.3dprintcostcalculator.org','https://3d-printing-1r7.pages.dev'];
const rows=[];
const add=(item,status,evidence)=>rows.push({item,status,evidence});
async function req(url,options={}){return fetch(url,{redirect:'manual',signal:AbortSignal.timeout(16000),...options})}
for(const alias of aliases)for(const path of ['/','/filament-cost-calculator/?redirect_probe=1']){
 try{const r=await req(alias+path),location=r.headers.get('location'),expected=origin+path;
 const target=location?new URL(location,alias+path).href:'';
 add('Redirect '+alias+path,[301,308].includes(r.status)&&target===expected?'PASS':'OPEN',r.status+' '+(target||'(no Location)')+'; expected '+expected);
 }catch(e){add('Redirect '+alias+path,'OPEN',e.message)}
}
const routePaths=['/','/resin-print-cost-calculator/','/filament-length-calculator/','/3d-printing-electricity-cost-calculator/','/calculation-methodology/'];
let robots='';try{const r=await req(origin+'/robots.txt');robots=await r.text();add('robots.txt',r.status===200?'PASS':'OPEN','HTTP '+r.status)}catch(e){add('robots.txt','OPEN',e.message)}
for(const agent of [...SEARCH_BOTS,...USER_BOTS]){
 for(const path of routePaths){
  try{const r=await req(origin+path,{headers:{'User-Agent':agent}}),html=await r.text();
   const matches=html.includes('href="'+origin+path+'"')&&html.includes('content="index,follow"')&&!/noindex/i.test(r.headers.get('x-robots-tag')||'');
   add(agent+' '+path,r.status===200&&matches&&robots&&allowedByRobots(robots,agent,path)?'PASS':'OPEN','HTTP '+r.status+'; canonical/index markers '+matches+'; robots '+Boolean(robots&&allowedByRobots(robots,agent,path)));
  }catch(e){add(agent+' '+path,'OPEN',e.message)}
 }
}
try{const mx=await resolveMx(new URL(origin).hostname);add('Public mail routing',mx.some(x=>x.exchange&&x.exchange!=='.')?'PASS':'OPEN',JSON.stringify(mx)+'; MX alone does not prove mailbox receipt')}catch(e){add('Public mail routing','OPEN',e.message)}
const report=['# External account readiness (public read-only probes)','Synthetic User-Agent requests are not genuine verified crawls. Search Console, AI citations, email receipt and ad revenue need account evidence.','',...rows.map(x=>x.status+' — '+x.item+' — '+x.evidence)].join('\n');
console.log(report);if(process.env.GITHUB_STEP_SUMMARY)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,report+'\n');
