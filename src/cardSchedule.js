export function billForDate(date,card,shift){
 const m=date.slice(0,7);
 if(!card)return m;
 return shift(m,(Number(date.slice(8))>Number(card.close||25)?1:0)+(Number(card.due||10)<=Number(card.close||25)?1:0));
}
export function fixedOccurrence(s,x,m,{shift,monthDiff,day}){
 const version=x.history?.find(v=>m<=v.through)
 if(version)x={...version.series,billScopeRules:x.billScopeRules}
 const delta=monthDiff(x.start,m);
 if(delta<0||delta%Number(x.frequency||1)!==0||(x.end&&m>x.end)||x.active===false)return null;
 const key=x.id+'-'+m,o=s.overrides?.[key]||{};
 if(o.hidden)return null;
 if(!x.card&&o.status!=='paid'){
   for(const rule of x.directRules||[])if(m>=rule.from)x={...x,...rule.patch}
 }
 const card=s.cards.find(c=>c.id===(o.card??x.card));
 const chargeDate=o.chargeDate||(x.billingSchedule!=='charge'&&o.date)||day(m,x.due);
 if(x.pauseFrom&&chargeDate>=x.pauseFrom&&(!x.resumeOn||chargeDate<x.resumeOn))return null;
 if(x.startDate&&chargeDate<x.startDate||x.endDate&&chargeDate>x.endDate)return null;
 const first=x.firstBill&&m===x.start?x.firstBill:null;
 const bill=card?(o.billMonth||first||(x.billingSchedule==='charge'?billForDate(chargeDate,card,shift):m)):m;
 const {history,directRules,...fields}=x;
 const result={...fields,id:key,source:x.id,type:'expense',status:'pending',generated:true,person:x.person??'shared',...o,card:card?.id||o.card||x.card||'',chargeDate,ref:bill,date:card?day(bill,card.due):(o.date||chargeDate),first:bill,parts:1,originalParts:1,cardMode:card?'recurring':undefined,recurringKind:'expense'};
 for(const rule of x.billScopeRules||[]){
   if(rule.future?bill>=rule.from:bill===rule.from&&(!rule.occurrence||key===rule.occurrence)){
     if(rule.hidden)return null;
     Object.assign(result,rule.patch||{});
   }
 }
 return result;
}
// A mesma identidade importada pode vir do extrato, da fatura ou de uma restauração.
// Sem identificador comum, semelhança de valor ou descrição só gera aviso.
export function uniqueCardEntries(entries,onRepeat=()=>{}){
 const ids=new Set(), keys=new Set()
 return entries.filter(x=>{
   if(!x.card || !['expense','payment'].includes(x.type))return true
   if(x.hidden)return false
   const tags=[x.importFingerprint,x.nubankImportKey,...(x.linkedImports||[])].filter(Boolean)
     .map(k=>JSON.stringify([x.card,x.type,k]))
   if(x.recurringOccurrenceId)tags.push(JSON.stringify([x.card,'occurrence',x.recurringOccurrenceId]))
   if(ids.has(x.id)||tags.some(k=>keys.has(k))){onRepeat(x);return false}
   ids.add(x.id)
   tags.forEach(k=>keys.add(k))
   return true
 })
}

export function installmentCents(x,month,index,count){
 const base=Math.trunc(x.amount/count)
 return x.installmentEdits?.[month]?.amount ?? x.installmentActuals?.[month] ??
   (index===count-1?x.amount-base*(count-1):base)
}

export function reviseFixed(s,old,updated,asOf,calendar){
 const {history=[],...series}=old
 const month=asOf.slice(0,7)
 const current=fixedOccurrence(s,old,month,calendar)
 const proposed=fixedOccurrence(s,updated,month,calendar)
 const preserve=[current,proposed].some(x=>x&&(x.chargeDate<=asOf||x.status==='paid'||x.posted||s.closed.includes(x.ref)))
 const through=preserve?month:calendar.shift(month,-1)
 const versions=history.slice()
 if(through>=old.start&&(!versions.length||through>versions.at(-1).through))versions.push({through,series})
 return {...updated,history:versions}
}

export function changeDirectSeries(s,row){
 const key=row.recurringOccurrenceId||row.id
 const series=s.fixed.find(x=>x.id===key.slice(0,-8))
 if(!series||series.card)return
 const {amount,name,notes,category,person,method,account}=row
 const patch={amount,name,notes,category,person,method,account,due:Number(row.date.slice(8))}
 series.directRules=[...(series.directRules||[]),{from:key.slice(-7),patch}]
}
