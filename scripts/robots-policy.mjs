// Evaluate published robots.txt path policy, not verified bot identity or WAF access.
export const SEARCH_BOTS = ['Googlebot','Bingbot','OAI-SearchBot','Claude-SearchBot','PerplexityBot'];
export const USER_BOTS = ['ChatGPT-User','Claude-User','Perplexity-User'];
export function allowedByRobots(text, agent, pathname='/') {
 const groups=[]; let group=null;
 for(const raw of text.replace(/^\uFEFF/,'').split(/\r?\n/)){
  const line=raw.split('#')[0].trim(), i=line.indexOf(':'); if(i<0)continue;
  const key=line.slice(0,i).trim().toLowerCase(), val=line.slice(i+1).trim();
  if(key==='user-agent'){
   if(!group||group.hasRule){group={agents:[],rules:[],hasRule:false};groups.push(group);}
   if(val)group.agents.push(val.toLowerCase());
  }else if(group&&(key==='allow'||key==='disallow')){
   group.hasRule=true;
   if(val.startsWith('/'))group.rules.push({allow:key==='allow',pattern:val});
  }
 }
 const token=agent.toLowerCase();
 const scored=groups.map(g=>({g,n:Math.max(-1,...g.agents.map(a=>a==='*'?0:token===a?a.length:-1))}));
 const best=Math.max(-1,...scored.map(x=>x.n));
 if(best<0)return true;
 let winner=null;
 for(const {g,n} of scored){
  if(n!==best)continue;
  for(const r of g.rules){
   const pattern=r.pattern, end=pattern.endsWith('$'), stem=end?pattern.slice(0,-1):pattern;
   const re=new RegExp('^'+stem.split('*').map(s=>s.replace(/[|\\{}()[\]^$+?.]/g,'\\$&')).join('.*')+(end?'$':''));
   if(!re.test(pathname))continue;
   const length=stem.replaceAll('*','').length;
   if(!winner||length>winner.length||(length===winner.length&&r.allow))winner={length,allow:r.allow};
  }
 }
 return winner?.allow??true;
}
