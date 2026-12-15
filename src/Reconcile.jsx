
import React,{useState} from 'react';
import {money,today,monthLabel,cardCredit} from './finance';
import {accountPosition,invoiceSummary} from './cardLedger';
import {MoneyInput} from './MoneyInput';
const cp=x=>JSON.parse(JSON.stringify(x||{}));
const dateOK=d=>!!d&&d<=today();
const latest=(list,date=today())=>(list||[]).filter(x=>x.date<=date).sort((a,b)=>a.date.localeCompare(b.date)||String(a.at).localeCompare(String(b.at))).at(-1);
function BankRow({s,a,busy,onSave,onEdit}){
  const p=accountPosition(s,a),[date,setDate]=useState(today()),[amount,setAmount]=useState(p.current),[open,setOpen]=useState(false),[error,setError]=useState('');
  const historical=accountPosition(s,{...a,balanceReviews:(a.balanceReviews||[]).filter(r=>r.date<date)},date);
  const owner=s.config.names[Number(a.holder)]||'Compartilhada';
  const save=async()=>{
    if(!dateOK(date)||!Number.isSafeInteger(amount)){setError('Informe data e saldo válidos.');return;}
    if(!confirm('Confirmar saldo de fechamento de '+a.name+' em '+date+'? Movimentações posteriores continuarão sendo somadas. Nenhum lançamento será criado.'))return;
    const ok=await onSave(n=>{const x=n.accounts.find(x=>x.id===a.id);x.balanceReviews=[...(x.balanceReviews||[]),{date,amount,at:new Date().toISOString()}];});
    if(ok){setOpen(false);setError('');}else setError('Não foi possível salvar.');
  };
  return <div className="reconcile-record">
    <div className="sectionhead"><div><b>{a.name}</b><small className="credit-note">{owner} · {a.bank||'Conta'}</small></div><strong>{money(p.current)}</strong></div>
    <div className="line"><span>Saldo pelo histórico original</span><b>{money(p.original)}</b></div>
    {p.ref?<><div className="line"><span>Saldo confirmado em {p.ref.date}</span><b>{money(p.ref.amount)}</b></div><div className="line"><span>Movimentos após a referência</span><b>{money(p.current-p.ref.amount)}</b></div></>:<p className="footnote">Ainda sem referência bancária confirmada.</p>}
    <button className="btn" type="button" onClick={()=>setOpen(v=>!v)}>{open?'Recolher':'Conciliar saldo'}</button>
    {open&&<><div className="formgrid"><label className="field">Data do saldo (fim do dia)<input type="date" max={today()} value={date} onChange={e=>setDate(e.target.value)}/></label><label className="field">Saldo informado pelo banco<MoneyInput value={amount} allowNegative onChange={setAmount}/></label></div>
    <div className="line"><span>Calculado antes da nova referência</span><b>{money(historical.current)}</b></div><div className="line"><span>Diferença (banco − cadastro)</span><b>{money(amount-historical.current)}</b></div><p className="footnote">Diferença não equivale a receita ou despesa. Confira as movimentações, os saldos iniciais e as contas vinculadas.</p>
    <div className="actions"><button className="btn primary" disabled={busy} onClick={save}>Confirmar saldo</button><button className="btn" onClick={()=>onEdit('accounts',a)}>Editar conta</button></div>
    {(a.balanceReviews||[]).length>0&&<details><summary>Histórico de referências</summary>{[...a.balanceReviews].reverse().map(r=><div className="line" key={r.at}><span>{r.date} · {money(r.amount)}</span><button className="btn" disabled={busy} onClick={()=>{if(confirm('Remover somente esta referência, preservando os lançamentos?'))onSave(n=>{const x=n.accounts.find(x=>x.id===a.id);x.balanceReviews=x.balanceReviews.filter(v=>v.at!==r.at);});}}>Remover</button></div>)}</details>}
    <details><summary>Movimentações consideradas ({p.movements.length})</summary><div className="tablewrap"><table><thead><tr><th>Descrição</th><th>Data</th><th>Movimento</th></tr></thead><tbody>{p.movements.map(x=><tr key={x.id}><td>{x.name} {x.generated?'(recorrente)':''}</td><td>{x.date}</td><td>{money(x.delta)}</td></tr>)}</tbody></table></div></details></>}
    {error&&<div className="alert">{error}</div>}
  </div>;
}
function BillRow({s,card,month,busy,onSave,onCard}){
  const d=invoiceSummary(s,card,month),list=card.creditReview?.billReferences?.[month]||[],ref=latest(list);
  const [open,setOpen]=useState(false),[date,setDate]=useState(today()),[amount,setAmount]=useState(ref?.amount??d.remaining),[apply,setApply]=useState(false),[error,setError]=useState('');
  const without=(when)=>({...s,cards:s.cards.map(c=>c.id===card.id?{...c,creditReview:{...c.creditReview,billReferences:{...c.creditReview?.billReferences,[month]:(c.creditReview?.billReferences?.[month]||[]).filter(r=>r.date<when)}}}:c)});
  const audit=cardCredit(without(date),card.id,date);
  const expected=audit.bills.find(b=>b.month===month)?.unpaid||0;
  const difference=amount-expected;
  const save=async()=>{
    if(!dateOK(date)||!Number.isSafeInteger(amount)||amount<0){setError('Informe data e saldo em aberto válidos.');return;}
    if(!confirm(apply?'Confirmar o saldo em aberto observado no banco como base da dívida nesta competência? O histórico não será modificado. Pagamentos até a referência não serão abatidos novamente.':'Salvar apenas a referência para comparação, sem modificar o cálculo?'))return;
    const ok=await onSave(n=>{const c=n.cards.find(c=>c.id===card.id);c.creditReview={...(c.creditReview||{})};const refs={...(c.creditReview.billReferences||{})};refs[month]=[...(refs[month]||[]),{date,amount,apply,at:new Date().toISOString()}];c.creditReview.billReferences=refs;});
    if(ok){setOpen(false);setError('');}else setError('Não foi possível salvar.');
  };
  return <div className="reconcile-record">
    <div className="sectionhead"><div><b>{card.name}</b><small className="credit-note">{s.config.names[Number(card.holder)]||'Compartilhado'} · {monthLabel(month)}</small></div><strong>{money(d.remaining)}</strong></div>
    <div className="line"><span>Compras e encargos cadastrados (competência)</span><b>{money(d.purchases+d.fees-d.credits)}</b></div>
    <div className="line"><span>Pagamentos registrados na fatura</span><b>{money(d.paid)}</b></div>
    {d.covered&&<p className="footnote">Esta competência foi abrangida por um resumo oficial posterior. Saldo zero aqui não é prova de quitação individual.</p>}
    {ref&&<><div className="line"><span>Saldo informado em {ref.date}</span><b>{money(ref.amount)}</b></div><div className="line"><span>Diferença na data, antes da referência</span><b>{money(ref.amount-(cardCredit(without(ref.date),card.id,ref.date).bills.find(b=>b.month===month)?.unpaid||0))}</b></div><small className="credit-note">{ref.apply?'Referência adotada no cálculo da dívida, quando não abrangida por resumo posterior.':'Apenas comparação; não altera dívida.'}</small></>}
    <div className="actions"><button className="btn" onClick={()=>setOpen(v=>!v)}>{open?'Recolher':'Conciliar fatura'}</button><button className="btn" onClick={onCard}>Revisar compras, pagamentos e limite</button></div>
    {open&&<><div className="formgrid"><label className="field">Data da conferência (fim do dia)<input type="date" max={today()} value={date} onChange={e=>setDate(e.target.value)}/></label><label className="field">Saldo em aberto real<MoneyInput value={amount} onChange={setAmount}/></label></div>
    <div className="line"><span>Calculado antes da nova referência</span><b>{money(expected)}</b></div><div className="line"><span>Diferença (banco − cadastro)</span><b>{money(difference)}</b></div>
    <p className="footnote">Para fatura já paga, informe zero. Confira a data e os registros antes de adotar a referência. Não altera compras, orçamento, receitas ou saldo bancário. Pagamentos posteriores à data ainda reduzem a dívida.</p>
    <label className="nubank-check"><input type="checkbox" checked={apply} onChange={e=>setApply(e.target.checked)}/> Confirmar este saldo como base de dívida, após revisão</label>
    <button className="btn primary" disabled={busy} onClick={save}>Salvar conciliação</button>
    {!!list.length&&<details><summary>Histórico de referências</summary>{[...list].reverse().map(r=><div className="line" key={r.at}><span>{r.date} · {money(r.amount)} · {r.apply?'Base confirmada':'Comparação'}</span><button className="btn" disabled={busy} onClick={()=>{if(confirm('Remover esta referência?'))onSave(n=>{const c=n.cards.find(c=>c.id===card.id);c.creditReview.billReferences[month]=c.creditReview.billReferences[month].filter(x=>x.at!==r.at);});}}>Remover</button></div>)}</details>}
    <details><summary>Obrigações e pagamentos identificados</summary>{audit.items.filter(x=>x.month===month).map(x=><div className="line" key={x.key}><span>{x.name}{x.total>1?' · '+x.part+'/'+x.total:''}<small className="credit-note">{x.excluded||x.origin}</small></span><b>{money(x.remaining)}</b></div>)}{audit.payments.filter(x=>x.month===month).map(x=><div className="line" key={x.id}><span>{x.name}<small className="credit-note">{x.reason||'Aplicado'} · {x.date}</small></span><b>{money(x.amount)}</b></div>)}</details></>}
    {error&&<div className="alert">{error}</div>}
  </div>;
}
export function Reconcile({s,month,busy,onSave,onEdit,onCard,onClose}){
  const [billMonth,setBillMonth]=useState(month);
  const missing=s.entries.filter(x=>x.status==='paid'&&x.date<=today()&&!x.account&&['income','payment','invest','withdraw','transfer','expense'].includes(x.type)&&!(x.type==='expense'&&x.card));
  return <div className="overlay"><div className="dialog reconcile-dialog"><div className="sectionhead"><div><h2>Conciliação financeira</h2><p className="muted">Compare os valores cadastrados com os aplicativos bancários.</p></div><button className="btn" onClick={onClose}>Fechar</button></div>
  <div className="notice">Saldos bancários são posições de caixa; faturas são obrigações. Referências não criam movimentações e não alteram o orçamento histórico. Use o fim do dia de referência para evitar dupla contagem.</div>
  <h3>Contas bancárias</h3><div className="line"><span>Total atual estimado</span><b>{money(s.accounts.reduce((n,a)=>n+accountPosition(s,a).current,0))}</b></div>
  <div className="actions"><button className="btn" onClick={()=>onEdit('accounts',{})}>Cadastrar conta</button></div>
  <div className="reconcile-grid">{s.accounts.map(a=><BankRow key={a.id} s={s} a={a} busy={busy} onSave={onSave} onEdit={onEdit}/>)}</div>
  {!!missing.length&&<details><summary>{missing.length} movimentação(ões) realizadas sem conta vinculada</summary><p className="footnote">Podem explicar diferenças de caixa. Revise antes de vincular.</p>{missing.map(x=><div className="line" key={x.id}><span>{x.name} · {x.date} · {money(x.amount)}</span><button className="btn" onClick={()=>onEdit('entries',x)}>Revisar</button></div>)}</details>}
  <div className="sectionhead"><h3>Faturas e cartões</h3><label className="field">Competência<input type="month" value={billMonth} onChange={e=>setBillMonth(e.target.value||month)}/></label></div>
  <div className="line"><span>Saldo em aberto identificado no mês</span><b>{money(s.cards.reduce((n,c)=>n+invoiceSummary(s,c,billMonth).remaining,0))}</b></div>
  <div className="reconcile-grid">{s.cards.map(c=><BillRow key={c.id+'|'+billMonth} s={s} card={c} month={billMonth} busy={busy} onSave={onSave} onCard={()=>onCard(c.id,billMonth)}/>)}</div>
  <p className="footnote">Para conciliar o limite disponível informado pelo banco, abra Revisar compras, pagamentos e limite e use a seção Conciliação com o banco do cartão.</p>
  </div></div>;
}
