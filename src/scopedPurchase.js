
import {monthRows,shift,monthDiff,day,today,cardCredit} from './finance';
import {fixedOccurrence} from './cardSchedule';
import {isInstallment,installmentsByMonth,limitInfo} from './limits';
import {billMonths,omitBills} from './purchaseCorrection';
import {linkedSeries,purchaseSituation,personKey} from './cardPurchases.js';
export function resolveScoped(s,row,month){
 const selected=monthRows(s,month).find(x=>x.type==='expense'&&x.card===row.card&&(x.id===row.id||x.source===row.id||x.id===row.source));
 if(!selected)return null;
 const original=selected.generated?selected:s.entries.find(x=>x.id===selected.source)||selected;
 const series=linkedSeries(s,selected);
 return {selected,original,series,month,installment:isInstallment(original),recurring:!!series||selected.cardMode==='recurring'};
}
export function scopedPlan(s,target,scope,asOf=today()){
 const {selected,original,series,month,installment}=target;
 const future=scope==='future',matches=m=>future?m>=month:m===month;
 const credits=new Map();
 let rows=[],indefinite=false;
 if(installment){
   rows=billMonths(original,shift).filter(matches).flatMap(m=>monthRows(s,m,credits).filter(x=>x.source===original.id&&x.card===original.card));
 }else if(series&&future){
   const cutoff=(series.billScopeRules||[]).filter(r=>r.hidden&&r.future).map(r=>r.from).sort()[0];
   const endCandidates=[series.end,series.endDate?.slice(0,7),cutoff].filter(Boolean).sort();
   indefinite=!endCandidates.length&&series.active!==false;
   const known=[month,asOf.slice(0,7),...(s.closed||[]),...Object.keys(s.overrides||{}).filter(k=>k.startsWith(series.id+'-')).map(k=>k.slice(-7)),...(s.statementSnapshots||[]).map(x=>x.month),...s.cards.flatMap(c=>[...Object.keys(c.creditReview?.settled||{}),...Object.keys(c.creditReview?.billReferences||{})]),...s.entries.filter(x=>x.recurringOccurrenceId?.startsWith(series.id+'-')).map(x=>x.first||x.date?.slice(0,7))].filter(m=>/^\d{4}-\d{2}$/.test(m||'')).sort();
   const end=endCandidates.length?shift(endCandidates[0],2):shift(known.at(-1),2);
   // Enumerate bill months, not raw charge months, to preserve closing-date semantics.
   for(let i=0;i<=monthDiff(month,end);i++){
     const m=shift(month,i);
     rows.push(...monthRows(s,m,credits).filter(x=>x.type==='expense'&&(x.generated&&x.source===series.id||x.recurringOccurrenceId?.startsWith(series.id+'-'))));
   }
 }else rows=[selected];
 const unique=new Map(rows.map(x=>[x.id+'|'+x.ref,x]));rows=[...unique.values()];
 const protectedRows=[];
 for(const x of rows){
   const card=s.cards.find(c=>c.id===x.card);
   if(!credits.has(x.card))credits.set(x.card,cardCredit(s,x.card,asOf));
   const situation=purchaseSituation(x,credits.get(x.card),card,asOf);
   if(situation.status==='paid'||situation.item?.reductions?.length||situation.item?.excluded||card?.creditReview?.settled?.[x.ref]||card?.creditReview?.billReferences?.[x.ref]?.some(r=>r.apply)||(s.statementSnapshots||[]).some(r=>r.card===x.card&&r.month===x.ref)||x.generated&&(x.posted===true||x.status==='paid'))protectedRows.push(x);
 }
 return {rows,indefinite,protectedRows,closed:rows.filter(x=>s.closed.includes(x.ref)),total:rows.reduce((n,x)=>n+x.amount,0)};
}
export function scopedPatch(s,target,scope,action,patch,plan){
 const next=JSON.parse(JSON.stringify(s)),{original,series,month,installment}=target;
 if(plan.closed.length||!plan.rows.length)throw Error('Período encerrado ou cobrança ausente.');
 if(installment){
   next.entries=next.entries.map(x=>{
     if(x.id!==original.id)return x;
     const months=plan.rows.map(r=>r.ref);
     if(action==='delete')return omitBills(x,months);
     const edits={...(x.installmentEdits||{})};
     for(const m of months)edits[m]={...edits[m],...patch};
     return {...x,installmentEdits:edits};
   });
 }else if(series){
   // Store a rule on the same template; future generated occurrences retain their IDs.
   // Materialized occurrences are updated independently, never recreated.
   if(scope==='future'){
     next.fixed=next.fixed.map(x=>x.id===series.id?{...x,billScopeRules:[...(x.billScopeRules||[]),{from:month,future:true,...(action==='delete'?{hidden:true}:{patch})}]}:x);
   }else if(target.selected.generated){
     const key=target.selected.id;
     // An exact occurrence rule is independent of prior/future template changes.
     next.fixed=next.fixed.map(x=>x.id===series.id?{...x,billScopeRules:[...(x.billScopeRules||[]),{from:month,occurrence:key,future:false,...(action==='delete'?{hidden:true}:{patch})}]}:x);
   }
   const ids=new Set(plan.rows.filter(x=>!x.generated).map(x=>x.source||x.id));
   next.entries=next.entries.map(x=>ids.has(x.id)?action==='delete'?omitBills(x,[x.first||x.date.slice(0,7)]):{...x,...patch}:x);
 }else if(target.selected.generated){
   const key=target.selected.id;
   next.overrides[key]={...next.overrides[key],...(action==='delete'?{hidden:true}:patch)};
 }else{
   next.entries=next.entries.map(x=>x.id===original.id?action==='delete'?omitBills(x,[month]):{...x,...patch}:x);
 }
 return next;
}
export function scopeLimitWarnings(s,next,plan){
 const before=installmentsByMonth(s),after=installmentsByMonth(next);
 return [...new Set(plan.rows.map(x=>x.ref))].filter(m=>(after[m]||0)>(before[m]||0)&&(!limitInfo(next,m,after).income||limitInfo(next,m,after).total>limitInfo(next,m,after).limit));
}
