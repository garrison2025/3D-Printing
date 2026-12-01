import {SOCIAL_BAR_SRC} from '../src/assets/adsterra-social-bar.mjs';
export function socialBarMarkup({live,route,lang,disabled=false}){
 if(!live||route==='/404/'||disabled)return '';
 const es=lang==='es';
 return `<!-- adsterra-social-bar:start --><section hidden id="ad-preferences" class="container" aria-label="${es?'Preferencias de anuncios':'Advertising preferences'}" style="padding-block:12px 20px;font-size:14px"><p>${es?'Los anuncios opcionales de Adsterra pueden usar cookies y acceder a datos del navegador. La calculadora funciona sin anuncios.':'Optional Adsterra ads may use cookies and access browser data. The calculator works without ads.'} <a href="/privacy/">${es?'Privacidad (English)':'Privacy policy'}</a></p><p><button type="button" data-ad-allow>${es?'Permitir anuncios':'Allow ads'}</button> <button type="button" data-ad-deny>${es?'Rechazar anuncios':'Decline ads'}</button> <span role="status" data-ad-status></span></p></section><script type="module" src="/assets/adsterra-social-bar.mjs"></script><template id="adsterra-social-bar-template"><script data-cfasync="false" src="${SOCIAL_BAR_SRC}"></script></template><!-- adsterra-social-bar:end -->`;
}
