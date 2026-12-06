import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {SOCIAL_BAR_SRC} from '../src/assets/adsterra-social-bar.mjs';
const manifest=JSON.parse(fs.readFileSync('dist/build-manifest.json','utf8'));
const files=fs.readdirSync('dist',{recursive:true}).filter(f=>f.endsWith('.html'));
const expected=manifest.indexable&&process.env.DISABLE_ADSTERRA!=='1';
for(const file of files){
 const html=fs.readFileSync(path.join('dist',file),'utf8');
 const enabled=expected&&file!=='404.html'&&file!==path.join('print-workbench','index.html');
 const tag='<script data-cfasync="false" src="'+SOCIAL_BAR_SRC+'"></script>';
 assert.equal(html.includes(tag),enabled,file);
 if(enabled){assert.ok(html.endsWith(tag+'</template><!-- adsterra-social-bar:end --></body></html>'),file+' placement');assert.equal(html.split(SOCIAL_BAR_SRC).length,2,file+' duplicates');}
}
assert.equal(fs.readFileSync('preview-offline.html','utf8').includes(SOCIAL_BAR_SRC),false);
console.log('Adsterra static placement verified for '+files.length+' HTML files; external ad not executed.');
