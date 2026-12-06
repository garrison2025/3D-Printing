const n=(v,key,min=0,max=1e8)=>{if(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max)throw Error(key+' is outside the supported range.');return v};
export function resinCost(x){
 const model=n(x.model,'Model volume'),support=n(x.support,'Support and extra resin'),bottle=n(x.bottle,'Bottle volume',.01),price=n(x.price,'Bottle price'),wash=n(x.wash,'Washing allocation'),film=n(x.film,'Film allocation'),other=n(x.other,'Other consumables'),power=n(x.watts,'Power')*n(x.hours,'Hours')/1000*n(x.rate,'Electricity rate'),labor=n(x.minutes,'Active minutes')/60*n(x.labor,'Labor rate'),failure=n(x.failure,'Failure probability',0,95)/100;
 const material=(model+support)*price/bottle,attempt=material+wash+film+other+power+labor;
 return {material,power,labor,attempt,total:attempt/(1-failure),failedAllowance:attempt/(1-failure)-attempt,pricePerMl:price/bottle};
}
export function filamentLength(x){
 const diameter=n(x.diameter,'Diameter',.1,10),density=n(x.density,'Density',.1,10),grams=n(x.grams,'Weight'),metres=n(x.metres,'Length'),reserve=n(x.reserve,'Reserve',0,100),gross=n(x.gross,'Gross spool weight'),tare=n(x.tare,'Empty spool weight');
 if(tare>gross)throw Error('Empty spool weight cannot exceed the gross weight.');
 const gramsPerMetre=Math.PI*(diameter/2)**2*density,availableGrams=gross-tare,usableGrams=availableGrams*(1-reserve/100),requiredGrams=metres*gramsPerMetre;
 return {gramsPerMetre,length:grams/gramsPerMetre,weight:requiredGrams,availableGrams,usableMetres:usableGrams/gramsPerMetre,spoolBalance:usableGrams-requiredGrams};
}
export function electricityCost(x){
 const watts=n(x.watts,'Printing power'),hours=n(x.hours,'Hours per job',0,744),rate=n(x.rate,'Tariff'),jobs=n(x.jobs,'Jobs per month',0,10000),idle=n(x.idle,'Standby power'),idleHours=n(x.idleHours,'Standby hours',0,744);
 if(!Number.isInteger(jobs))throw Error('Jobs per month must be a whole number.');
 const runHours=hours*jobs;if(runHours+idleHours>744)throw Error('Printing and standby hours exceed 744 hours for one printer in a 31-day month.');
 const jobKwh=watts/1000*hours,standbyKwh=idle/1000*idleHours,monthlyKwh=jobKwh*jobs+standbyKwh;
 return {jobKwh,jobCost:jobKwh*rate,hourCost:watts/1000*rate,standbyKwh,monthlyKwh,monthlyCost:monthlyKwh*rate,yearlyCost:monthlyKwh*rate*12};
}
