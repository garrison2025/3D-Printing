export const SOCIAL_BAR_SRC="https://bauval.org/14/e662b99b6840f9b7302e06fcccd2d17c";
export const AD_ORIGIN='https://3dprintcostcalculator.org';
export const AD_CONSENT_KEY='printcost.studio.ad-consent.v1';
export const shouldLoadAd=(origin,choice)=>origin===AD_ORIGIN&&choice==='allow';
export function installSocialBar(doc,win){
 const box=doc.getElementById('ad-preferences');
 const template=doc.getElementById('adsterra-social-bar-template');
 if(!box||!template||win.location.origin!==AD_ORIGIN)return;
 const allow=box.querySelector('[data-ad-allow]'),deny=box.querySelector('[data-ad-deny]'),status=box.querySelector('[data-ad-status]');
 const read=()=>{try{return win.localStorage.getItem(AD_CONSENT_KEY)}catch{return null}};
 const store=choice=>{try{win.localStorage.setItem(AD_CONSENT_KEY,choice)}catch{}};
 let choice=read();
 const spanish=doc.documentElement.lang==='es';
 const render=()=>{status.textContent=choice==='allow'?(spanish?'Permitidos':'Allowed'):choice==='deny'?(spanish?'Rechazados':'Declined'):(spanish?'Sin decidir':'Not selected');allow.disabled=choice==='allow';deny.disabled=choice==='deny'};
 function load(){
  if(!shouldLoadAd(win.location.origin,choice)||doc.getElementById('adsterra-social-bar-active'))return;
  const original=template.content.querySelector('script');
  if(!original||original.getAttribute('src')!==SOCIAL_BAR_SRC)return;
  const script=doc.createElement('script');script.id='adsterra-social-bar-active';
  script.setAttribute('data-cfasync','false');script.src=SOCIAL_BAR_SRC;
  doc.body.appendChild(script);
 }
 allow.addEventListener('click',()=>{choice='allow';store(choice);render();load()});
 deny.addEventListener('click',()=>{const loaded=!!doc.getElementById('adsterra-social-bar-active');choice='deny';store(choice);render();if(loaded)win.location.reload()});
 box.hidden=false;render();load();
}
if(typeof document!=='undefined'&&typeof window!=='undefined')installSocialBar(document,window);
