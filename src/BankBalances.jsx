
import React,{useState} from 'react';
import {Wallet,Plus,Pencil,X,ChevronRight} from 'lucide-react';
import {money,today,id,scheduledRows as monthRows,shift,monthDiff} from './finance';
import {accountPosition} from './cardLedger';
import {MoneyInput} from './MoneyInput';
const shortDate=d=>d?d.split('-').reverse().join('/'):'—';
const owner=(s,a)=>['0','1'].includes(String(a.holder))?s.config.names[Number(a.holder)]:'Compartilhadas';
const groupKey=a=>['0','1'].includes(String(a.holder))?String(a.holder):'shared';
const cashMovement=x=>['income','expense','payment','invest','withdraw','transfer'].includes(x.type)&&!(x.type==='expense'&&x.card);
function missingLinks(s){
 const now=today(),dates=[s.config.start,...s.fixed.map(x=>x.start),...(s.incomeSources||[]).map(x=>x.start)].filter(Boolean).sort();
 const start=dates[0]||now.slice(0,7),seen=new Set(),list=[];
 const add=x=>{
   if(x.type==='income'&&x.incomeDuplicateOf)return;
   if(!x.date||x.date>now||x.status!=='paid'||!cashMovement(x)||seen.has(x.id))return;
   seen.add(x.id);
   if(!s.accounts.some(a=>a.id===x.account)||x.type==='transfer'&&!s.accounts.some(a=>a.id===x.destination))list.push(x);
 };
 s.entries.forEach(add);
 for(const [key,o] of Object.entries(s.overrides||{}))if(/^(salary-|income-)/.test(key)&&o.status==='paid'&&!o.hidden){const m=key.slice(-7);if(/^\d{4}-\d{2}$/.test(m))monthRows(s,m).filter(x=>x.generated&&x.id===key).forEach(add);}
 for(let i=0;i<=Math.min(600,Math.max(0,monthDiff(start,now.slice(0,7))));i++)monthRows(s,shift(start,i)).filter(x=>x.generated).forEach(add);
 return list.sort((a,b)=>b.date.localeCompare(a.date));
}
function BalanceEditor({s,account,holder,busy,onSave,onClose}){
 const current=account?accountPosition(s,account).current:0;
 const [form,setForm]=useState({name:account?.name||'',bank:account?.bank||'',holder:account?groupKey(account):holder||'shared',date:today(),amount:current});
 const [error,setError]=useState(''),[saving,setSaving]=useState(false);
 const set=(k,v)=>setForm(p=>({...p,[k]:v}));
 const save=async e=>{
   e.preventDefault();
   if(!form.name.trim()||!form.date||form.date>today()||!Number.isSafeInteger(form.amount)||Math.abs(form.amount)>1000000000000){setError('Confira o nome, a data e o saldo.');return;}
   if(account){const latest=accountPosition(s,account).ref;if(latest&&form.date<latest.date){setError('Informe uma data igual ou posterior à última atualização ('+shortDate(latest.date)+'). Referências antigas podem ser revisadas nas configurações.');return;}}
   if(saving||busy)return;
   setSaving(true);setError('');
   try{
     const ok=await onSave(n=>{
       const ref={date:form.date,amount:form.amount,at:new Date().toISOString()};
       if(account){const a=n.accounts.find(x=>x.id===account.id);a.balanceReviews=[...(a.balanceReviews||[]),ref];}
       else n.accounts.push({id:id(),name:form.name.trim(),bank:form.bank.trim(),holder:form.holder,initial:form.amount,balanceFrom:form.date,balanceReviews:[ref]});
     });
     if(ok)onClose();else setError('Não foi possível salvar. Tente novamente.');
   }finally{setSaving(false);}
 };
 return <form className="bank-simple-editor" onSubmit={save}>
   <div className="sectionhead"><h3>{account?'Atualizar saldo · '+account.name:'Adicionar conta'}</h3><button type="button" className="smallbtn" aria-label="Cancelar edição" onClick={onClose} disabled={saving}><X size={18}/></button></div>
   {!account&&<><label className="field">Nome da conta<input required value={form.name} onChange={e=>set('name',e.target.value)} placeholder="Ex.: Nubank, Banco do Brasil"/></label><label className="field">Instituição (opcional)<input value={form.bank} onChange={e=>set('bank',e.target.value)}/></label><label className="field">Titular<select value={form.holder} onChange={e=>set('holder',e.target.value)}>{s.config.names.map((name,i)=><option key={i} value={String(i)}>{name}</option>)}<option value="shared">Compartilhada</option></select></label></>}
   <label className="field">Saldo na conta (R$)<MoneyInput value={form.amount} allowNegative onChange={v=>set('amount',v)}/></label>
   <label className="field">Data de referência<input type="date" required max={today()} value={form.date} onChange={e=>set('date',e.target.value)}/></label>
   <p className="footnote">Informe o saldo incluindo as movimentações dessa data. Apenas movimentações realizadas nos dias seguintes serão somadas ou descontadas. O saldo informado não é uma receita.</p>
   {error&&<div className="alert" role="alert">{error}</div>}
   <button className="btn primary" type="submit" disabled={busy||saving}>{saving?'Salvando…':'Salvar saldo'}</button>
 </form>;
}
export function BankBalances({s,busy,onSave,onClose,onEditEntry}){
 const [edit,setEdit]=useState(null);
 const positions=s.accounts.map(account=>({account,...accountPosition(s,account)}));
 const total=positions.reduce((n,x)=>n+x.current,0),missing=missingLinks(s);
 return <div className="overlay" onClick={()=>{if(!busy)onClose()}}><section className="dialog bank-simple" role="dialog" aria-modal="true" aria-label="Saldo disponível hoje" onClick={e=>e.stopPropagation()}>
   <div className="sectionhead"><h2>{positions.length?'Saldo disponível hoje':'Configurar saldo inicial'}</h2><button type="button" className="smallbtn" aria-label="Fechar" disabled={busy} onClick={onClose}><X size={20}/></button></div>
   <div className="bank-simple-total"><Wallet size={20}/><div><small>Total das contas</small><strong>{money(total)}</strong></div></div>
   {!positions.length&&<p className="footnote">Adicione as contas dos dois integrantes com os saldos que existem hoje. Não é necessário cadastrar movimentações antigas.</p>}
   {edit?<BalanceEditor key={edit.account?.id||edit.holder} {...{s,busy,onSave,account:edit.account,holder:edit.holder}} onClose={()=>setEdit(null)}/>:<div className="bank-simple-groups">
   {[...s.config.names.map((name,i)=>({name,key:String(i)})),{name:'Contas compartilhadas',key:'shared'}].map(g=>{
     const rows=positions.filter(x=>groupKey(x.account)===g.key);
     return <section key={g.key} className="bank-simple-group"><div className="bank-simple-group-head"><b>{g.name}</b><strong>{money(rows.reduce((n,x)=>n+x.current,0))}</strong></div>
     {rows.map(x=><div className="bank-simple-row" key={x.account.id}><div><b>{x.account.name}</b><small>{x.ref?'Atualizado em '+shortDate(x.ref.date):'Saldo pelo cadastro'}{x.account.bank?' · '+x.account.bank:''}</small></div><strong>{money(x.current)}</strong><button type="button" className="cc-icon" aria-label={'Atualizar saldo de '+x.account.name} title="Atualizar saldo" disabled={busy} onClick={()=>setEdit({account:x.account})}><Pencil size={16}/></button></div>)}
     <button type="button" className="dash-link" disabled={busy} onClick={()=>setEdit({holder:g.key})}><Plus size={15}/> Adicionar conta</button></section>;
   })}</div>}
   {!edit&&positions.length>0&&<p className="footnote">Os saldos acompanham os lançamentos realizados e vinculados à conta. Atualize quando precisar conferir o valor do banco.</p>}
   {!edit&&missing.length>0&&<details className="bank-simple-missing"><summary>{missing.length} movimentação(ões) sem conta vinculada</summary><p className="footnote">Vincule a conta correta para que as movimentações posteriores à referência atualizem o saldo. Não é necessário refazer o histórico anterior.</p>{missing.slice(0,20).map(x=><button type="button" className="dash-row" key={x.id} disabled={busy} onClick={()=>onEditEntry(x.generated?x:s.entries.find(t=>t.id===x.id)||x)}><span className="dash-row-text"><b>{x.name}</b><small>{shortDate(x.date)}</small></span><b>{money(x.amount)}</b><ChevronRight size={14}/></button>)}{missing.length>20&&<p className="footnote">Mais registros em Lançamentos.</p>}</details>}
 </section></div>;
}
