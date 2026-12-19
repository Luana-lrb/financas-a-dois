
import {statusLabel,today,currentMonth,shift,monthDiff,monthRows,day} from './finance.js';
import {invoiceStatus} from './creditAudit.js';
import {fixedOccurrence} from './cardSchedule.js';
import {isInstallment} from './limits.js';
export const validMonth=m=>typeof m==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(m);
export const normalize=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
export const modality=x=>x.cardMode==='recurring'?'recurring':isInstallment(x)?'installment':'single';
export const personKey=x=>['0','1'].includes(String(x.person))?String(x.person):'shared';
export const linkedSeries=(s,x)=>x.generated?s.fixed.find(t=>t.id===x.source):s.fixed.find(t=>x.recurringOccurrenceId&&x.recurringOccurrenceId.startsWith(t.id+'-'));
export const frequencyLabel=n=>({1:'Mensal',2:'Bimestral',3:'Trimestral',6:'Semestral',12:'Anual'})[Number(n)]||'Recorrente';
export function purchaseSituation(x,credit,card,now=today()){
 const item=credit?.items.find(r=>r.id===(x.generated?x.id:x.source||x.id)&&r.month===x.ref);
 const excluded=item?.excluded||'';
 if(x.amount<0)return {status:'review',item,reason:'Crédito ou estorno: confira sua aplicação na auditoria.'};
 if(item&&invoiceStatus(credit,x)==='paid')return {status:'paid',item};
 if(item&&!excluded)return {status:'open',item};
 if(item&&excluded){
   if(excluded.startsWith('Abrangido pelo saldo bancário confirmado')){
     const ref=(card?.creditReview?.billReferences?.[x.ref]||[]).filter(r=>r.apply&&r.date<=now).sort((a,b)=>a.date.localeCompare(b.date)||String(a.at).localeCompare(String(b.at))).at(-1);
     const bill=credit.bills.find(b=>b.month===x.ref);
     if(ref?.amount===0&&(!bill||bill.unpaid===0))return {status:'paid',item,reason:'Saldo da fatura confirmado no banco.'};
   }
   return {status:'review',item,reason:excluded};
 }
 const charge=x.chargeDate||x.purchaseDate||x.originalDate||x.date;
 if(x.status==='forecast'||x.status==='planned'||(modality(x)==='recurring'||x.creditForecast===true)&&x.status!=='paid'&&x.posted!==true||charge>now)return {status:'planned',item};
 return {status:'review',item,reason:'Não há baixa individual verificável no cálculo atual do limite.'};
}
export function collectPurchases(s,month,history,credits,now=today()){
 const end=month>now.slice(0,7)?month:now.slice(0,7);
 const starts=[end,...s.entries.filter(x=>x.type==='expense'&&x.card).map(x=>x.first||x.date?.slice(0,7)),...s.fixed.map(x=>x.start)].filter(validMonth).sort();
 const start=history?starts[0]:month,last=history?end:month;
 const rows=[],seen=new Set(),imports=new Set();
 const cards=new Map(s.cards.map(c=>[c.id,c])),originals=new Map(s.entries.map(x=>[x.id,x]));
 for(let i=0;i<=monthDiff(start,last);i++){
   const m=shift(start,i);
   for(const x of monthRows(s,m,credits)){
     if(x.type!=='expense'||!x.card)continue;
     const source=x.generated?x:originals.get(x.source)||x;
     const charge={...x,originalDate:source.date};
     const key=x.card+'|'+m+'|'+x.id;
     if(seen.has(key))continue;
     seen.add(key);
     const credit=credits.get(x.card),c=cards.get(x.card);
     const situation=purchaseSituation(charge,credit,c,now);
     // Explicitly confirmed duplicates are not part of the filtered amount. Other
     // bank-reference exclusions preserve the original purchase and its uncertainty.
     if(/^(Duplicidade confirmada|Agregado inicial confirmado)/.test(situation.item?.excluded||''))continue;
     const identities=[source.importFingerprint,source.nubankImportKey,...(source.linkedImports||[])].filter(Boolean).map(k=>x.card+'|'+m+'|'+k);
     if(identities.some(k=>imports.has(k)))continue;
     identities.forEach(k=>imports.add(k));
     // O cadastro inicial pode ter apenas a competência e uma data artificial.
     const initial=source.setupImported&&!source.nubankImported&&!source.importFingerprint&&!source.importedObligation;
     const purchaseDate=x.chargeDate||source.purchaseDate||source.originalDate||
       (initial||String(source.id).endsWith('-opening')||x.generated?'':source.date);
     rows.push({key,row:charge,purchaseDate,source,series:linkedSeries(s,charge),mode:modality(charge),classification:personKey(charge),person:personKey({person:x.owner||x.person}),card:c,...situation});
   }
 }
 return rows;
}
export function purchaseRange(f,now=today()){
 const month=now.slice(0,7);
 switch(f.period){
   case 'specific':return [f.from,f.from]
   case 'yesterday':{
     const d=new Date(now+'T00:00:00Z')
     d.setUTCDate(d.getUTCDate()-1)
     const iso=d.toISOString().slice(0,10)
     return [iso,iso]
   }
   case 'today': return [now,now];
   case 'week':
   case 'days30': {
     const start=new Date(now+'T00:00:00Z');
     start.setUTCDate(start.getUTCDate()-(f.period==='week'?6:29));
     return [start.toISOString().slice(0,10),now];
   }
   case 'month': return [month+'-01',day(month,31)];
   case 'previous': {
     const previous=shift(month,-1);
     return [previous+'-01',day(previous,31)];
   }
   case 'custom': return [f.from,f.to];
   default: return null;
 }
}
const byDescription=new Intl.Collator('pt-BR',{sensitivity:'base',numeric:true});
function comparePurchases(a,b,order){
 let diff=0;
 if(order==='description') diff=byDescription.compare(a.row.name,b.row.name);
 if(order==='reverse') diff=byDescription.compare(b.row.name,a.row.name)
 if(order==='category') diff=byDescription.compare(a.row.category||'',b.row.category||'')||byDescription.compare(a.row.name,b.row.name)
 if(order==='high') diff=b.row.amount-a.row.amount;
 if(order==='low') diff=a.row.amount-b.row.amount;
 if(diff) return diff;
 if(Boolean(a.purchaseDate)!==Boolean(b.purchaseDate)) return a.purchaseDate?-1:1;
 const direction=order==='oldest'?1:-1;
 return direction*((a.purchaseDate||'').localeCompare(b.purchaseDate||'')||(a.row.ref||'').localeCompare(b.row.ref||''))||a.key.localeCompare(b.key);
}
export function filterPurchases(rows,f,now=today()){
 f={...filterDefaults,...f}
 if(filterError(f))return []
 const query=normalize(f.search);
 const range=purchaseRange(f,now);
 return rows.filter(x=>
   (!range||x.purchaseDate&&x.purchaseDate>=range[0]&&x.purchaseDate<=range[1])&&
   (!query||normalize(x.row.name+' '+(x.row.notes||'')+' '+(x.row.description||'')).includes(query))&&
   (f.min===''||Math.abs(x.row.amount)>=valueCents(f.min))&&
   (f.max===''||Math.abs(x.row.amount)<=valueCents(f.max))&&
   (f.mode==='all'||x.mode===f.mode)&&
   (f.category==='all'||(x.row.category||'Sem categoria')===f.category)&&
   (f.card==='all'||x.row.card===f.card)&&
   (f.person==='all'||x.person===f.person)&&
   (f.type==='all'||((x.classification||x.person)==='shared'?'shared':'individual')===f.type)&&
   (f.status==='all'||x.status===f.status)).sort((a,b)=>comparePurchases(a,b,f.order));
}
export function recurringCancellation(s,series,cut,now=today()){
 if(!series||!/^\d{4}-\d{2}-\d{2}$/.test(cut)||cut<=now)return {error:'Escolha uma data futura.',end:''};
 const d=new Date(cut+'T12:00:00Z');d.setUTCDate(d.getUTCDate()-1);
 const end=d.toISOString().slice(0,10);
 // Never alter a previously entered closing date to extend the series.
 const proposedEnd=series.endDate&&series.endDate<end?series.endDate:end;
 const proposedMonth=series.end&&series.end<proposedEnd.slice(0,7)?series.end:proposedEnd.slice(0,7);
 const before={...series},after={...series,endDate:proposedEnd,end:proposedMonth};
 const occurrence=m=>fixedOccurrence(s,before,m,{shift,monthDiff,day});
 const changes=m=>{const old=occurrence(m);return old&&!fixedOccurrence(s,after,m,{shift,monthDiff,day})?old:null};
 const checkMonths=new Set();
 for(const m of s.closed||[])for(let i=0;i<=2;i++)checkMonths.add(shift(m,-i));
 for(const [key] of Object.entries(s.overrides||{}))if(key.startsWith(series.id+'-')&&validMonth(key.slice(-7)))checkMonths.add(key.slice(-7));
 for(const r of s.statementSnapshots||[])for(let i=0;i<=2;i++)checkMonths.add(shift(r.month,-i));
 for(const c of s.cards)for(const m of [...Object.keys(c.creditReview?.settled||{}),...Object.keys(c.creditReview?.billReferences||{})])if(validMonth(m))for(let i=0;i<=2;i++)checkMonths.add(shift(m,-i));
 for(const m of checkMonths){
   const x=changes(m);if(!x)continue;
   const c=s.cards.find(t=>t.id===x.card);
   if(x.status==='paid'||x.posted===true||(s.closed||[]).includes(x.ref)||(s.statementSnapshots||[]).some(r=>r.card===x.card&&r.month===x.ref)||c?.creditReview?.settled?.[x.ref]||c?.creditReview?.billReferences?.[x.ref]?.some(r=>r.apply))return {error:'Há uma cobrança confirmada ou fatura encerrada/conciliada após essa data. Revise-a antes de encerrar a série.',end:''};
 }
 const linked=s.entries.filter(x=>x.recurringOccurrenceId?.startsWith(series.id+'-')&&(x.chargeDate||x.date)>=cut&&!x.excludedBillMonths?.includes(x.first||x.date?.slice(0,7)));
 if(linked.length)return {error:'Existem cobranças futuras ajustadas individualmente. Revise ou exclua esses registros antes de encerrar a série.',end:''};
 return {end:proposedEnd,month:proposedMonth,error:''};
}

export const filterDefaults={search:'',period:'all',from:'',to:'',order:'newest',min:'',max:'',person:'all',type:'all',status:'all',category:'all',card:'all',mode:'all',history:false,bill:'',movement:'all',account:'all',method:'all',origin:'all',basis:'default'}
function valueCents(raw){
 const text=String(raw).trim().replace(/\.(?=\d{3}(?:\.|,|$))/g,'')
 if(!/^\d+(?:[,.]\d{1,2})?$/.test(text))return NaN
 const [whole,frac='']=text.split(/[,.]/)
 const n=Number(whole)*100+Number(frac.padEnd(2,'0'))
 return Number.isSafeInteger(n)?n:NaN
}
export function filterError(f){
 if(f.period==='specific'&&!f.from)return 'Escolha a data.'
 if(f.period==='custom'){
   if(!f.from||!f.to)return 'Informe a data inicial e a final.'
   if(f.from>f.to)return 'A data final deve ser igual ou posterior à inicial.'
   if(monthDiff(f.from.slice(0,7),f.to.slice(0,7))>=240)return 'Escolha um período de até 20 anos.'
 }
 if([f.min,f.max].some(x=>x&&!Number.isFinite(valueCents(x))))return 'Informe valores em reais, com até duas casas decimais.'
 if(f.min&&f.max&&valueCents(f.min)>valueCents(f.max))return 'O mínimo deve ser menor ou igual ao máximo.'
 return ''
}
export function entryOrigin(x){
 if(x.incomeSource||x.recurringKind==='income')return 'source'
 if(x.generated||x.recurringOccurrenceId||x.cardMode==='recurring')return 'recurring'
 if(x.importBatch||x.importFingerprint||x.nubankImported||x.setupImported||x.linkedImports?.length)return 'imported'
 return 'manual'
}
export function entryDate(x,basis){
 if(basis==='planned')return x.plannedDate||x.date
 if(basis==='actual')return x.status==='paid'?x.date:''
 return x.date
}
export function filterEntries(rows,options,now=today()){
 const f={...filterDefaults,...options}
 const items=rows.filter(x=>
   (f.movement==='all'||x.type===f.movement)&&
   (f.account==='all'||x.account===f.account||x.destination===f.account)&&
   (f.method==='all'||x.method===f.method)&&
   (f.origin==='all'||entryOrigin(x)===f.origin)&&
   (f.basis!=='actual'||x.status==='paid')
 ).map(row=>({row,key:row.id+'|'+row.ref,purchaseDate:entryDate(row,f.basis),status:statusLabel(row),person:personKey({person:row.owner||row.person}),classification:personKey(row)}))
 return filterPurchases(items,f,now).map(x=>x.row)
}
export function entryPeriod(s,month,current,filters,credits){
 const range=purchaseRange(filters)
 if(!range||filterError(filters))return current
 const start=range[0].slice(0,7),end=range[1].slice(0,7),months=new Set()
 for(let i=0;i<=monthDiff(start,end);i++)months.add(shift(start,i))
 for(const [k,o] of Object.entries(s.overrides||{})){
   if(o.date>=range[0]&&o.date<=range[1]||o.plannedDate>=range[0]&&o.plannedDate<=range[1]){
     if(validMonth(k.slice(-7)))months.add(k.slice(-7))
   }
 }
 for(const e of s.entries){
   if(e.type==='income'&&(e.date>=range[0]&&e.date<=range[1]||e.plannedDate>=range[0]&&e.plannedDate<=range[1]))
     months.add(e.recurringOccurrenceId?.slice(-7)||e.plannedDate?.slice(0,7)||e.date.slice(0,7))
 }
 return [...months].flatMap(m=>m===month?current:monthRows(s,m,credits))
}
export function entryTotals(rows){
 const total=type=>rows.filter(x=>x.type===type).reduce((n,x)=>n+x.amount,0)
 const income=total('income'),expense=total('expense')
 return {income,expense,net:income-expense}
}
