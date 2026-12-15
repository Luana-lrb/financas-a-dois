
import React,{useState,useMemo} from 'react';
import {FileUp,X,Check,AlertTriangle} from 'lucide-react';
import {money,monthLabel,monthRows,invoicePayments,shift,id,sum,day} from './finance';
import {parseNubank,suggestCategory,normalize,importKey} from './nubank';
const validMonth=m=>/^\d{4}-(0[1-9]|1[0-2])$/.test(m||'');
export function NubankImport({state:s,month,busy,error,onClose,onSave}){
  const [card,setCard]=useState(s.cards.find(c=>/nubank|nu\b/i.test(c.name+' '+c.bank))?.id||s.cards[0]?.id||'');
  const [bill,setBill]=useState(month),[fileName,setFileName]=useState(''),[rows,setRows]=useState([]),[edits,setEdits]=useState({}),[problem,setProblem]=useState('');
  const [forecast,setForecast]=useState(true),[reading,setReading]=useState(false);
  const cardName=s.cards.find(c=>c.id===card)?.name||'';
  const existing=useMemo(()=>card&&validMonth(bill)?monthRows(s,bill).filter(x=>x.type==='expense'&&x.card===card):[],[s,card,bill]);
  const keys=useMemo(()=>new Set(s.entries.filter(x=>x.nubankImportKey).map(x=>x.nubankImportKey)),[s]);
  function defaults(r){
    const paymentMonth=shift(bill,-1);
    const key=importKey(card,bill,r);
    const exact=keys.has(key);
    const candidates=r.kind==='payment'?
      s.entries.filter(x=>x.type==='payment'&&x.card===card&&x.amount===r.amount&&(x.date===r.date||(x.billMonth||x.date.slice(0,7))===paymentMonth)):
      existing.filter(x=>Math.abs(x.amount-r.amount)<=1);
    const strong=candidates.some(x=>normalize(x.name)===normalize(r.name)&&(r.totalParts===1||Number(x.part)===r.part));
    return {name:r.name||r.title,category:suggestCategory(r.name,s.categories),person:'shared',paymentMonth,selected:!exact&&!candidates.length&&!r.invalid&&r.kind!=='unsupported',exact,candidates,strong};
  }
  const reviewed=rows.map(r=>({...r,...defaults(r),...(edits[r.key]||{})}));
  const selected=reviewed.filter(r=>r.selected&&!r.exact&&!r.invalid&&r.kind!=='unsupported');
  const charges=sum(selected.filter(r=>r.kind==='expense'));
  const paid=sum(selected.filter(r=>r.kind==='payment'));
  const future=sum(selected.filter(r=>r.kind==='expense').map(r=>({amount:forecast?r.amount*(r.totalParts-r.part):0})));
  const skipped=reviewed.length-selected.length;
  const change=(key,k,v)=>setEdits(e=>({...e,[key]:{...(e[key]||{}),[k]:v}}));
  async function load(e){
    const file=e.target.files?.[0];if(!file)return;
    setProblem('');setRows([]);setEdits({});setReading(true);
    try{
      if(file.size>2000000)throw Error('Arquivo muito grande. Limite de 2 MB.');
      const parsed=parseNubank(await file.text());
      const inferred=file.name.match(/(20\d{2}-\d{2})-\d{2}/)?.[1];
      if(validMonth(inferred))setBill(inferred);
      setRows(parsed);setFileName(file.name);
    }catch(err){setProblem(err.message||'Não foi possível ler o arquivo.');setFileName('');}
    finally{setReading(false);}
  }
  async function submit(e){
    e.preventDefault();setProblem('');
    if(!card||!validMonth(bill)||!selected.length){setProblem('Escolha o cartão, o mês da fatura e pelo menos uma movimentação.');return;}
    if(s.closed.includes(bill)){setProblem('Mês encerrado. Reabra a fatura em Relatórios.');return;}
    for(const r of selected){
      if(!String(r.name||'').trim()||r.name.length>200){setProblem('Revise as descrições selecionadas (até 200 caracteres).');return;}
      if(r.kind==='payment'&&(!validMonth(r.paymentMonth)||s.closed.includes(r.paymentMonth)||s.closed.includes(r.date.slice(0,7)))){setProblem('Informe um mês de referência aberto para cada pagamento.');return;}
      if(r.kind==='expense'&&Array.from({length:forecast?r.totalParts-r.part+1:1},(_,i)=>shift(bill,i)).some(m=>s.closed.includes(m))){setProblem('Uma compra afeta um mês encerrado. Reabra o período correspondente.');return;}
    }
    if(selected.some(r=>r.candidates.length)&&!confirm('Você selecionou possíveis duplicatas. Confirme somente se forem compras ou pagamentos diferentes dos já registrados.'))return;
    if(!confirm('Importar '+selected.length+' movimentação(ões) para '+cardName+'?'))return;
    const next=JSON.parse(JSON.stringify(s));
    const added=selected.map(r=>{
      const base={id:id(),name:r.name.trim(),card,date:r.date,notes:'Importado de CSV Nubank',nubankImportKey:importKey(card,bill,r),nubankInvoiceMonth:bill,person:r.person,status:'pending',method:'Cartão de crédito'};
      if(r.kind==='payment')return {...base,type:'payment',amount:r.amount,category:'Pagamento de fatura',billMonth:r.paymentMonth,status:'paid',person:'shared',method:'PIX',parts:1};
      const parts=forecast?r.totalParts-r.part+1:1;
      return {...base,type:'expense',amount:r.amount*parts,category:r.category,first:bill,parts,originalParts:r.totalParts,paidBefore:r.part-1,nubankImported:true,nubankInstallmentAmount:r.amount,setupImported:true};
    });
    next.entries.push(...added);
    await onSave(next,added.length,bill);
  }
  return <div className="overlay"><form className="dialog nubank-dialog" onSubmit={submit}>
    <div className="sectionhead"><div><h2 style={{marginBottom:5}}>Importar fatura Nubank</h2><p className="muted" style={{margin:0}}>CSV do cartão de crédito · revise antes de confirmar</p></div><button type="button" className="smallbtn" aria-label="Fechar" disabled={busy} onClick={onClose}><X size={20}/></button></div>
    {(problem||error)&&<div className="alert">{problem||error}</div>}
    {!s.cards.length&&<div className="notice">Cadastre o cartão Nubank em Cartões de crédito antes de importar.</div>}
    <div className="formgrid">
      <label className="field">Cartão de destino<select value={card} onChange={e=>{setCard(e.target.value);setEdits({})}} required><option value="">Selecione</option>{s.cards.map(c=><option value={c.id} key={c.id}>{c.name}</option>)}</select></label>
      <label className="field">Mês de vencimento da fatura<input type="month" value={bill} required onChange={e=>{setBill(e.target.value);setEdits({})}}/></label>
    </div>
    <label className="nubank-drop"><FileUp size={26}/><b>{reading?'Lendo arquivo…':fileName||'Escolher arquivo CSV do Nubank'}</b><span>Selecione a exportação da fatura, não o extrato da conta corrente.</span><input type="file" accept=".csv,text/csv" disabled={busy||reading} onChange={load}/></label>
    {rows.length>0&&<>
      <div className="notice">Confira o mês sugerido pelo nome do arquivo. Pagamentos negativos identificados são vinculados, por padrão, à fatura anterior; altere essa referência se necessário.</div>
      <label className="nubank-check"><input type="checkbox" checked={forecast} onChange={e=>setForecast(e.target.checked)}/> Projetar as parcelas restantes das compras importadas</label>
      <p className="footnote">As parcelas futuras são estimativas de mesmo valor, a partir da parcela informada no CSV. Não criamos parcelas já pagas. Compras já contratadas não são bloqueadas pelo limite de novos parcelamentos.</p>
      <div className="invoice-metrics">
        <div><span>Compras selecionadas na fatura</span><strong>{money(charges)}</strong></div>
        <div><span>Pagamentos selecionados</span><strong>{money(paid)}</strong></div>
        <div><span>Parcelas futuras estimadas</span><strong>{money(future)}</strong></div>
        <div><span>Linhas a importar</span><strong>{selected.length} / {rows.length}</strong><small className="muted"> · {skipped} não selecionadas</small></div>
      </div>
      <div className="tablewrap nubank-table"><table><thead><tr>{['Importar','Data','Descrição','Valor','Parcela / situação','Categoria / referência','Origem'].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>
      {reviewed.map(r=><tr key={r.key} className={r.exact||r.invalid||r.kind==='unsupported'?'nubank-disabled':''}>
        <td><input type="checkbox" aria-label={'Importar '+r.title} checked={!!r.selected&&!r.exact&&!r.invalid&&r.kind!=='unsupported'} disabled={r.exact||r.invalid||r.kind==='unsupported'} onChange={e=>change(r.key,'selected',e.target.checked)}/></td>
        <td>{r.date?r.date.split('-').reverse().join('/'):'—'}</td>
        <td><input className="filter" aria-label={'Descrição '+r.title} value={r.name} maxLength={200} onChange={e=>change(r.key,'name',e.target.value)}/><small className="muted" style={{display:'block'}}>{r.exact?'Já importado':r.invalid||r.kind==='unsupported'?r.reason:r.candidates.length?(r.strong?'Provável duplicata: ':'Possível duplicata: ')+r.candidates.map(x=>x.name).join(', '):'Novo registro'}</small></td>
        <td className="amount">{money(r.amount)}</td>
        <td>{r.kind==='payment'?'Pagamento':r.totalParts>1?r.part+'/'+r.totalParts:r.kind==='unsupported'?'Crédito/estorno':'À vista'}</td>
        <td>{r.kind==='payment'?<input className="filter" type="month" aria-label={'Fatura do pagamento '+r.title} value={r.paymentMonth} onChange={e=>change(r.key,'paymentMonth',e.target.value)}/>:<select className="filter" aria-label={'Categoria '+r.title} value={r.category} onChange={e=>change(r.key,'category',e.target.value)}>{s.categories.map(c=><option key={c}>{c}</option>)}</select>}</td>
        <td>{r.kind==='payment'?'Casal':<select className="filter" aria-label={'Origem '+r.title} value={r.person} onChange={e=>change(r.key,'person',e.target.value)}><option value="shared">Casal</option>{s.config.names.map((n,i)=><option key={i} value={String(i)}>{n}</option>)}</select>}</td>
      </tr>)}
      </tbody></table></div>
      <p className="footnote">Possíveis duplicatas ficam desmarcadas, inclusive quando o nome de uma compra cadastrada manualmente é diferente, mas o valor coincide. Créditos ou estornos não identificados como pagamento não são importados automaticamente.</p>
    </>}
    <div className="actions setup-actions"><button type="button" className="btn" disabled={busy} onClick={onClose}>Cancelar</button><button type="submit" className="btn primary" disabled={busy||reading||!selected.length||!card}><Check size={15}/> {busy?'Importando…':'Confirmar importação ('+selected.length+')'}</button></div>
  </form></div>;
}
