
import React,{useState} from 'react';
import {Pencil,Plus,Trash2,X} from 'lucide-react';
import {money,monthLabel,cardBinding,monthRows,invoicePayments,sum,id,today} from './finance';
import {MoneyInput} from './MoneyInput';
import {invoiceSummary} from './cardLedger';
import {omitBills} from './purchaseCorrection';

export function InvoiceEditor({state:s,cardId,month,busy,error,onClose,onSave,onEditPurchase,onScopeDelete}){
  const card=s.cards.find(x=>x.id===cardId);
  const original=invoicePayments(s,cardId,month).filter(x=>x.billMonth);
  const [payments,setPayments]=useState(()=>original.map(x=>({...x})));
  const [problem,setProblem]=useState('');
  const [dirty,setDirty]=useState(false);
  const [removed,setRemoved]=useState([]);
  const closed=s.closed.includes(month);
  const originalIdsForPreview=new Set(original.map(x=>x.id));
  const applyRemoved=next=>{
    for(const x of monthRows(s,month).filter(x=>x.card===cardId&&x.type==='expense'&&removed.includes(x.id))){
      if(x.generated)next.overrides[x.id]={...next.overrides[x.id],hidden:true};
      else next.entries=next.entries.map(t=>t.id===(x.source||x.id)?omitBills(t,[month]):t);
    }
    return next;
  };
  const preview=applyRemoved({...s,overrides:{...s.overrides},entries:[...s.entries.filter(x=>!originalIdsForPreview.has(x.id)),...payments.filter(x=>x.date&&x.amount>0)]});
  const detail=invoiceSummary(preview,card,month);
  const charges=detail.rows.filter(x=>!detail.forecasts.includes(x));
  const total=detail.final;
  const outstanding=detail.remaining;
  const current=payments.filter(x=>x.card===cardId&&x.billMonth===month);
  const paid=detail.paid;
  const pending=sum(current.filter(x=>x.status!=='paid'||x.date>today()));
  const status=outstanding===0?(detail.covered?'Abrangida por fatura posterior':detail.reference?.apply||detail.confirmed?'Saldo conferido':'Sem saldo em aberto identificado'):paid>0?'Parcialmente paga':'Em aberto';
  const set=(pid,key,value)=>{
    setPayments(xs=>xs.map(x=>x.id===pid?{...x,[key]:value,...(key==='card'?{account:cardBinding(s,value).account?.id||''}:{})}:x));
    setDirty(true);
  };
  const add=()=>{
    setPayments(xs=>[...xs,{id:id(),name:'Pagamento '+(card?.name||'cartão'),type:'payment',card:cardId,billMonth:month,date:today(),amount:Math.max(0,outstanding-pending),status:'paid',method:'PIX',account:cardBinding(s,cardId).account?.id||'',person:'shared',parts:1,notes:''}]);
    setDirty(true);
  };
  const remove=pid=>{
    if(confirm('Excluir este registro de pagamento da fatura?')){
      setPayments(xs=>xs.filter(x=>x.id!==pid));setDirty(true);
    }
  };
  const close=()=>{if(!busy&&(!dirty||confirm('Descartar as alterações não salvas desta fatura?')))onClose();};
  const locked=x=>s.closed.includes(x.billMonth||x.date.slice(0,7))||s.closed.includes(x.date.slice(0,7));
  async function submit(e){
    e.preventDefault();setProblem('');
    if(closed||busy)return;
    if(payments.some(x=>!Number.isSafeInteger(x.amount)||x.amount<=0||!x.date||!/^\d{4}-(0[1-9]|1[0-2])$/.test(x.billMonth)||!s.cards.some(c=>c.id===x.card)||!['paid','pending'].includes(x.status))){setProblem('Preencha os valores positivos, as datas e os cartões de todos os pagamentos.');return;}
    for(const before of original){
      const after=payments.find(x=>x.id===before.id);
      if(locked(before)&&(!after||JSON.stringify(before)!==JSON.stringify(after))){
        setProblem('Há um pagamento em período encerrado. Reabra o período correspondente em Relatórios.');return;
      }
    }
    for(const after of payments){
      const before=original.find(x=>x.id===after.id);
      const changed=!before||JSON.stringify(before)!==JSON.stringify(after);
      if(changed&&locked(after)){setProblem('A data do pagamento ou o mês da fatura está encerrado. Reabra o período em Relatórios.');return;}
    }
    const originalIds=new Set(original.map(x=>x.id));
    const next=JSON.parse(JSON.stringify(s));
    next.entries=[...next.entries.filter(x=>!originalIds.has(x.id)),...payments];
    await onSave(applyRemoved(next));
  }
  return <div className="overlay" onClick={e=>{if(e.target===e.currentTarget)close();}}>
    <form className="dialog invoice-dialog" onSubmit={submit}>
      <div className="sectionhead"><div><h2 style={{marginBottom:4}}>Editar fatura</h2><p className="muted" style={{margin:0}}>{card?.name} · {monthLabel(month)}</p></div><button type="button" className="smallbtn" aria-label="Fechar fatura" onClick={close}><X size={20}/></button></div>
      {(problem||error)&&<div className="alert">{problem||error}</div>}
      {closed&&<div className="notice">Mês encerrado. Reabra em Relatórios para editar.</div>}
      <div className="invoice-metrics">
        {!!detail.forecasts.length&&<div><span>Total previsto com cobranças futuras</span><strong>{money(total+detail.forecast)}</strong></div>}
        <div><span>Total líquido</span><strong>{money(total)}</strong></div>
        <div><span>Pagamentos aplicados</span><strong>{money(paid)}</strong></div>
        <div><span>Saldo em aberto identificado</span><strong>{money(outstanding)}</strong></div>
        <div><span>Situação calculada</span><strong className="invoice-status">{status}</strong></div>
      </div>
      <p className="footnote">Base bruta {money(detail.charges)} · Créditos e estornos {money(detail.credits)} · Quitação conferida {money(detail.settled)}.</p>
      {detail.base>0&&<p className="footnote">A base inclui {money(detail.base)} de saldo consolidado. Os registros cobertos pelo documento não são somados novamente.</p>}
      {detail.recorded!==paid&&<p className="notice">Pagamentos registrados {money(detail.recorded)}. Confira antecipações, referências e vínculos em Limite e conciliação.</p>}
      {!!detail.forecasts.length&&<details className="dash-more"><summary>Previsões fora do total líquido · {money(detail.forecast)}</summary>
        {detail.forecasts.map(x=><div className="line" key={x.id}><span>{x.name}</span><b>{money(x.amount)}</b></div>)}
      </details>}
      {detail.reference&&<p className="footnote">Referência bancária: {money(detail.reference.amount)} em {detail.reference.date}. Pagamentos incluídos em uma referência adotada não são abatidos duas vezes. O saldo em aberto acima usa o mesmo cálculo do cartão.</p>}
      <p className="footnote">O saldo desconta do total líquido somente pagamentos aplicados até hoje. Pagamentos não entram nas despesas.</p>
      <div className="sectionhead"><h3>Pagamentos registrados</h3><button type="button" className="btn" disabled={closed||busy} onClick={add}><Plus size={15}/> Adicionar pagamento</button></div>
      {detail.ledger.payments.some(p=>p.unlinked&&p.month===month)&&<p className="notice">Há pagamento sem vínculo no mês. Confira em Limite e conciliação → Limite utilizado → Pagamentos registrados antes de registrar outra baixa.</p>}
      {!payments.length&&<div className="empty">Nenhum pagamento registrado para esta fatura.</div>}
      {payments.map((x,i)=>{
        const before=original.find(p=>p.id===x.id);
        const disabled=closed||busy||(before&&locked(before));
        return <fieldset className="invoice-payment" key={x.id} disabled={disabled}>
          <legend>Pagamento {i+1}</legend>
          <div className="formgrid">
            <label className="field">Cartão<select value={x.card} onChange={e=>set(x.id,'card',e.target.value)} required>{s.cards.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
            <label className="field">Mês de referência da fatura<input type="month" value={x.billMonth} required onChange={e=>set(x.id,'billMonth',e.target.value)}/></label>
            <label className="field">Valor do pagamento<MoneyInput label={'Valor do pagamento '+(i+1)} required value={x.amount} onChange={v=>set(x.id,'amount',v)}/></label>
            <label className="field">Data do pagamento<input type="date" value={x.date} required onChange={e=>set(x.id,'date',e.target.value)}/></label>
            <label className="field">Situação<select value={x.status} onChange={e=>set(x.id,'status',e.target.value)}><option value="paid">Pago</option><option value="pending">Pendente</option></select></label>
            <label className="field">Conta de origem<select value={x.account||''} onChange={e=>set(x.id,'account',e.target.value)}><option value="">Não especificada</option>{s.accounts.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
            <label className="field" style={{gridColumn:'1/-1'}}>Observações<textarea rows={2} value={x.notes||''} onChange={e=>set(x.id,'notes',e.target.value)}/></label>
          </div>
          <div className="actions" style={{justifyContent:'flex-end',marginTop:12}}><button type="button" className="btn danger" onClick={()=>remove(x.id)}><Trash2 size={15}/> Excluir pagamento</button></div>
        </fieldset>;
      })}
      <h3 style={{marginTop:24}}>Compras e parcelas da fatura</h3>
      <div className="tablewrap"><table><thead><tr><th>Descrição</th><th>Valor</th><th>Ação</th></tr></thead><tbody>{charges.map(x=><tr key={x.id}><td>{x.name}{x.part&&x.parts>1?' · '+x.part+'/'+x.parts:''}</td><td>{money(x.amount)}</td><td><button type="button" className="smallbtn" title="Editar compra ou despesa" aria-label={'Editar '+x.name} disabled={closed||busy} onClick={()=>{if(dirty){setProblem('Salve as alterações de pagamentos antes de editar uma compra.');return;}onEditPurchase(x);}}><Pencil size={16}/></button><button type="button" className="smallbtn danger" title="Excluir desta fatura" aria-label={'Excluir '+x.name} disabled={closed||busy} onClick={()=>{if(dirty){setProblem('Salve as alterações de pagamentos antes de excluir uma compra.');return;}onScopeDelete(x);}}><Trash2 size={16}/></button></td></tr>)}</tbody></table>{!charges.length&&<div className="empty">Nenhuma compra nesta fatura.</div>}</div>
      {!!removed.length&&<div className="notice">{removed.length} item(ns) marcado(s) para exclusão desta fatura. <button type="button" className="btn" onClick={()=>setRemoved([])}>Desfazer exclusões</button></div>}
      <div className="actions setup-actions">
        <button type="button" className="btn" onClick={close} disabled={busy}>Cancelar</button>
        <button type="submit" className="btn primary" disabled={busy||closed||!dirty}>{busy?'Salvando…':'Salvar alterações'}</button>
      </div>
    </form>
  </div>;
}
