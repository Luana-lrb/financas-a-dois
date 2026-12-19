import {bankKey,possibleMovement,reviewLabel,settleMovement,transferAccounts} from './importReview.js'

import React,{useState} from 'react';
import {money,scheduledRows as monthRows,shift,id,sum,today} from './finance';
import {MoneyInput} from './MoneyInput';
import {normalize} from './nubank';
import {readDocument,validMonth,statementTotals,reconciliation,categoryFor} from './bankImport.js';
const kinds={review:'Revisar natureza',expense:'Despesa / compra',income:'Receita',payment:'Pagamento de fatura',refund:'Estorno / reembolso',transfer:'Transferência entre contas',invest:'Aporte',withdraw:'Resgate'};
const options=(xs,none='Selecionar')=><><option value="">{none}</option>{xs.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</>;
const diffDays=(a,b)=>Math.abs(new Date(a)-new Date(b))/86400000;
const closeName=(a,b)=>{a=normalize(a);b=normalize(b);return !!a&&!!b&&(a===b||a.includes(b)||b.includes(a));};
const copy=x=>JSON.parse(JSON.stringify(x));
export function BankImport({state:s,month,user,busy,error,onClose,onSave}){
  const [confirming,setConfirming]=useState(false),[saving,setSaving]=useState(false)
  const [docs,setDocs]=useState([]),[problems,setProblems]=useState([]),[loading,setLoading]=useState(false),[mapping,setMapping]=useState(null),[bulk,setBulk]=useState({}),[local,setLocal]=useState('');
  const [tab,setTab]=useState('import');
  const [selectedDocs,setSelectedDocs]=useState([]);
  React.useEffect(()=>setConfirming(false),[docs,s])
  const history=s.importHistory||[];
  React.useEffect(()=>{
    setDocs(prev=>prev.filter(d=>!s.importHistory?.some(h=>h.hash===d.hash))
      .map(d=>({...d,rows:d.rows.map(r=>({...r,decision:'new'}))})))
  },[s])
  async function load(e){
    setConfirming(false);setLoading(true);setLocal('');const files=Array.from(e.target.files||[]).slice(0,12),parsed=[],errs=[],seen=new Set([...history.map(h=>h.hash),...docs.map(d=>d.hash)]);
    for(const f of files){
      try{
        const d=await readDocument(f,mapping);
        if(seen.has(d.hash)){errs.push(f.name+': documento idêntico já importado ou selecionado.');continue;}
        seen.add(d.hash);
        const targets=(d.card?s.cards:s.accounts).filter(a=>d.bank==='Nubank'?/nubank|\bnu\b/i.test(a.name+' '+a.bank):/Banco do Brasil/i.test(d.bank)&&/banco do brasil|\bbb\b/i.test(a.name+' '+a.bank)&&(!/poupan/i.test(d.bank)||/poupan/i.test(a.name)))
        const target=targets.length===1?targets[0].id:'';
        parsed.push({...d,target,month:d.month||month,rows:d.rows.map(r=>({...r,name:r.name.slice(0,200),category:categoryFor(s,r),person:'shared',owner:'',account:d.card?'':target,card:d.card?target:'',bill:d.month||month,paymentMonth:d.card?r.paymentMonth||shift(d.month||month,-1):r.date.slice(0,7),investment:'',destination:'',enabled:!r.invalid&&!['review','invest','withdraw'].includes(r.kind)&&!r.splitReview,decision:'new'}))});
      }catch(ex){errs.push(f.name+': '+ex.message);}
    }
    setDocs(x=>[...x,...parsed]);setProblems(x=>[...x,...errs]);setLoading(false);e.target.value='';
  }
  function revise(r,patch){
    if(patch.kind&&patch.kind!==r.kind)patch={...patch,destination:'',investment:'',...(r.account?{card:''}:{})}
    const reset=['date','amount','kind','account','card','destination','investment','bill'].some(k=>k in patch&&patch[k]!==r[k])
    return {...r,...patch,...(reset?{decision:'new'}:{})}
  }
  const edit=(hash,key,patch)=>setDocs(ds=>ds.map(d=>d.hash===hash?{...d,rows:d.rows.map(r=>r.key===key?revise(r,patch):r)}:d));
  const updateDoc=(hash,patch)=>setDocs(ds=>ds.map(d=>d.hash===hash?{...d,...patch,rows:d.rows.map(r=>({...r,decision:'new',...(patch.target!==undefined?(d.card?{card:patch.target}:{account:patch.target}):{}),...(patch.month?{bill:patch.month,paymentMonth:d.card?shift(patch.month,-1):r.paymentMonth}:{})}))}:d));
  const monthsCache=new Map()
  function scheduled(month){
    if(!monthsCache.has(month))monthsCache.set(month,monthRows(s,month))
    return monthsCache.get(month)
  }
  const imported=new Map()
  for(const x of [...s.entries,...Object.values(s.overrides||{})]){
    for(const k of [x.importFingerprint,...(x.linkedImports||[])])if(k)imported.set(k,x)
  }
  function candidates(d,r){
    if(r.invalid||!r.date)return {exact:[],matching:[]}
    const known=imported.get(fingerprint(d,r))||imported.get(JSON.stringify([d.hash,r.key]))
    if(known)return {exact:[known],matching:[]}
    const targetMonth=d.card?r.bill:r.date.slice(0,7);
    if(!validMonth(targetMonth))return {exact:[],matching:[]}
    const generated=scheduled(targetMonth).filter(x=>x.generated);
    if(!d.card){
      const months=new Set([shift(targetMonth,-1),shift(targetMonth,1),...Object.entries(s.overrides||{}).filter(([k,o])=>/^(salary-|income-)/.test(k)&&o.status==='paid'&&!o.hidden&&o.date?.slice(0,7)===targetMonth).map(([k])=>k.slice(-7))]);
      for(const m of months)generated.push(...scheduled(m).filter(x=>x.generated));
    }
    const effectiveIncome=scheduled(targetMonth).filter(x=>x.incomeSource&&!x.generated);
    const ledger=[...new Map([...s.entries,...effectiveIncome,...generated].map(x=>[x.id,x])).values()];
    const exact=!d.card&&r.transactionId?ledger.filter(x=>x.bankDocument===r.transactionId&&x.account===r.account&&x.importBatch):[]
    if(exact.length)return {exact,matching:[]}
    const matching=ledger.filter(x=>{
      if(!d.card)return possibleMovement(x,r);
      if(r.kind==='payment')return x.type==='payment'&&(!r.card||x.card===r.card)&&Math.abs(x.amount-r.amount)<=1&&diffDays(x.date,r.date)<=3;
      if(d.card&&r.total>1&&r.kind==='expense'&&x.card===r.card&&x.type==='expense'&&Number(x.originalParts||x.parts||1)===r.total){
        const p=scheduled(r.bill).find(t=>t.source===x.id&&t.part===r.part);
        return p&&closeName(x.name,r.name)&&Math.abs(p.amount-r.amount)<=10;
      }
      if(x.card!==r.card||!r.card||x.type!=='expense'||(x.amount<0)!==(r.kind==='refund'))return false;

      const amt=x.card&&x.type==='expense'&&!x.generated?scheduled(r.bill).find(t=>t.source===x.id)?.amount:x.amount;
      if(d.card&&r.kind==='expense'&&r.total===1&&x.type==='expense'&&x.cardMode==='recurring'&&closeName(x.name,r.name)&&Math.abs((amt||0)-r.amount)<=1)return true;
      if(d.card&&x.generated&&r.kind==='expense'&&r.total===1&&x.type==='expense'&&closeName(x.name,r.name)&&Math.abs(x.amount-r.amount)<=1)return true;
      return Math.abs(Math.abs(amt||0)-r.amount)<=1&&diffDays(x.chargeDate||x.date,r.date)<=3&&x.type===(r.kind==='refund'?'expense':r.kind);
    });
    return {exact,matching};
  }
  function fingerprint(d,r){return !d.card&&bankKey(r)||JSON.stringify([d.hash,r.key]);}
  const sortedDocs=[...docs].sort((a,b)=>Number(b.card)-Number(a.card)||a.month.localeCompare(b.month));
  const all=sortedDocs.flatMap(d=>d.rows.map(r=>({d,r,...candidates(d,r)})));
  const batchDuplicates=new Map(),batchAmounts=new Map();
  for(const z of all){
    const k=z.d.card?JSON.stringify([z.r.card,z.r.bill,z.r.key]):fingerprint(z.d,z.r)
    const prev=batchDuplicates.get(k)
    if(prev&&z.d.card)z.cross=prev.d.filename
    else if(prev)z.exact=[prev.r]
    else batchDuplicates.set(k,z)
    if(!z.d.card){
      const comparable=JSON.stringify([z.r.account,z.r.date,z.r.signed])
      const earlier=batchAmounts.get(comparable)
      if(earlier&&earlier.d.hash!==z.d.hash&&!(earlier.r.transactionId&&z.r.transactionId))z.cross=earlier.d.filename
      else batchAmounts.set(comparable,z)
    }
  }
  // Different statement months can describe the same installment series.
  // Show the match during review and reconcile the exact posted amount at commit.
  for(const z of all){
    if(!z.d.card||z.r.kind!=='expense'||z.r.total<=1)continue;
    const earlier=all.filter(y=>y.d.hash!==z.d.hash&&y.d.card&&y.r.card===z.r.card&&y.r.kind==='expense'&&y.r.total===z.r.total&&y.r.part<z.r.part&&shift(y.r.bill,z.r.part-y.r.part)===z.r.bill&&normalize(y.r.name)===normalize(z.r.name)&&Math.abs(y.r.amount-z.r.amount)<=10);
    if(earlier.length)z.series=earlier.map(y=>y.d.filename).join(', ');
  }
  const selected=all.filter(z=>z.r.enabled&&z.r.kind!=='review'&&!z.r.invalid&&!z.exact.length&&(!z.matching.length&&!z.cross||z.r.decision==='new-confirmed'||z.r.decision.startsWith('link:')));
  const count=(p)=>all.filter(p).length;
  const applyBulk=()=>{setDocs(ds=>ds.map(d=>({...d,rows:d.rows.map(r=>selectedDocs.includes(d.hash+'|'+r.key)?revise(r,bulk):r)})));setBulk({});};
  async function submit(){
    if(saving||busy||loading)return
    setLocal('');if(!selected.length){setLocal('Selecione lançamentos válidos e resolva as possíveis duplicidades.');return;}
    if(sortedDocs.some(d=>d.mismatches?.length&&selected.some(z=>z.d===d))){setLocal('Há subtotais diários divergentes. Confira o arquivo antes de importar.');return}
    if(selected.some(({r,d})=>d.card&&!['expense','refund','payment'].includes(r.kind))){setLocal('Use compra, estorno ou pagamento na fatura.');return}
    for(const d of sortedDocs){
      const t=statementTotals(d.rows)
      if(selected.some(z=>z.d===d)&&(d.incoming!=null&&t.incoming!==d.incoming||d.outgoing!=null&&t.outgoing!==d.outgoing)){
        setLocal('Os totais lidos divergem dos totais declarados no extrato. Confira o documento.');return
      }
    }
    if(selected.some(z=>history.some(h=>h.hash===z.d.hash))){setLocal('Este documento já foi importado. Atualize a prévia.');return}
    const next=copy(s);next.importHistory=[...history];next.statementSnapshots=[...(s.statementSnapshots||[])];
    const createdHere=new Set(),changed=new Set(),transfers=new Set();
    for(const d of sortedDocs){
      const chosen=selected.filter(z=>z.d.hash===d.hash);
      if(!chosen.length)continue;
      const batch=id(),created=[],updates=[];
      for(const {r,matching} of chosen){
        if(!d.card&&r.date>today()){setLocal('Confira a data futura no extrato.');return}
        if(!r.name.trim()||!r.date||!Number.isSafeInteger(r.amount)||r.amount<=0||r.kind==='review'){setLocal('Revise descrição, valor, data e natureza.');return;}
        if((d.card||r.kind==='payment')&&(!s.cards.some(c=>c.id===r.card)||!validMonth(r.kind==='payment'?r.paymentMonth:r.bill))){setLocal('Informe cartão e mês de referência.');return;}
        if(!d.card&&!s.accounts.some(a=>a.id===r.account)){setLocal('Selecione a conta bancária de cada lançamento.');return;}
        if(r.kind==='transfer'&&(!r.account||!r.destination||r.account===r.destination||!s.accounts.some(a=>a.id===r.destination))){setLocal('Informe as duas contas da transferência.');return;}
        if(['invest','withdraw'].includes(r.kind)&&!s.investments.some(a=>a.id===r.investment)){setLocal('Selecione o investimento correspondente.');return;}
        if(!d.card){
          const incoming=['income','refund','withdraw'].includes(r.kind)
          if(r.kind!=='transfer'&&incoming!==(r.signed>0)){setLocal('A natureza selecionada não corresponde ao sentido da movimentação.');return}
          if(r.kind==='transfer'){
            const pair=JSON.stringify([transferAccounts(r),r.date,r.amount])
            if(transfers.has(pair)&&r.decision!=='new-confirmed'){setLocal('Confira as duas pontas da transferência e selecione somente uma delas.');return}
            transfers.add(pair)
          }
        }
        const first=d.card?r.bill:r.date.slice(0,7);
        const periods=[r.date.slice(0,7),first,...(r.kind==='payment'?[r.paymentMonth]:[]),...((d.card&&r.kind==='expense')?Array.from({length:r.total-r.part+1},(_,i)=>shift(first,i)):[])];
        if(periods.some(m=>s.closed.includes(m))){setLocal('Uma movimentação afeta mês encerrado. Reabra-o em Relatórios.');return;}
        if(r.decision.startsWith('link:')){
          const target=r.decision.slice(5);
          const existing=next.entries.find(x=>x.id===target);
          const candidate=matching.find(x=>x.id===target);
          const touch=target+(d.card&&r.kind==='expense'&&r.total>1?'|'+r.bill:'');
          if(!candidate||changed.has(touch)){setLocal('Correspondência já utilizada neste lote. Revise a duplicidade.');return;}
          if(s.closed.includes(candidate.ref)||s.closed.includes(candidate.date.slice(0,7))){setLocal('A correspondência afeta um mês encerrado.');return}
          if(!d.card&&candidate.status==='paid'&&Math.abs(candidate.amount)!==r.amount){setLocal('O valor confirmado difere do extrato. Confira o registro antes de vincular.');return}
          if(existing){
            const before=copy(existing);
            if(!d.card){
              settleMovement(existing,r)
              if(!existing.account&&existing.type!=='transfer')existing.account=r.account
            }
            if(d.card&&r.kind==='expense'&&r.total>1){
              existing.installmentActuals={...(existing.installmentActuals||{}),[r.bill]:r.amount};
            }else if(d.card&&r.kind==='expense'&&existing.cardMode==='recurring'){existing.status='paid';existing.posted=true;}

            else if(r.kind==='payment'&&d.card&&existing.status!=='paid'){existing.card=r.card;existing.billMonth=r.paymentMonth;existing.status='paid';existing.date=r.date;}
            if(!d.card&&r.kind==='income'&&candidate.incomeOccurrence){
              const key=candidate.incomeOccurrence
              existing.recurringOccurrenceId=key
              existing.recurringKind='income'
              if(!next.overrides[key]?.hidden){
                const previous=next.overrides[key]||null
                const hidden={...previous,hidden:true}
                next.overrides[key]=hidden
                updates.push({override:key,before:previous,after:copy(hidden)})
              }
            }
            existing.linkedImports=[...(existing.linkedImports||[]),fingerprint(d,r)];
            updates.push({id:existing.id,before,after:copy(existing)});changed.add(touch);
          }else if(candidate.generated){
            const before=next.overrides[target]||null;
            const after={...(before||{}),status:'paid',amount:r.amount,account:r.account||candidate.account||'',...(candidate.type==='income'?{name:candidate.name,category:candidate.category,person:candidate.person,date:r.date,plannedAmount:candidate.plannedAmount??candidate.amount}:{}),linkedImports:[...(before?.linkedImports||[]),fingerprint(d,r)],...(candidate.card?{posted:true,chargeDate:r.date,billMonth:r.bill}:{})};
            if(!d.card){
              if(candidate.status==='paid')Object.assign(after,{date:candidate.date,amount:candidate.amount,account:candidate.account||r.account})
              else Object.assign(after,{date:r.date,plannedDate:candidate.plannedDate||candidate.date,plannedAmount:candidate.plannedAmount??candidate.amount,...(candidate.type==='income'?{editedPlan:true}:{})})
            }
            next.overrides[target]=after;updates.push({override:target,before,after});changed.add(touch);
          }
          continue;
        }
        // Reconcile consecutive installments created earlier in this same batch.
        // Never merge ambiguous matches or two identical purchases from one document.
        const series=d.card&&r.kind==='expense'&&r.total>1?next.entries.filter(x=>x.card===r.card&&x.type==='expense'&&x.importBatch!==batch&&next.importHistory.some(h=>h.id===x.importBatch&&!history.some(o=>o.id===h.id))&&Number(x.originalParts||x.parts)===r.total&&normalize(x.name)===normalize(r.name)&&monthRows(next,r.bill).some(p=>p.source===x.id&&p.part===r.part&&Math.abs(p.amount-r.amount)<=10)):[];
        if(series.length>1){setLocal('Mais de uma série parcelada coincide com '+r.name+'. Importe os arquivos separadamente e vincule a compra na revisão.');return;}
        if(series.length===1&&r.decision!=='new-confirmed'){
          const x=series[0],before=copy(x);
          if(x.installmentActuals?.[r.bill]!==undefined){setLocal('Duas linhas disputam a mesma parcela: '+r.name+'. Revise os arquivos separadamente.');return;}
          x.installmentActuals={...(x.installmentActuals||{}),[r.bill]:r.amount};
          x.linkedImports=[...(x.linkedImports||[]),fingerprint(d,r)];
          updates.push({id:x.id,before,after:copy(x)});
          continue;
        }
        // Match a bank debit to a card payment already created in this batch.
        if(!d.card&&r.kind==='payment'&&r.decision!=='new-confirmed'){
          const candidates=next.entries.filter(x=>x.type==='payment'&&x.card===r.card&&!x.account&&x.amount===r.amount&&diffDays(x.date,r.date)<=3&&x.importBatch!==batch&&createdHere.has(x.id));
          if(candidates.length>1){setLocal('Pagamento ambíguo. Importe os documentos separadamente e confirme a correspondência.');return;}
          if(candidates.length===1){const x=candidates[0],before=copy(x);x.account=r.account;x.linkedImports=[...(x.linkedImports||[]),fingerprint(d,r)];updates.push({id:x.id,before,after:copy(x)});continue;}
        }
        const n=r.kind==='refund'?'expense':r.kind,parts=d.card&&r.kind==='expense'?r.total-r.part+1:1;
        const e={id:id(),name:r.name.trim(),date:r.date,type:n,amount:(r.kind==='refund'?-1:1)*r.amount*parts,category:r.category,person:r.person,owner:r.owner,account:r.account||'',card:d.card||r.kind==='payment'?r.card:'',destination:r.destination||'',investment:r.investment||'',status:d.card&&r.kind!=='payment'?'pending':'paid',method:d.card?'Cartão de crédito':/pix/i.test(r.title)?'PIX':/nupay/i.test(r.title)?'NuPay':/débito/i.test(r.title)?'Cartão de débito':/boleto/i.test(r.title)?'Boleto':'Transferência bancária',parts,importBatch:batch,importFingerprint:fingerprint(d,r),importOriginal:r.title.slice(0,200),bankDocument:r.bankId||'',importOrdinal:r.ordinal,financialFee:/^iof|juros|taxa|tarifa/.test(normalize(r.title))};
        if(e.type==='payment')e.billMonth=r.paymentMonth;
        if(e.type==='transfer')Object.assign(e,transferAccounts(r));
        if(d.card&&e.type==='expense'){e.first=r.bill;e.originalParts=r.kind==='refund'?1:r.total;e.paidBefore=r.kind==='refund'?0:r.part-1;e.setupImported=true;e.importedObligation=true;if(r.kind==='expense'&&r.total>1)e.installmentActuals={[r.bill]:r.amount};}
        next.entries.push(e);created.push(e.id);createdHere.add(e.id);
      }
      if(d.summary&&d.target&&validMonth(d.month)){
        if(next.statementSnapshots.some(x=>x.card===d.target&&x.month===d.month)){setLocal('Já existe resumo oficial para esta fatura. Desfaça a importação anterior antes de substituir o resumo.');return;}
        next.statementSnapshots.push({batch,card:d.target,month:d.month,summary:d.summary});
      }
      next.importHistory.push({id:batch,hash:d.hash,name:d.filename.slice(0,180),bank:d.bank,month:d.month,user:user.name||user.email||'Integrante',date:new Date().toISOString(),count:created.length,linked:updates.length,skipped:d.rows.length-chosen.length,total:sum(chosen.map(z=>({amount:z.r.amount}))),created,updates});
    }
    if(!confirming){setConfirming(true);return}
    setSaving(true)
    try{await onSave(next,selected.length)}finally{setSaving(false);setConfirming(false)}
  }
  async function undo(h){
    if(!confirm('Desfazer esta importação? Alterações posteriores em registros vinculados impedem a reversão automática.'))return;
    const next=copy(s);
    const ids=new Set(h.created||[]);
    if(history.some(other=>other.id!==h.id&&(other.updates||[]).some(u=>ids.has(u.id)))){setLocal('Desfaça primeiro as importações posteriores que vincularam estes registros.');return;}
    for(const u of [...(h.updates||[])].reverse()){
      if(u.override){if(JSON.stringify(next.overrides[u.override])!==JSON.stringify(u.after)){setLocal('Uma ocorrência vinculada foi editada depois. Reversão interrompida.');return;}if(u.before)next.overrides[u.override]=u.before;else delete next.overrides[u.override];}
      else {const i=next.entries.findIndex(x=>x.id===u.id);if(i<0||JSON.stringify(next.entries[i])!==JSON.stringify(u.after)){setLocal('Um lançamento vinculado foi editado depois. Reversão interrompida.');return;}next.entries[i]=u.before;}
    }
    if(next.entries.some(x=>x.importBatch===h.id&&(s.closed.includes(x.date.slice(0,7))||s.closed.includes(x.first)||s.closed.includes(x.billMonth)))){setLocal('Reabra os meses encerrados antes de desfazer.');return;}
    next.entries=next.entries.filter(x=>x.importBatch!==h.id);
    next.statementSnapshots=(next.statementSnapshots||[]).filter(x=>x.batch!==h.id);
    next.importHistory=next.importHistory.filter(x=>x.id!==h.id);
    await onSave(next,0);
  }
  return <div className="overlay"><div className="dialog bank-import">
    <div className="sectionhead"><h2>Importar lançamentos</h2><button className="btn" onClick={onClose}>Fechar</button></div>
    <div className="actions"><button className={'btn '+(tab==='import'?'primary':'')} onClick={()=>setTab('import')}>Nova importação</button><button className={'btn '+(tab==='history'?'primary':'')} onClick={()=>setTab('history')}>Histórico ({history.length})</button></div>
    {(local||error)&&<div className="alert">{local||error}</div>}
    {tab==='history'?<div className="tablewrap"><table><thead><tr>{['Arquivo','Banco / mês','Importado por','Novos / vinculados / ignorados','Valor',''].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{history.map(h=><tr key={h.id}><td>{h.name}<br/><small>{new Date(h.date).toLocaleString('pt-BR')}</small></td><td>{h.bank} · {h.month}</td><td>{h.user}</td><td>{h.count} / {h.linked} / {h.skipped}</td><td>{money(h.total)}</td><td><button className="btn danger" disabled={busy} onClick={()=>undo(h)}>Desfazer</button></td></tr>)}</tbody></table></div>:<>
    <p className="footnote">Os documentos são lidos neste navegador. Somente os registros confirmados e os resumos financeiros são salvos no ambiente privado. Cadastre antes as contas, cartões e investimentos.</p>
    <label className="nubank-drop"><b>{loading?'Lendo documentos…':'Selecionar arquivos CSV e PDF'}</b><input type="file" accept=".csv,.pdf" multiple disabled={loading||busy} onChange={load}/></label>
    <label className="nubank-check"><input type="checkbox" checked={!!mapping} onChange={e=>setMapping(e.target.checked?{date:0,title:1,amount:2}:null)}/> Configurar colunas de CSV genérico (índices a partir de zero)</label>
    {mapping&&<div className="formgrid">{Object.keys(mapping).map(k=><label className="field" key={k}>{k==='date'?'Data':k==='title'?'Descrição':'Valor'}<input type="number" min="0" value={mapping[k]} onChange={e=>setMapping({...mapping,[k]:Number(e.target.value)})}/></label>)}</div>}
    {problems.map((p,i)=><div key={i} className="alert">{p}</div>)}
    {docs.map(d=>{const rec=reconciliation(d);return <div className="panel import-doc" key={d.hash}><div className="sectionhead"><b>{d.filename} · {d.bank}</b><button className="btn danger" onClick={()=>setDocs(ds=>ds.filter(x=>x.hash!==d.hash))}>Remover</button></div><div className="formgrid"><label className="field">{d.card?'Cartão':'Conta'}<select value={d.target} onChange={e=>updateDoc(d.hash,{target:e.target.value})}>{options(d.card?s.cards:s.accounts)}</select></label><label className="field">Mês de referência<input type="month" value={d.month} onChange={e=>updateDoc(d.hash,{month:e.target.value})}/></label></div>
    {!d.card&&<StatementCheck doc={d}/>}
    <p className="footnote">{d.rows.length} movimentações · líquido no documento: {money(rec.net)}{rec.official!=null?' · calculado '+money(rec.calculated)+' · oficial '+money(rec.official)+' · diferença '+money(rec.delta):' · sem saldo oficial completo'}{rec.linesDelta!=null?' · diferença pelas linhas '+money(rec.linesDelta):''}</p>
    {d.card&&<p className="footnote">Parcelas restantes são obrigações já assumidas. Confira a correspondência de cada parcela prevista; o limite de novas compras não bloqueia a importação.</p>}</div>})}
    {!!all.length&&<>
    <div className="grid"><div className="metric">Identificados<strong>{all.length}</strong></div><div className="metric">Confirmados<strong>{selected.length}</strong><small>{money(sum(selected.map(z=>({amount:z.r.amount}))))}</small></div><div className="metric">Já cadastrados<strong>{count(z=>z.exact.length)}</strong></div><div className="metric">Possíveis duplicatas / revisão<strong>{count(z=>z.matching.length||z.cross||z.r.kind==='review')}</strong></div><div className="metric">Inválidos<strong>{count(z=>z.r.invalid)}</strong></div></div>
    <div className="actions"><button className="btn" onClick={()=>setSelectedDocs(all.map(z=>z.d.hash+'|'+z.r.key))}>Selecionar todas para edição</button><select className="filter" value={bulk.category||''} onChange={e=>setBulk({...bulk,category:e.target.value})}><option value="">Categoria em lote</option>{s.categories.map(c=><option key={c}>{c}</option>)}</select><select className="filter" value={bulk.kind||''} onChange={e=>setBulk({...bulk,kind:e.target.value})}><option value="">Tipo em lote</option>{Object.entries(kinds).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select><select className="filter" value={bulk.account||''} onChange={e=>setBulk({...bulk,account:e.target.value})}>{options(s.accounts,'Conta em lote')}</select><select className="filter" value={bulk.card||''} onChange={e=>setBulk({...bulk,card:e.target.value})}>{options(s.cards,'Cartão em lote')}</select><button className="btn" onClick={applyBulk}>Aplicar aos selecionados</button></div>
    <div className="tablewrap import-review"><table><thead><tr>{['Importar / lote','Original / edição','Data / valor','Natureza / categoria','Conta / cartão','Responsável / origem','Verificação'].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{all.map(z=>{const {d,r,exact,matching,cross}=z;const key=d.hash+'|'+r.key,possible=!!matching.length||!!cross;const patch=p=>edit(d.hash,r.key,p);return <tr key={key} className={r.invalid?'import-invalid':exact.length?'import-existing':possible||r.kind==='review'?'import-review-needed':'import-new'}>
      <td><label><input type="checkbox" checked={r.enabled&&!exact.length&&!r.invalid&&(!possible||r.decision!=='new')} disabled={!!exact.length||r.invalid||r.kind==='review'} onChange={e=>patch({enabled:e.target.checked})}/> Importar</label><br/><label><input type="checkbox" checked={selectedDocs.includes(key)} onChange={e=>setSelectedDocs(xs=>e.target.checked?[...xs,key]:xs.filter(x=>x!==key))}/> Lote</label></td>
      <td><small>{r.title}</small><small>{r.signed<0?'Saída / crédito no cartão':'Entrada / débito no cartão'}</small><input className="filter" value={r.name} onChange={e=>patch({name:e.target.value})}/>{r.total>1&&<small>Parcela {r.part}/{r.total}</small>}{z.series&&<small>Continuação de série: {z.series}. O valor previsto será atualizado se houver uma correspondência única.</small>}{r.splitReview&&<small>Pagamento pode liquidar mais de uma fatura. Confirme a referência; divisão entre faturas requer revisão manual.</small>}</td>
      <td><input className="filter" type="date" value={r.date} onChange={e=>patch({date:e.target.value})}/><MoneyInput value={r.amount} onChange={v=>patch({amount:v})}/></td>
      <td><select className="filter" value={r.kind} onChange={e=>patch({kind:e.target.value,enabled:true})}>{Object.entries(kinds).filter(([k])=>d.card?['expense','refund','payment'].includes(k):['review','transfer',...(r.signed>0?['income','withdraw','refund']:['expense','payment','invest'])].includes(k)).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select><select className="filter" value={r.category} onChange={e=>patch({category:e.target.value})}>{s.categories.map(c=><option key={c}>{c}</option>)}</select></td>
      <td>{!d.card&&<select className="filter" value={r.account} onChange={e=>patch({account:e.target.value})}>{options(s.accounts,'Conta')}</select>}{(d.card||r.kind==='payment')&&<><select className="filter" value={r.card} onChange={e=>patch({card:e.target.value})}>{options(s.cards,'Cartão')}</select><input className="filter" type="month" value={r.kind==='payment'?r.paymentMonth:r.bill} onChange={e=>patch(r.kind==='payment'?{paymentMonth:e.target.value}:{bill:e.target.value})}/></>}{r.kind==='transfer'&&<select className="filter" value={r.destination} onChange={e=>patch({destination:e.target.value})}>{options(s.accounts,r.signed>0?'Conta de origem':'Conta de destino')}</select>}{['invest','withdraw'].includes(r.kind)&&<select className="filter" value={r.investment} onChange={e=>patch({investment:e.target.value})}>{options(s.investments,'Investimento')}</select>}</td>
      <td><select className="filter" value={r.owner} onChange={e=>patch({owner:e.target.value})}><option value="">Responsável</option>{s.config.names.map((n,i)=><option key={i} value={i}>{n}</option>)}</select><select className="filter" value={r.person} onChange={e=>patch({person:e.target.value})}><option value="shared">Casal</option>{s.config.names.map((n,i)=><option key={i} value={i}>Individual · {n}</option>)}</select></td>
      <td><b>{reviewLabel(z)}</b>{possible&&!exact.length?<><small>{cross?'Também em '+cross:''}</small>{matching.slice(0,4).map(x=><small key={x.id} style={{display:'block'}}>{x.name} · {money(x.amount)} · {x.date}</small>)}<select className="filter" value={r.decision} onChange={e=>patch({decision:e.target.value,enabled:true})}><option value="new">Revisar (não importar)</option><option value="new-confirmed">São operações diferentes</option>{matching.map(x=><option key={x.id} value={'link:'+x.id}>Vincular: {x.name}</option>)}</select></>:null}</td>
    </tr>})}</tbody></table></div>
    {confirming&&<div className="notice" role="status">Confirmar {selected.length} movimentações revisadas? <button type="button" className="btn" onClick={()=>setConfirming(false)}>Voltar à revisão</button></div>}
    <div className="actions setup-actions"><button className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" disabled={busy||saving||loading||!selected.length} onClick={submit}>{saving?'Salvando…':confirming?'Confirmar importação':'Revisar e importar ('+selected.length+')'}</button></div></>}
    </>}
  </div></div>;
}

function StatementCheck({doc}){
 const t=statementTotals(doc.rows)
 return <div aria-live="polite">
 {[[t.credits,'entradas','incoming'],[t.debits,'saídas','outgoing']].map(([n,label,key])=>
   <div key={key}><b>{n} {label} · {money(t[key])}</b>
   {doc[key]!=null&&<small> · Extrato {money(doc[key])} · Diferença {money(t[key]-doc[key])}</small>}</div>)}
 {!!doc.mismatches?.length&&<p className="alert">Subtotais divergentes em {doc.mismatches.join(', ')}</p>}
 </div>
}
