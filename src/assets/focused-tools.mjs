import {resinCost,filamentLength,electricityCost} from './focused-calculations.mjs';
const methods={resin:resinCost,filament:filamentLength,electricity:electricityCost};
for(const root of document.querySelectorAll('[data-focused]')){
 const form=root.querySelector('form'),error=root.querySelector('[data-error]'),outputs=[...root.querySelectorAll('[data-result]')];
 const update=()=>{
  try{
   const x=Object.fromEntries([...form.querySelectorAll('input')].map(el=>[el.name,el.valueAsNumber])),result=methods[root.dataset.focused](x);
   for(const el of outputs){const value=result[el.dataset.result],unit=el.dataset.unit;el.textContent=unit==='$'?'$'+value.toFixed(value>0&&value<.01?4:2):value.toFixed(2)+' '+unit}
   error.textContent='';
  }catch(e){for(const el of outputs)el.textContent='—';error.textContent=e.message}
 };
 form.addEventListener('input',update);form.addEventListener('submit',e=>e.preventDefault());
 root.querySelector('[data-reset]').addEventListener('click',()=>{form.reset();update()});update();
}
