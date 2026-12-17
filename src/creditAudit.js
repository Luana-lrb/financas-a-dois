import {uniqueCardEntries,installmentCents,billForDate} from './cardSchedule.js';

// A alocação parcial serve para o limite, não comprova a quitação de uma compra.
export function invoiceStatus(credit, row) {
  const month = row.ref
  const item = credit.items.find(i => i.month === month && i.id === row.id)
  const bill = credit.bills.find(b => b.month === month)
  if (!item || item.amount <= 0 || bill?.unpaid > 0) return 'pending'
  if (!item.excluded) return bill?.charges > 0 ? 'paid' : 'pending'
  // Uma fatura posterior pode incorporar a dívida antiga sem provar sua quitação.
  if (item.coveredBy === month) return 'paid'
  return 'pending'
}

// Auditoria de crédito em centavos; sem efeitos colaterais sobre os registros.
export function auditCredit(s,cardId,asOf,{shift,monthDiff,day,fixedOccurrence}){
  const card=s.cards.find(c=>c.id===cardId)||{};
  const review=card.creditReview||{},items=[],payments=[],notices=[];
  const validMonth=m=>typeof m==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(m);
  const nameKey=n=>String(n||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
  const moneyInt=v=>Number.isSafeInteger(v);
  const add=(x,m,amount,part,total,origin,date)=>{
    if(!validMonth(m)||!moneyInt(amount)||!amount)return;
    items.push({key:x.id+'|'+m,id:x.id,name:x.name||'Lançamento',month:m,date,amount,remaining:Math.max(0,amount),part,total,origin,fee:!!x.financialFee,recurring:x.cardMode==='recurring',opening:String(x.id).endsWith('-opening'),excluded:'',reductions:[]});
  };
  const snapshot=(s.statementSnapshots||[]).filter(x=>x.card===cardId&&validMonth(x.month)&&x.summary?.issue&&x.summary.issue<=asOf&&moneyInt(x.summary.official)).sort((a,b)=>a.summary.issue.localeCompare(b.summary.issue)||a.month.localeCompare(b.month)).at(-1);
  const issue=snapshot?.summary.issue,anchorMonth=snapshot?.month;
  const entries=uniqueCardEntries((s.entries||[]).filter(x=>x.card===cardId),x=>
    notices.push({kind:'duplicate',name:x.name,month:x.first||x.billMonth||x.date?.slice(0,7),amount:x.amount,text:'Identidade repetida de lançamento, ocorrência ou importação. Contado uma vez.'}))
  const occurrences=new Set(entries.map(x=>x.recurringOccurrenceId).filter(Boolean))
  for(const x of entries){
    if(!['expense','payment'].includes(x.type)||!moneyInt(x.amount))continue;
    const opening=String(x.id).endsWith('-opening');
    // Setup rows represent a balance at setup, not a new purchase on the first bill date.
    const initial=x.setupImported&&!x.importedObligation&&!x.nubankImported&&!x.importFingerprint&&!x.nubankImportKey;
    const initialDate=s.config?.setupReference?s.config.setupReference+'-01':'';
    const knownDate=initial||opening?(initialDate||x.date):x.date;
    if((!initial&&!opening&&(!x.date||x.date>asOf))||((initial||opening)&&initialDate&&initialDate>asOf))continue;
    if(x.status==='forecast'||x.status==='planned'||x.type==='expense'&&(x.cardMode==='recurring'||x.creditForecast===true)&&x.posted!==true)continue;
    if(x.type==='payment'){
      if(x.amount>0)payments.push({id:x.id,name:x.name,date:x.date,month:x.billMonth||x.date.slice(0,7),unlinked:!validMonth(x.billMonth),amount:x.amount,status:x.status,advance:x.creditAdvance===true,applied:0,unmatched:0});
      continue;
    }
    const count=Math.max(1,Math.min(120,Number(x.parts)||1));
    const first=x.first||x.date?.slice(0,7);
    if(!validMonth(first))continue;
    if(!initial&&!opening&&card.close&&card.due&&x.date&&first!==billForDate(x.date,card,shift)&&!x.paidBefore)
      notices.push({kind:'month',month:first,name:x.name,amount:x.amount,text:'Primeira fatura diferente da estimada pelo fechamento. Confira a data da compra e a competência.'})
    if(x.status==='paid')notices.push({kind:'status',month:first,name:x.name,amount:x.amount,text:'Marcação antiga de pago na compra. Somente a baixa da fatura comprova quitação.'})
    const origin=opening?'Fatura inicial (agregado)':initial?'Configuração inicial':x.importFingerprint||x.nubankImportKey||x.nubankImported?'Importação':'Manual';
    for(let p=0;p<count;p++){
      const m=shift(first,p),amount=installmentCents(x,m,p,count);
      if(x.excludedBillMonths?.includes(m))continue;
      add({...x,...x.installmentEdits?.[m]},m,amount,p+1+Number(x.paidBefore||0),Number(x.originalParts||count),origin,knownDate);
    }
  }
  // Recurrences are projected, but only confirmed charges consume current credit.
  const now=asOf.slice(0,7);
  for(const x of s.fixed||[]){
    if(!validMonth(x.start)||x.active===false)continue;
    const count=Math.min(600,Math.max(0,monthDiff(x.start,now)));
    for(let i=0;i<=count;i++){
      const m=shift(x.start,i),r=fixedOccurrence(s,x,m,{shift,monthDiff,day});
      if(!r||r.card!==cardId||r.type!=='expense'||r.chargeDate>asOf)continue;
      if(occurrences.has(r.id))continue;
      if(r.posted!==true){notices.push({kind:'forecast',name:r.name,month:r.ref,amount:r.amount,text:'Cobrança recorrente sem confirmação de lançamento no cartão. Não compromete o limite.'});continue;}
      add(r,r.ref,r.amount,1,1,'Cobrança recorrente confirmada',r.chargeDate);
    }
  }
  const raw=items.filter(x=>x.amount>0);
  const byKey=new Map(raw.map(x=>[x.key,x]));
  // Only a confirmed relation to an existing item may suppress a suspected duplicate.
  for(const x of raw){
    const link=review.duplicates?.[x.key];
    if(!link)continue;
    const y=byKey.get(link);
    if(y&&y.key!==x.key&&x.month===y.month&&!review.duplicates?.[y.key]){
      x.remaining=0;x.duplicate=true;x.excluded='Duplicidade confirmada com '+y.name;
    }else if(link==='aggregate'&&x.opening&&raw.filter(y=>y.month===x.month&&!y.opening&&!review.duplicates?.[y.key]).reduce((n,y)=>n+y.amount,0)>=x.amount){
      x.remaining=0;x.duplicate=true;x.excluded='Agregado inicial confirmado como já detalhado';
    }else notices.push({kind:'review',name:x.name,month:x.month,amount:x.amount,text:'Vínculo de duplicidade inválido ou registro correspondente removido; valor mantido.'});
  }
  const candidates=[];
  for(let i=0;i<raw.length;i++){
    const x=raw[i];if(x.excluded)continue;
    const peers=raw.slice(i+1).filter(y=>!y.excluded&&x.id!==y.id&&x.month===y.month&&Math.abs(x.amount-y.amount)<=10&&(x.origin!==y.origin||nameKey(x.name)===nameKey(y.name))&&(x.total===1||y.total===1||x.part===y.part));
    for(const y of peers.slice(0,5))candidates.push({a:x.key,b:y.key,nameA:x.name,nameB:y.name,amountA:x.amount,amountB:y.amount,month:x.month,reason:x.origin+' / '+y.origin});
    if(x.opening&&raw.filter(y=>y.month===x.month&&!y.opening&&!y.excluded).reduce((n,y)=>n+y.amount,0)>=x.amount)candidates.push({a:x.key,b:'aggregate',nameA:x.name,nameB:'Compras detalhadas do mesmo mês',amountA:x.amount,month:x.month,reason:'Possível sobreposição do saldo inicial'});
  }
  const reduce=(list,amount,label,kind)=>{
    let left=amount;
    for(const x of list.sort((a,b)=>a.month.localeCompare(b.month)||(a.date||'').localeCompare(b.date||'')||a.key.localeCompare(b.key))){
      if(left<=0)break;
      const applied=Math.min(left,x.remaining);
      if(applied>0){x.remaining-=applied;left-=applied;x.reductions.push({label,kind,amount:applied});}
    }
    return left;
  };
  // Latest official closed statement already incorporates preceding balances and payments.
  // Use its debt ONCE; never add all previous invoices again.
  if(snapshot){
    for(const x of raw){
      if(!x.excluded&&x.month<=anchorMonth&&(!x.date||x.date<=issue||x.origin==='Configuração inicial'||x.opening)){
        x.remaining=0;x.coveredBy=anchorMonth;x.excluded='Já abrangido pelo resumo oficial de '+anchorMonth+'; não indica quitação individual';
      }
    }
    const q=snapshot.summary;
    if(q.official>0)items.push({key:'official|'+anchorMonth,id:'',name:'Saldo oficial da fatura (inclui histórico)',month:anchorMonth,date:issue,amount:q.official,remaining:q.official,part:1,total:1,origin:'Resumo oficial',excluded:'',reductions:[],official:true});
    else if(q.official<0)notices.push({kind:'credit',name:'Crédito na emissão',month:anchorMonth,amount:-q.official,text:'Saldo oficial credor; verificar sua aplicação nas faturas seguintes.'});
    const projected=raw.filter(x=>!x.excluded&&x.month>anchorMonth&&(x.date<=issue||x.origin==='Configuração inicial')).reduce((n,x)=>n+x.amount,0);
    if(moneyInt(q.future)&&q.future!==projected)notices.push({kind:'reference',name:'Parcelas futuras na emissão',month:anchorMonth,amount:q.future-projected,text:'Diferença entre o saldo futuro oficial na emissão e as compras futuras identificadas no cadastro. Pode incluir compras ausentes, lançamentos posteriores ou datas iniciais estimadas. Não é um ajuste artificial.'});
  }
  // Dated bank observations may be explicitly adopted as a debt reference, never as a new expense.
  // Keep the independent ledger and ignore reference payments/charges already included in its end-of-day balance.
  const appliedRefs=new Map();
  for(const [m,list] of Object.entries(review.billReferences||{})){
    const r=(Array.isArray(list)?list:[]).filter(r=>r.apply===true&&r.date<=asOf&&moneyInt(r.amount)&&r.amount>=0).sort((a,b)=>a.date.localeCompare(b.date)||String(a.at).localeCompare(String(b.at))).at(-1);
    if(!r||!validMonth(m))continue;
    if(snapshot&&(m<anchorMonth||m===anchorMonth&&r.date<issue)){
      notices.push({kind:'reference',name:'Referência bancária histórica',month:m,amount:r.amount,text:'Competência já abrangida por resumo oficial posterior; não somada novamente.'});
      continue;
    }
    appliedRefs.set(m,r);
    for(const x of items.filter(x=>x.month===m&&!x.excluded&&(!x.date||x.date<=r.date))){
      x.remaining=0;x.coveredBy=m;x.excluded='Abrangido pelo saldo bancário confirmado em '+r.date;
    }
    if(r.amount>0)items.push({key:'bank-reference|'+m,id:'',name:'Saldo em aberto confirmado no banco',month:m,date:r.date,amount:r.amount,remaining:r.amount,part:1,total:1,origin:'Conciliação bancária',excluded:'',reductions:[],official:true});

    notices.push({kind:'reference',name:'Saldo bancário adotado',month:m,amount:r.amount,text:'Base de dívida informada pelo usuário. Compras históricas preservadas; diferença precisa ser revisada no demonstrativo, sem gerar lançamentos.'});
  }
  // Credits and refunds reduce their bill first, then other actual commitments.
  for(const x of items.filter(x=>x.amount<0)){
    if(appliedRefs.has(x.month)&&x.date<=appliedRefs.get(x.month).date){x.excluded='Crédito incluído na referência bancária';continue;}
    if(snapshot&&x.month<=anchorMonth&&x.date<=issue){x.excluded='Crédito já abrangido pelo resumo oficial';continue;}
    const active=items.filter(y=>y.remaining>0);
    const same=active.filter(y=>y.month===(snapshot&&x.month<=anchorMonth?anchorMonth:x.month));
    let left=reduce(same,-x.amount,'Crédito: '+x.name,'credit');
    left=reduce(active.filter(y=>y.month>x.month),left,'Crédito: '+x.name,'credit');
    x.excluded='Crédito aplicado: '+(-x.amount-left)+' centavos';
    if(left)notices.push({kind:'credit',name:x.name,month:x.month,amount:left,text:'Crédito excedente sem dívida correspondente.'});
  }
  // Allocate only actual payments to their referenced invoice. An unrepresented
  // old bill must not silently pay for unrelated new purchases.
  const pendingAllocations=[];
  for(const p of payments.sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id))){
    if(p.status!=='paid'){p.reason='Pagamento previsto; não libera limite';continue;}
    if(p.unlinked){
      p.reason='Sem mês de fatura confirmado. Confira o vínculo antes de abater.'
      p.unmatched=p.amount
      notices.push({kind:'payment',name:p.name,month:p.month,amount:p.amount,text:p.reason})
      continue
    }
    if(snapshot&&p.date<=issue&&p.month<=anchorMonth){p.reason='Já incorporado ao resumo oficial; não descontado novamente';continue;}
    const target=snapshot&&p.month<=anchorMonth?anchorMonth:p.month;
    const oldSettlement=review.settled?.[p.month];
    if(snapshot&&p.month<anchorMonth&&oldSettlement?.date&&oldSettlement.date<=issue&&p.date<=oldSettlement.date){p.reason='Fatura anterior quitada antes da emissão; pagamento já abrangido';continue;}
    if(appliedRefs.has(target)&&p.date<=appliedRefs.get(target).date){p.reason='Pagamento incluído no saldo bancário confirmado';continue;}
    const matching=items.filter(x=>x.remaining>0&&x.month===target);
    const left=reduce(matching,p.amount,'Pagamento: '+p.name,p.advance?'advance':'payment');
    pendingAllocations.push({p,target,left});
  }
  // Só o excedente autorizado é distribuído às competências posteriores.
  for(let {p,target,left} of pendingAllocations){
    if(p.advance&&left)left=reduce(items.filter(x=>x.remaining>0&&x.month>target),left,'Antecipação confirmada: '+p.name,'advance');
    p.applied=p.amount-left;p.unmatched=left;
    if(left){p.reason='Parte sem dívida correspondente na competência indicada';notices.push({kind:'payment',name:p.name,month:p.month,amount:left,text:p.reason+'. Confira a fatura de referência ou registre a antecipação corretamente.'});}
  }
  // A bank-confirmed zero balance is evidence of settlement, not a fictitious cash movement.
  for(const [m,confirmation] of Object.entries(review.settled||{})){
    if(!confirmation?.date||confirmation.date>asOf||(appliedRefs.has(m)&&appliedRefs.get(m).date>=confirmation.date))continue;
    for(const x of items.filter(x=>x.month===m&&x.remaining>0&&(!x.date||x.date<=confirmation.date))){
      x.reductions.push({label:'Quitação conferida no banco em '+confirmation.date,kind:'settled',amount:x.remaining});x.remaining=0;
    }
  }
  const total=Number(card.limit)||0;
  const bills=[...new Set([...items,...payments].map(x=>x.month))].sort().map(m=>summarizeBill(m,items,payments));
  const used=bills.reduce((n,b)=>n+b.unpaid,0)
  const duplicates=new Set(items.filter(x=>x.duplicate).map(x=>x.key))
  return {total,used,available:total-used,bills,asOf,items,payments,notices,candidates,snapshot,duplicates};
}

// Somente reduções aplicadas à competência entram no saldo. Pagamento registrado
// e pagamento aplicado podem divergir em antecipações e documentos já conciliados.
function summarizeBill(month,items,payments){
  const lines=items.filter(x=>x.month===month&&x.amount>0&&!x.excluded)
  const result={month,lines,charges:0,credits:0,paid:0,advances:0,settled:0,fees:0,installment:0,recurring:0,base:0}
  for(const x of lines){
    result.charges+=x.amount
    if(x.official)result.base+=x.amount
    else if(x.fee)result.fees+=x.amount
    else if(x.total>1)result.installment+=x.amount
    else if(x.recurring)result.recurring+=x.amount
    for(const r of x.reductions){
      if(r.kind==='credit')result.credits+=r.amount
      else if(r.kind==='settled')result.settled+=r.amount
      else {
        result.paid+=r.amount
        if(r.kind==='advance')result.advances+=r.amount
      }
    }
  }
  result.recorded=payments.filter(p=>p.month===month&&p.status==='paid').reduce((n,p)=>n+p.amount,0)
  result.net=result.charges-result.credits-result.settled
  result.unpaid=result.net-result.paid
  return result
}
