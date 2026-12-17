
import React,{useState} from 'react';
import {money,scheduledRows as monthRows,shift,id,sum,today} from './finance';
import {MoneyInput} from './MoneyInput';
import {normalize} from './nubank';
import {readDocument,validMonth,reconciliation,categoryFor} from './bankImport.js';
const kinds={review:'Revisar natureza',expense:'Despesa / compra',income:'Receita',payment:'Pagamento de fatura',refund:'Estorno / reembolso',transfer:'Transferência entre contas',invest:'Aporte',withdraw:'Resgate'};
const options=(xs,none='Selecionar')=><><option value="">{none}</option>{xs.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</>;
const diffDays=(a,b)=>Math.abs(new Date(a)-new Date(b))/86400000;
const closeName=(a,b)=>{a=normalize(a);b=normalize(b);return !!a&&!!b&&(a===b||a.includes(b)||b.includes(a));};
const copy=x=>JSON.parse(JSON.stringify(x));
export function BankImport({state:s,month,user,busy,error,onClose,onSave}){
  const [docs,setDocs]=useState([]),[problems,setProblems]=useState([]),[loading,setLoading]=useState(false),[mapping,setMapping]=useState(null),[bulk,setBulk]=useState({}),[local,setLocal]=useState('');
  const [tab,setTab]=useState('import');
  const [selectedDocs,setSelectedDocs]=useState([]);
  const history=s.importHistory||[];
  async function load(e){
    setLoading(true);setLocal('');const files=Array.from(e.target.files||[]).slice(0,12),parsed=[],errs=[],seen=new Set([...history.map(h=>h.hash),...docs.map(d=>d.hash)]);
    for(const f of files){
      try{
        const d=await readDocument(f,mapping);
        if(seen.has(d.hash)){errs.push(f.name+': documento idêntico já importado ou selecionado.');continue;}
        seen.add(d.hash);
        const target=d.card?s.cards.find(c=>/nubank|\bnu\b/i.test(c.name+' '+c.bank))?.id||'':s.accounts.find(a=>/banco do brasil|\bbb\b/i.test(a.name+' '+a.bank)&&(!/poupan/i.test(d.bank)||/poupan/i.test(a.name)))?.id||'';
        parsed.push({...d,target,month:d.month||month,rows:d.rows.map(r=>({...r,name:r.name.slice(0,200),category:categoryFor(s,r),person:'shared',owner:'',account:d.card?'':target,card:d.card?target:'',bill:d.month||month,paymentMonth:r.paymentMonth||shift(d.month||month,-1),investment:'',destination:'',enabled:!r.invalid&&!['review','invest','withdraw'].includes(r.kind)&&!r.splitReview,decision:'new'}))});
      }catch(ex){errs.push(f.name+': '+ex.message);}
    }
    setDocs(x=>[...x,...parsed]);setProblems(x=>[...x,...errs]);setLoading(false);e.target.value='';
  }
  const edit=(hash,key,patch)=>setDocs(ds=>ds.map(d=>d.hash===hash?{...d,rows:d.rows.map(r=>r.key===key?{...r,...patch}:r)}:d));
  const updateDoc=(hash,patch)=>setDocs(ds=>ds.map(d=>d.hash===hash?{...d,...patch,rows:d.rows.map(r=>({...r,...(patch.target!==undefined?(d.card?{card:patch.target}:{account:patch.target}):{}),...(patch.month?{bill:patch.month,paymentMonth:shift(patch.month,-1)}:{})}))}:d));
  function candidates(d,r){
    const targetMonth=d.card?r.bill:r.date.slice(0,7);
    const generated=monthRows(s,targetMonth).filter(x=>x.generated);
    if(!d.card&&r.kind==='income'){
      const months=new Set([shift(targetMonth,-1),shift(targetMonth,1),...Object.entries(s.overrides||{}).filter(([k,o])=>/^(salary-|income-)/.test(k)&&o.status==='paid'&&!o.hidden&&o.date?.slice(0,7)===targetMonth).map(([k])=>k.slice(-7))]);
      for(const m of months)generated.push(...monthRows(s,m).filter(x=>x.generated&&x.type==='income'));
    }
    const effectiveIncome=monthRows(s,targetMonth).filter(x=>x.incomeSource&&!x.generated);
    const ledger=[...new Map([...s.entries,...effectiveIncome,...generated].map(x=>[x.id,x])).values()];
    const exact=ledger.filter(x=>x.importFingerprint===fingerprint(d,r)||x.linkedImports?.includes(fingerprint(d,r))||(!d.card&&r.bankId&&r.bankId!=='9903'&&x.bankDocument===r.bankId&&x.account===r.account&&x.date===r.date&&Math.abs(x.amount)===r.amount&&normalize(x.importOriginal)===normalize(r.title)&&x.importOrdinal===r.ordinal));
    const matching=ledger.filter(x=>{
      if(exact.includes(x))return false;
      if(r.kind==='payment')return x.type==='payment'&&(!r.card||x.card===r.card)&&Math.abs(x.amount-r.amount)<=1&&diffDays(x.date,r.date)<=3;
      if(d.card&&r.total>1&&r.kind==='expense'&&x.card===r.card&&x.type==='expense'&&Number(x.originalParts||x.parts||1)===r.total){
        const p=monthRows(s,r.bill).find(t=>t.source===x.id&&t.part===r.part);
        return p&&closeName(x.name,r.name)&&Math.abs(p.amount-r.amount)<=10;
      }
      if(d.card&&x.card!==r.card)return false;
      if(!d.card&&r.account&&x.account&&x.account!==r.account)return false;
      const amt=x.card&&x.type==='expense'&&!x.generated?monthRows(s,r.bill).find(t=>t.source===x.id)?.amount:x.amount;
      if(d.card&&r.kind==='expense'&&r.total===1&&x.type==='expense'&&x.cardMode==='recurring'&&closeName(x.name,r.name)&&Math.abs((amt||0)-r.amount)<=1)return true;
      if(d.card&&x.generated&&r.kind==='expense'&&r.total===1&&x.type==='expense'&&closeName(x.name,r.name)&&Math.abs(x.amount-r.amount)<=1)return true;
      return Math.abs(Math.abs(amt||0)-r.amount)<=1&&diffDays(x.chargeDate||x.date,r.date)<=3&&x.type===(r.kind==='refund'?'expense':r.kind);
    });
    return {exact,matching};
  }
  function fingerprint(d,r){return JSON.stringify([d.hash,r.key]);}
  const sortedDocs=[...docs].sort((a,b)=>Number(b.card)-Number(a.card)||a.month.localeCompare(b.month));
  const all=sortedDocs.flatMap(d=>d.rows.map(r=>({d,r,...candidates(d,r)})));
  const batchDuplicates=new Map();
  for(const z of all){const k=JSON.stringify([z.r.card||z.r.account,z.r.kind,z.r.date,z.r.amount,normalize(z.r.title),z.r.part,z.r.ordinal]);const prev=batchDuplicates.get(k);if(prev&&prev.d.hash!==z.d.hash)z.cross=prev.d.filename;else batchDuplicates.set(k,z);}
  // Different statement months can describe the same installment series.
  // Show the match during review and reconcile the exact posted amount at commit.
  for(const z of all){
    if(!z.d.card||z.r.kind!=='expense'||z.r.total<=1)continue;
    const earlier=all.filter(y=>y.d.hash!==z.d.hash&&y.d.card&&y.r.card===z.r.card&&y.r.kind==='expense'&&y.r.total===z.r.total&&y.r.part<z.r.part&&shift(y.r.bill,z.r.part-y.r.part)===z.r.bill&&normalize(y.r.name)===normalize(z.r.name)&&Math.abs(y.r.amount-z.r.amount)<=10);
    if(earlier.length)z.series=earlier.map(y=>y.d.filename).join(', ');
  }
  const selected=all.filter(z=>z.r.enabled&&!z.r.invalid&&!z.exact.length&&(!z.matching.length&&!z.cross||z.r.decision==='new-confirmed'||z.r.decision.startsWith('link:')));
  const count=(p)=>all.filter(p).length;
  const applyBulk=()=>{setDocs(ds=>ds.map(d=>({...d,rows:d.rows.map(r=>selectedDocs.includes(d.hash+'|'+r.key)?{...r,...bulk}:r)})));setBulk({});};
  async function submit(){
    setLocal('');if(!selected.length){setLocal('Selecione lançamentos válidos e resolva as possíveis duplicidades.');return;}
    const next=copy(s);next.importHistory=[...history];next.statementSnapshots=[...(s.statementSnapshots||[])];
    const changed=new Set();
    for(const d of sortedDocs){
      const chosen=selected.filter(z=>z.d.hash===d.hash);
      if(!chosen.length)continue;
      const batch=id(),created=[],updates=[];
      for(const {r,matching} of chosen){
        if(!r.name.trim()||!r.date||!Number.isSafeInteger(r.amount)||r.amount<=0||r.kind==='review'){setLocal('Revise descrição, valor, data e natureza.');return;}
        if((d.card||r.kind==='payment')&&(!s.cards.some(c=>c.id===r.card)||!validMonth(r.kind==='payment'?r.paymentMonth:r.bill))){setLocal('Informe cartão e mês de referência.');return;}
        if(!d.card&&!s.accounts.some(a=>a.id===r.account)){setLocal('Selecione a conta bancária de cada lançamento.');return;}
        if(r.kind==='transfer'&&(!r.account||!r.destination||r.account===r.destination||!s.accounts.some(a=>a.id===r.destination))){setLocal('Informe as duas contas da transferência.');return;}
        if(['invest','withdraw'].includes(r.kind)&&!s.investments.some(a=>a.id===r.investment)){setLocal('Selecione o investimento correspondente.');return;}
        const first=d.card?r.bill:r.date.slice(0,7);
        const periods=[r.date.slice(0,7),first,...(r.kind==='payment'?[r.paymentMonth]:[]),...((d.card&&r.kind==='expense')?Array.from({length:r.total-r.part+1},(_,i)=>shift(first,i)):[])];
        if(periods.some(m=>s.closed.includes(m))){setLocal('Uma movimentação afeta mês encerrado. Reabra-o em Relatórios.');return;}
        if(r.decision.startsWith('link:')){
          const target=r.decision.slice(5);
          const existing=next.entries.find(x=>x.id===target);
          const candidate=matching.find(x=>x.id===target);
          const touch=target+(d.card&&r.kind==='expense'&&r.total>1?'|'+r.bill:'');
          if(!candidate||changed.has(touch)){setLocal('Correspondência já utilizada neste lote. Revise a duplicidade.');return;}
          if(existing){
            const before=copy(existing);
            if(d.card&&r.kind==='expense'&&r.total>1){
              existing.installmentActuals={...(existing.installmentActuals||{}),[r.bill]:r.amount};
            }else if(d.card&&r.kind==='expense'&&existing.cardMode==='recurring'){existing.status='paid';existing.posted=true;}
            else if(r.kind==='payment'&&!d.card){existing.account=r.account;}
            else if(r.kind==='payment'&&d.card){existing.card=r.card;existing.billMonth=r.paymentMonth;}
            if(!d.card&&r.kind==='income'){existing.status='paid';existing.date=r.date;existing.amount=r.amount;existing.account=r.account;if(candidate.incomeOccurrence){existing.recurringOccurrenceId=candidate.incomeOccurrence;existing.recurringKind='income';next.overrides[candidate.incomeOccurrence]={...next.overrides[candidate.incomeOccurrence],hidden:true};}}
            existing.linkedImports=[...(existing.linkedImports||[]),fingerprint(d,r)];
            updates.push({id:existing.id,before,after:copy(existing)});changed.add(touch);
          }else if(candidate.generated){
            const before=next.overrides[target]||null;
            const after={...(before||{}),status:'paid',amount:r.amount,account:r.account||candidate.account||'',...(candidate.type==='income'?{name:candidate.name,category:candidate.category,person:candidate.person,date:r.date,plannedAmount:candidate.plannedAmount??candidate.amount}:{}),linkedImports:[...(before?.linkedImports||[]),fingerprint(d,r)],...(candidate.card?{posted:true,chargeDate:r.date,billMonth:r.bill}:{})};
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
          const candidates=next.entries.filter(x=>x.type==='payment'&&x.card===r.card&&!x.account&&x.amount===r.amount&&diffDays(x.date,r.date)<=3&&x.importBatch!==batch);
          if(candidates.length>1){setLocal('Pagamento ambíguo. Importe os documentos separadamente e confirme a correspondência.');return;}
          if(candidates.length===1){const x=candidates[0],before=copy(x);x.account=r.account;x.linkedImports=[...(x.linkedImports||[]),fingerprint(d,r)];updates.push({id:x.id,before,after:copy(x)});continue;}
        }
        const n=r.kind==='refund'?'expense':r.kind,parts=d.card&&r.kind==='expense'?r.total-r.part+1:1;
        const e={id:id(),name:r.name.trim(),date:r.date,type:n,amount:(r.kind==='refund'?-1:1)*r.amount*parts,category:r.category,person:r.person,owner:r.owner,account:r.account||'',card:d.card||r.kind==='payment'?r.card:'',destination:r.destination||'',investment:r.investment||'',status:d.card&&r.kind!=='payment'?'pending':'paid',method:d.card?'Cartão de crédito':'Transferência bancária',parts,importBatch:batch,importFingerprint:fingerprint(d,r),importOriginal:r.title.slice(0,200),bankDocument:r.bankId||'',importOrdinal:r.ordinal,financialFee:/^iof|juros|taxa|tarifa/.test(normalize(r.title))};
        if(e.type==='payment')e.billMonth=r.paymentMonth;
        if(e.type==='transfer'&&r.signed>0&&!d.card){e.account=r.destination;e.destination=r.account;}
        if(d.card&&e.type==='expense'){e.first=r.bill;e.originalParts=r.kind==='refund'?1:r.total;e.paidBefore=r.kind==='refund'?0:r.part-1;e.setupImported=true;e.importedObligation=true;if(r.kind==='expense'&&r.total>1)e.installmentActuals={[r.bill]:r.amount};}
        next.entries.push(e);created.push(e.id);
      }
      if(d.summary&&d.target&&validMonth(d.month)){
        if(next.statementSnapshots.some(x=>x.card===d.target&&x.month===d.month)){setLocal('Já existe resumo oficial para esta fatura. Desfaça a importação anterior antes de substituir o resumo.');return;}
        next.statementSnapshots.push({batch,card:d.target,month:d.month,summary:d.summary});
      }
      next.importHistory.push({id:batch,hash:d.hash,name:d.filename.slice(0,180),bank:d.bank,month:d.month,user:user.name||user.email||'Integrante',date:new Date().toISOString(),count:created.length,linked:updates.length,skipped:d.rows.length-chosen.length,total:sum(chosen.map(z=>({amount:z.r.amount}))),created,updates});
    }
    if(!confirm('Confirmar '+selected.length+' movimentações revisadas?'))return;
    await onSave(next,selected.length);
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
    <p className="footnote">{d.rows.length} movimentações · líquido no documento: {money(rec.net)}{rec.official!=null?' · calculado '+money(rec.calculated)+' · oficial '+money(rec.official)+' · diferença '+money(rec.delta):' · sem saldo oficial completo'}{rec.linesDelta!=null?' · diferença pelas linhas '+money(rec.linesDelta):''}</p>
    {d.card&&<p className="footnote">Parcelas restantes são obrigações já assumidas. Confira a correspondência de cada parcela prevista; o limite de novas compras não bloqueia a importação.</p>}</div>})}
    {!!all.length&&<>
    <div className="grid"><div className="metric">Identificados<strong>{all.length}</strong></div><div className="metric">Confirmados<strong>{selected.length}</strong><small>{money(sum(selected.map(z=>({amount:z.r.amount}))))}</small></div><div className="metric">Já cadastrados<strong>{count(z=>z.exact.length)}</strong></div><div className="metric">Possíveis duplicatas / revisão<strong>{count(z=>z.matching.length||z.cross||z.r.kind==='review')}</strong></div><div className="metric">Inválidos<strong>{count(z=>z.r.invalid)}</strong></div></div>
    <div className="actions"><button className="btn" onClick={()=>setSelectedDocs(all.map(z=>z.d.hash+'|'+z.r.key))}>Selecionar todas para edição</button><select className="filter" value={bulk.category||''} onChange={e=>setBulk({...bulk,category:e.target.value})}><option value="">Categoria em lote</option>{s.categories.map(c=><option key={c}>{c}</option>)}</select><select className="filter" value={bulk.kind||''} onChange={e=>setBulk({...bulk,kind:e.target.value})}><option value="">Tipo em lote</option>{Object.entries(kinds).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select><select className="filter" value={bulk.account||''} onChange={e=>setBulk({...bulk,account:e.target.value})}>{options(s.accounts,'Conta em lote')}</select><select className="filter" value={bulk.card||''} onChange={e=>setBulk({...bulk,card:e.target.value})}>{options(s.cards,'Cartão em lote')}</select><button className="btn" onClick={applyBulk}>Aplicar aos selecionados</button></div>
    <div className="tablewrap import-review"><table><thead><tr>{['Importar / lote','Original / edição','Data / valor','Natureza / categoria','Conta / cartão','Responsável / origem','Verificação'].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{all.map(z=>{const {d,r,exact,matching,cross}=z;const key=d.hash+'|'+r.key,possible=!!matching.length||!!cross;const patch=p=>edit(d.hash,r.key,p);return <tr key={key} className={r.invalid?'import-invalid':exact.length?'import-existing':possible||r.kind==='review'?'import-review-needed':'import-new'}>
      <td><label><input type="checkbox" checked={r.enabled&&!exact.length&&!r.invalid&&(!possible||r.decision!=='new')} disabled={!!exact.length||r.invalid} onChange={e=>patch({enabled:e.target.checked})}/> Importar</label><br/><label><input type="checkbox" checked={selectedDocs.includes(key)} onChange={e=>setSelectedDocs(xs=>e.target.checked?[...xs,key]:xs.filter(x=>x!==key))}/> Lote</label></td>
      <td><small>{r.title}</small><small>{r.signed<0?'Saída / crédito no cartão':'Entrada / débito no cartão'}</small><input className="filter" value={r.name} onChange={e=>patch({name:e.target.value})}/>{r.total>1&&<small>Parcela {r.part}/{r.total}</small>}{z.series&&<small>Continuação de série: {z.series}. O valor previsto será atualizado se houver uma correspondência única.</small>}{r.splitReview&&<small>Pagamento pode liquidar mais de uma fatura. Confirme a referência; divisão entre faturas requer revisão manual.</small>}</td>
      <td><input className="filter" type="date" value={r.date} onChange={e=>patch({date:e.target.value})}/><MoneyInput value={r.amount} onChange={v=>patch({amount:v})}/></td>
      <td><select className="filter" value={r.kind} onChange={e=>patch({kind:e.target.value,enabled:true})}>{Object.entries(kinds).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select><select className="filter" value={r.category} onChange={e=>patch({category:e.target.value})}>{s.categories.map(c=><option key={c}>{c}</option>)}</select></td>
      <td>{!d.card&&<select className="filter" value={r.account} onChange={e=>patch({account:e.target.value})}>{options(s.accounts,'Conta')}</select>}{(d.card||r.kind==='payment')&&<><select className="filter" value={r.card} onChange={e=>patch({card:e.target.value})}>{options(s.cards,'Cartão')}</select><input className="filter" type="month" value={r.kind==='payment'?r.paymentMonth:r.bill} onChange={e=>patch(r.kind==='payment'?{paymentMonth:e.target.value}:{bill:e.target.value})}/></>}{r.kind==='transfer'&&<select className="filter" value={r.destination} onChange={e=>patch({destination:e.target.value})}>{options(s.accounts,r.signed>0?'Conta de origem':'Conta de destino')}</select>}{['invest','withdraw'].includes(r.kind)&&<select className="filter" value={r.investment} onChange={e=>patch({investment:e.target.value})}>{options(s.investments,'Investimento')}</select>}</td>
      <td><select className="filter" value={r.owner} onChange={e=>patch({owner:e.target.value})}><option value="">Responsável</option>{s.config.names.map((n,i)=><option key={i} value={i}>{n}</option>)}</select><select className="filter" value={r.person} onChange={e=>patch({person:e.target.value})}><option value="shared">Casal</option>{s.config.names.map((n,i)=><option key={i} value={i}>Individual · {n}</option>)}</select></td>
      <td>{r.invalid?'Erro de leitura':exact.length?'Já cadastrado':possible?<><small>{cross?'Também em '+cross:''}</small>{matching.slice(0,4).map(x=><small key={x.id} style={{display:'block'}}>{x.name} · {money(x.amount)} · {x.date}</small>)}<select className="filter" value={r.decision} onChange={e=>patch({decision:e.target.value,enabled:true})}><option value="new">Revisar (não importar)</option><option value="new-confirmed">São operações diferentes</option>{matching.map(x=><option key={x.id} value={'link:'+x.id}>Vincular: {x.name}</option>)}</select></>:r.kind==='review'?'Confirmar natureza':'Novo'}</td>
    </tr>})}</tbody></table></div>
    <div className="actions setup-actions"><button className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" disabled={busy||loading||!selected.length} onClick={submit}>Confirmar {selected.length} lançamentos</button></div></>}
    </>}
  </div></div>;
}
