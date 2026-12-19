export function incomeMonthDiff(a,b){return (+b.slice(0,4)-+a.slice(0,4))*12+ +b.slice(5,7)- +a.slice(5,7)}
export function incomeDay(m,d){return m+'-'+String(Math.min(Number(d)||1,new Date(+m.slice(0,4),+m.slice(5,7),0).getDate())).padStart(2,'0')}
export function incomeKey(x,m){return (x.legacySalary!==undefined?'salary-'+x.legacySalary:'income-'+x.id)+'-'+m}
export function incomeEffective(x,m){
 let q={...x,...(x.legacyMonths?.[m]||{})};
 for(const r of x.rules||[])if(r.future?m>=r.from:m===r.from)q={...q,...r.patch};
 return q;
}
export function incomeSchedule(x,m){
 const q=incomeEffective(x,m),start=q.startDate||q.start+'-01',end=q.endDate||(q.end?q.end+'-31':'');
 const date=incomeDay(m,q.due);
 const delta=incomeMonthDiff(q.anchor||start.slice(0,7),m);
 if(q.status==='suspended'||q.status==='ended'||!Number.isSafeInteger(q.amount)||q.amount<=0||date<start||end&&date>end||delta<0||delta%Math.max(1,Number(q.frequency)||1)!==0)return null;
 return {...q,date,amount:q.amount};
}
export function migrateIncome(s){
 if(s.incomeSchema===2)return s;
 const c=s.config;
 if(!c)return s;
 s.incomeSources=s.incomeSources||[];
 for(let i=0;i<2;i++){
   const old=c.salaries?.[i]||0;
   const legacyMonths={};
   for(const [m,v] of Object.entries(s.monthConfig||{})){
     const cfg=v;
     if(Array.isArray(cfg.salaries))legacyMonths[m]={amount:m>=cfg.start?Number(cfg.salaries[i]||0):0,due:Number(cfg.salaryDays?.[i]||5),name:'Salário • '+(cfg.names?.[i]||c.names[i]),start:cfg.start,startDate:cfg.start+'-01',anchor:cfg.start};
   }
   const hasHistory=Object.keys(s.overrides||{}).some(k=>k.startsWith('salary-'+i+'-'))||(s.entries||[]).some(x=>x.recurringOccurrenceId?.startsWith('salary-'+i+'-'));
   if(old>0||hasHistory||Object.values(legacyMonths).some(x=>x.amount>0)){
     const source={id:'legacy-salary-'+i,legacySalary:i,name:'Salário • '+c.names[i],person:String(i),category:'Salário',amount:old,due:Number(c.salaryDays?.[i]||5),start:c.start,startDate:c.start+'-01',end:'',endDate:'',frequency:1,account:'',valueKind:'fixed',status:'active',legacyMonths};
     if(!s.incomeSources.some(x=>x.id===source.id))s.incomeSources.push(source);
   }
 }
 for(const x of s.incomeSources){
   x.startDate=x.startDate||x.start+'-01';x.endDate=x.endDate||(x.end?incomeDay(x.end,31):'');x.frequency=Number(x.frequency)||1;x.valueKind=x.valueKind||'fixed';x.status=x.status||'active';
 }
 // Keep historical virtual receipt IDs, including paid/hidden overrides and materialized entries.
 for(const x of s.incomeSources){
   const prefix=incomeKey(x,'').slice(0,-1);
   for(const [k,o] of Object.entries(s.overrides||{})){
     if(k.startsWith(prefix+'-')&&o.status==='paid'&&!o.hidden){
       const m=k.slice(-7),q=incomeSchedule(x,m)||incomeEffective(x,m);
       s.overrides[k]={name:q.name,person:q.person,category:q.category,account:q.account||'',amount:q.amount,date:incomeDay(m,q.due),...o,status:'paid'};
     }
   }
 }
 c.salaries=[0,0];c.salaryDays=[5,5];
 for(const v of Object.values(s.monthConfig||{})){v.salaries=[0,0];v.salaryDays=[5,5];}
 // A partially completed setup may contain unsaved salary amounts. Keep them as draft sources.
 if(s.setupDraft){
   const d=s.setupDraft;d.sources=d.sources||[];
   for(let i=0;i<2;i++){const amount=Number(d.salaries?.[i]||0);const existing=s.incomeSources.find(x=>x.legacySalary===i);if(Array.isArray(d.salaries)&&(existing?(amount!==existing.amount||Number(d.salaryDays?.[i]||5)!==existing.due):amount>0))d.sources.push({id:'draft-salary-'+i,name:existing?'Ajuste de '+existing.name:'Salário • '+c.names[i],amount,person:String(i),category:'Salário',due:Number(d.salaryDays?.[i]||5),account:'',...(existing?{legacyReplacement:existing.id}:{})});}
   delete d.salaries;delete d.salaryDays;
 }
 s.incomeSchema=2;return s;
}
export function incomeRows(s,m){
 const rows=[],closed=s.closed?.includes(m);
 for(const x of s.incomeSources||[]){
   const q=incomeSchedule(x,m),key=incomeKey(x,m),o=s.overrides?.[key]||{};
   const explicit=s.entries.find(e=>!incomeExcluded(e)&&e.type==='income'&&e.recurringOccurrenceId===key);
   const automatic=!closed&&!explicit?s.entries.find(e=>incomeAutoLink(s,e)?.key===key):null;
   const e=explicit||automatic;
   const v=q||incomeEffective(x,m);
   const base={id:key,source:x.id,type:'income',generated:true,incomeSource:true,incomeOccurrence:key,name:v.name,person:v.person,category:v.category,notes:v.notes||"",plannedDate:q?.date||incomeDay(m,v.due),account:v.account||'',amount:v.amount,date:q?.date||incomeDay(m,v.due),status:'pending',plannedAmount:q?.amount??0,forecastAmount:q?.amount??0,ref:m};
   const saved=e||o;
   if(saved.editedPlan&&(e||!o.hidden)){
     rows.push({...base,...saved,source:e?.id||x.id,generated:!e,incomeOccurrence:key,incomeSource:true,forecastAmount:saved.plannedAmount,ref:m});
     continue;
   }
   if(e){
     if(e.status!=='paid'&&!q&&!closed)continue;
     const actual=e.status==='paid'||closed;
     rows.push({...base,...e,...(!actual?{name:base.name,person:base.person,category:base.category,account:base.account,amount:base.amount,date:base.date,status:'pending'}:{}),id:e.id,source:e.id,generated:false,incomeSource:true,incomeOccurrence:key,autoIncomeLink:!!automatic,plannedAmount:q?.amount??e.amount,forecastAmount:closed?e.amount:q?.amount??e.amount,ref:m});
     continue;
   }
   if(o.hidden||!q&&o.status!=='paid')continue;
   if(o.status==='paid'||closed)rows.push({...base,...o,incomeSource:true,incomeOccurrence:key,forecastAmount:closed?(o.amount??base.amount):q?.amount??o.amount??base.amount,ref:m});
   else rows.push({...base,linkedImports:o.linkedImports,ref:m});
 }
 return rows;
}
export function incomeRecurring(s,m){
 if(s.incomeSchema!==2){const c=s.monthConfig?.[m]||s.config;return (m>=c.start?(c.salaries||[]).reduce((a,b)=>a+Number(b||0),0):0)+(s.incomeSources||[]).filter(x=>x.start<=m&&(!x.end||m<=x.end)).reduce((n,x)=>n+Number(x.amount||0),0);}
 return (s.incomeSources||[]).reduce((n,x)=>n+(incomeSchedule(x,m)?.amount||0),0);
}
export function editReceipt(s,row,form,asOf){
 const {plannedAmount,plannedDate,status,category,person,account,notes}=form
 const paid=status==='paid',date=paid?form.date:plannedDate,amount=paid?form.amount:plannedAmount
 const name=form.name.trim(),key=row.incomeOccurrence,month=row.ref||row.date.slice(0,7)
 if(!name||name.length>200||!plannedDate||![amount,plannedAmount].every(n=>Number.isSafeInteger(n)&&n>0))
   throw Error('Confira descrição, datas e valores positivos.')
 if(paid&&(!date||date>asOf||!s.accounts.some(x=>x.id===account)))throw Error('Informe a conta e uma data de recebimento até hoje.')
 if([month,row.date.slice(0,7),plannedDate.slice(0,7),date.slice(0,7)].some(m=>s.closed.includes(m)))
   throw Error('Há mês encerrado. Reabra em Relatórios.')
 const source=key&&s.incomeSources.find(x=>incomeKey(x,month)===key)
 if(key&&!source)throw Error('Confira o vínculo com a fonte de renda.')
 const fields={name,category,person,account,notes}
 const next=source&&form.scope==='future'
   ?incomeChange(s,source.id,month,'future',{...fields,amount:plannedAmount,due:Number(plannedDate.slice(8))})
   :JSON.parse(JSON.stringify(s))
 const patch={...fields,amount,date,status,plannedDate,plannedAmount,editedPlan:true}
 if(!paid&&row.status==='paid'){
   patch.previousReceipt={date:row.date,amount:row.amount,account:row.account||''}
 }
 if(row.generated){
   next.overrides[key]={...next.overrides[key],...patch}
 }else{
   const entry=next.entries.find(x=>x.id===row.id&&x.type==='income')
   if(!entry)throw Error('Atualize os lançamentos antes de editar.')
   Object.assign(entry,patch)
   if(key){
     Object.assign(entry,{recurringOccurrenceId:key,recurringKind:'income'})
     next.overrides[key]={...next.overrides[key],hidden:true}
   }else{
     entry.forecastAmount=plannedAmount
     if(!entry.recurringOccurrenceId)entry.incomeDecision='extra'
   }
 }
 return next
}
export function incomeChange(s,sourceId,month,scope,patch){
 const next=JSON.parse(JSON.stringify(s)),x=next.incomeSources.find(r=>r.id===sourceId);
 if(!x)throw Error('Fonte não encontrada.');
 const affected=m=>scope==='future'?m>=month:m===month;
 // Closed months and already-received occurrences must never be rewritten.
 const relevant=q=>q?['name','person','category','account','amount','date','valueKind'].map(k=>q[k]??''):null;
 const applies=m=>JSON.stringify(relevant(incomeSchedule(x,m)))!==JSON.stringify(relevant(incomeSchedule({...x,rules:[...(x.rules||[]),{from:month,future:scope==='future',patch}]},m)));
 if((s.closed||[]).some(m=>affected(m)&&applies(m)))throw Error('Há meses encerrados no alcance selecionado. Reabra-os em Relatórios.');
 for(const [k,o] of Object.entries(next.overrides||{})){
   if(k===incomeKey(x,k.slice(-7))&&affected(k.slice(-7))&&o.status==='paid'&&!o.hidden){
     const m=k.slice(-7),r=incomeRows(s,m).find(z=>z.id===k);
     if(r){next.overrides[k]={...o,name:r.name,person:r.person,category:r.category,account:r.account,amount:r.amount,date:r.date,status:'paid',plannedAmount:r.plannedAmount};}
   }
 }
 x.rules=[...(x.rules||[]),{from:month,future:scope==='future',patch}];
 return next;
}
export function confirmedIncomeRows(s,actualMonth,asOf){
 const rows=[],seen=new Set();
 const add=x=>{if(x.type==='income'&&!incomeExcluded(x)&&x.status==='paid'&&x.date?.slice(0,7)===actualMonth&&x.date<=asOf&&!seen.has(x.id)){seen.add(x.id);rows.push(x);}};
 for(const x of s.entries||[])add(x);
 for(const [key,o] of Object.entries(s.overrides||{})){
   if(!/^(salary-|income-)/.test(key)||o.hidden||o.status!=='paid')continue;
   const m=key.slice(-7);
   if(!/^\d{4}-\d{2}$/.test(m))continue;
   for(const x of incomeRows(s,m))if(x.id===key)add(x);
 }
 return rows;
}

export const incomeNorm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
export const incomeExcluded=x=>x?.type==='income'&&!!x.incomeDuplicateOf;
export function incomeLink(s,e){
 if(e.type!=='income'||e.incomeDecision==='extra'||incomeExcluded(e))return null;
 const key=e.recurringOccurrenceId;
 if(key&&/^\d{4}-\d{2}$/.test(key.slice(-7))){
   const month=key.slice(-7),source=(s.incomeSources||[]).find(x=>incomeKey(x,month)===key);
   if(source)return {source,month,key};
 }
 return null;
}
export function incomeCandidates(s,e,m=e.date?.slice(0,7)){
 if(!m||e.type!=='income'||incomeExcluded(e)||e.incomeDecision==='extra')return [];
 const n=incomeNorm(e.name);
 return (s.incomeSources||[]).flatMap(x=>{
   const q=incomeSchedule(x,m);if(!q)return [];
   const person=String(e.person??'shared'),samePerson=person===String(q.person),sameName=n===incomeNorm(q.name);
   const salaryNames=['salario','salario '+incomeNorm(s.config.names[Number(q.person)])];
   const alias=incomeNorm(q.category)==='salario'&&incomeNorm(e.category)==='salario'&&samePerson&&salaryNames.includes(n)&&salaryNames.includes(incomeNorm(q.name));
   const nameMatch=sameName||alias;
   if(!nameMatch&&!(samePerson&&e.amount===q.amount&&incomeNorm(e.category)===incomeNorm(q.category)))return [];
   return [{source:x,q,key:incomeKey(x,m),strong:nameMatch&&samePerson}];
 });
}
// Exact, unique pending matches only: use the source in the projection, never rewrite
// the stored record or infer that money was received. Confirmed receipts require review.
export function incomePendingMatch(s,e){
 if(e.type!=='income'||e.status==='paid'||e.recurringOccurrenceId||e.incomeDecision==='extra'||incomeExcluded(e)||!e.date||s.closed?.includes(e.date.slice(0,7)))return null;
 const m=e.date.slice(0,7),matches=incomeCandidates(s,e,m).filter(x=>x.strong);
 if(matches.length!==1)return null;
 const match=matches[0],o=s.overrides?.[match.key];
 const explicit=s.entries.some(r=>!incomeExcluded(r)&&r.recurringOccurrenceId===match.key);
 // An intentional omission must not be undone by an unrelated manual entry.
 if(o?.hidden&&!explicit)return null;
 return {source:match.source,month:m,key:match.key,automatic:true};
}
export function incomeAutoLink(s,e){
 const match=incomePendingMatch(s,e);if(!match)return null;
 const others=s.entries.filter(r=>r.type==='income'&&!incomeExcluded(r)&&r.incomeDecision!=='extra'&&r.date?.slice(0,7)===match.month&&!r.recurringOccurrenceId&&incomeCandidates(s,r,match.month).some(c=>c.strong&&c.key===match.key));
 if(s.overrides?.[match.key]?.status==='paid'||others.some(r=>r.status==='paid')||others.length!==1||s.entries.some(r=>!incomeExcluded(r)&&r.recurringOccurrenceId===match.key))return null;
 return match;
}
export function incomeReviewRows(s,m){
 return s.entries.filter(e=>e.type==='income'&&(e.date?.slice(0,7)===m||e.recurringOccurrenceId?.slice(-7)===m)).map(e=>{
   const link=incomeLink(s,e),auto=incomeAutoLink(s,e),pendingMatch=incomePendingMatch(s,e),candidates=incomeCandidates(s,e,m);
   const q=link?incomeSchedule(link.source,link.month):auto?incomeSchedule(auto.source,auto.month):null;
   const stale=!!q&&['name','amount','category','account','date','person'].some(k=>String(e[k]??'')!==String(q[k]??''));
   return {entry:e,link,auto,pendingMatch,candidates,q,stale};
 }).filter(r=>incomeExcluded(r.entry)||r.entry.incomeDecision!=='extra'&&(!r.link||r.stale&&r.entry.status!=='paid'));
}
export function incomeReviewApply(s,entryId,month,action,sourceId){
 const next=JSON.parse(JSON.stringify(s)),e=next.entries.find(x=>x.id===entryId&&x.type==='income');
 if(!e)throw Error('Receita não encontrada.');
 const prior=incomeLink(next,e),oldKey=e.recurringOccurrenceId;
 if([month,e.date?.slice(0,7),prior?.month,oldKey?.slice(-7)].some(m=>next.closed.includes(m)))throw Error('Reabra os meses encerrados antes de corrigir.');
 if(action==='restore'){delete e.incomeDuplicateOf;delete e.incomePriorOccurrence;return next;}
 if(action==='extra'){
   if(oldKey)throw Error('Esta receita já tem vínculo histórico. Revise o vínculo antes de classificá-la como extra.');
   delete e.incomeDuplicateOf;e.incomeDecision='extra';return next;
 }
 const source=next.incomeSources.find(x=>x.id===sourceId),q=source&&incomeSchedule(source,month);
 if(!q)throw Error('Selecione uma fonte vigente nesta competência.');
 const key=incomeKey(source,month),o=next.overrides[key]||{};
 const existing=next.entries.find(x=>x.id!==e.id&&x.type==='income'&&!incomeExcluded(x)&&x.recurringOccurrenceId===key);
 const confirmed=existing?.status==='paid'||o.status==='paid'&&!o.hidden;
 if(action==='duplicate'){
   if(e.status==='paid'&&!confirmed)throw Error('Para excluir um recebimento confirmado, é necessário haver outro recebimento confirmado nesta fonte e competência.');
   if(e.recurringOccurrenceId===key)throw Error('Este é o próprio recebimento vinculado. Selecione o registro excedente.');
   e.incomeDuplicateOf=key;return next;
 }
 if(oldKey&&oldKey!==key)throw Error('O registro já possui vínculo com outra competência ou fonte. Preserve o vínculo original.');
 if(existing){
   if(existing.status==='paid'||e.status!=='paid')throw Error('Já existe um lançamento vinculado. Confira qual registro é o duplicado.');
   // A confirmed receipt may replace a pending representation only after explicit linking.
   existing.incomeDuplicateOf=key;existing.incomePriorOccurrence=existing.recurringOccurrenceId;delete existing.recurringOccurrenceId;
 }
 if(confirmed)throw Error('Já existe um recebimento confirmado. Revise os dois registros antes de marcar duplicidade.');
 e.recurringOccurrenceId=key;e.recurringKind='income';delete e.incomeDecision;delete e.incomeDuplicateOf;
 if(e.status!=='paid')Object.assign(e,{name:q.name,amount:q.amount,category:q.category,person:q.person,account:q.account||'',date:q.date});
 next.overrides[key]={...o,hidden:true};
 return next;
}
