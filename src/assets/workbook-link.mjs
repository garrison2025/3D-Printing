import {getTemplate} from './workbook-loader.mjs';
const selector='a[href="/assets/3d-print-cost-calculator-template.xlsx"]';
let busy=false;
document.addEventListener('click',async e=>{
 const a=e.target.closest?.(selector);
 if(!a||e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
 e.preventDefault();if(busy)return;busy=true;
 let status=document.getElementById('template-download-status');
 if(!status){status=document.createElement('span');status.id='template-download-status';status.setAttribute('role','status');status.className='field-hint';a.insertAdjacentElement('afterend',status)}
 status.textContent=' Preparing Excel file…';
 try{
  const bytes=await getTemplate(),url=URL.createObjectURL(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
  const link=document.createElement('a');link.href=url;link.download='3d-print-cost-calculator-template.xlsx';document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);status.textContent=' Excel download started.';
 }catch(err){status.textContent=' Download unavailable. Retry or open the direct file using your browser’s link menu.'}
 finally{busy=false}
});
