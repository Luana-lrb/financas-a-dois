import {RecordFilters} from './RecordFilters.jsx'

import React,{useState,useMemo} from 'react';
import {Pencil,Trash2,Scissors,ChevronDown} from 'lucide-react';
import {money,today,monthLabel} from './finance';
import {Category} from './improvements';
import {collectPurchases,filterPurchases,filterDefaults,filterError,frequencyLabel,recurringCancellation} from './cardPurchases.js';
const modeLabels={all:'Todas',single:'À vista',installment:'Parceladas',recurring:'Recorrentes'};
const statusLabels={all:'Todas',planned:'Prevista',open:'Em aberto',paid:'Pago',review:'A conferir'};
const short=m=>m.slice(5)+'/'+m.slice(2,4);
function Action({icon:Icon,label,onClick,disabled,danger}){return <button type="button" className={'cc-icon '+(danger?'danger':'')} title={label} aria-label={label} onClick={onClick} disabled={disabled}><Icon size={16}/></button>}
function PurchaseCard({s,p,busy,onEdit,onSeries,onDelete,onCancel}){
 const x=p.row,locked=s.closed.includes(x.ref),person=(p.classification==='shared'?'Compartilhada':'Individual')+' · '+(p.person==='shared'?'Casal':s.config.names[Number(p.person)]);
 const mode=p.mode==='installment'?'Parcelada · '+x.part+'/'+x.parts:p.mode==='recurring'?frequencyLabel(p.series?.frequency||x.frequency||x.recurrenceFrequency):'À vista (1x)';
 return <article className="cc-purchase cp-card">
   <div className="cp-main"><div className="cp-title"><h3>{x.name}</h3><div className="cp-category"><Category name={x.category||'Sem categoria'}/></div><small>{p.card?.name||'Cartão'} · {person}</small><small className="cp-purchase-date">{p.mode==='recurring'?'Cobrança':'Compra'} · {p.purchaseDate?<time dateTime={p.purchaseDate}>{p.purchaseDate.split('-').reverse().join('/')}</time>:'Data não informada'}</small></div><div className="cp-amount"><strong>{money(x.amount)}</strong><small>{mode}</small><span className={'cp-status '+p.status}>{statusLabels[p.status]}</span></div></div>
   <div className="cp-bottom"><details><summary>Fatura {short(x.ref)}<ChevronDown size={13}/></summary><div className="cp-detail"><div>Modalidade: {modeLabels[p.mode]}</div>{p.item&&!p.item.excluded&&x.amount>0&&p.item.remaining>0&&<div>Saldo em aberto: <b>{money(p.item.remaining)}</b></div>}{p.reason&&<div>{p.reason}</div>}{x.notes&&<div>{x.notes}</div>}{p.series&&<button type="button" className="dash-link" disabled={busy||locked} onClick={()=>onSeries(p.series)}>Editar recorrência</button>}</div></details><div className="cc-actions"><Action icon={Pencil} label={'Editar '+x.name} onClick={()=>onEdit(p)} disabled={busy||locked}/>{(p.mode==='installment'||p.series)&&<Action icon={Scissors} label={'Cancelar cobranças futuras de '+x.name} onClick={()=>onCancel(p)} disabled={busy}/>}<Action icon={Trash2} danger label={'Excluir '+x.name} onClick={()=>onDelete(p)} disabled={busy||locked}/></div></div>
 </article>;
}
export function CardPurchases({s,month,credits,busy,onEdit,onEditSeries,onManageInstallment,onDeleteOccurrence,onCancelRecurring,onScopeDelete}){
 const [f,setF]=useState(filterDefaults),[limit,setLimit]=useState(30)
 const bill=f.bill||month
 const all=useMemo(()=>collectPurchases(s,bill,f.history,credits),[s,bill,f.history,credits])
 const filtered=filterPurchases(all,f),amount=filtered.reduce((n,p)=>n+p.row.amount,0)
 const invalid=filterError(f)
 const edit=p=>onEdit(p.row,p.row.ref);
 const del=p=>onScopeDelete(p.row,p.row.ref,'single');
 const cancel=p=>onScopeDelete(p.row,p.row.ref,'future');
 return <section className="panel cc-purchases cp-section">
  <div className="cc-section-head"><div><h2>Compras no cartão</h2><small>{f.history?'Histórico até '+monthLabel(month>today().slice(0,7)?month:today().slice(0,7)):monthLabel(bill)}</small></div></div>
  <RecordFilters card s={s} rows={all.map(p=>p.row)} f={f} onChange={next=>{setF(next);setLimit(30)}}/>
  {invalid?null:<div className="cp-result" aria-live="polite"><div><b>{filtered.length} {filtered.length===1?'cobrança':'cobranças'}</b><small>Total filtrado</small></div><strong>{money(amount)}</strong></div>}
  {!invalid&&(filtered.length?filtered.slice(0,limit).map(p=><PurchaseCard key={p.key} {...{s,p,busy,onEdit:edit,onSeries:onEditSeries,onDelete:del,onCancel:cancel}}/>):<div className="cc-empty">Nenhuma compra encontrada para estes filtros.</div>)}
  {filtered.length>limit&&<button className="cc-more" type="button" onClick={()=>setLimit(n=>n+30)}>Mostrar mais ({filtered.length-limit})<ChevronDown size={16}/></button>}
  <details className="dash-more"><summary>Sobre os valores e situações</summary><p className="footnote">O total soma as cobranças filtradas por competência, inclusive créditos/estornos, sem somar o valor integral de compras parceladas. Não representa o saldo a pagar. A situação é baseada na auditoria do cartão; A conferir indica que a quitação individual não pode ser confirmada. O histórico termina no mês atual ou no mês selecionado, se posterior; previsões futuras podem ser consultadas pelo seletor de mês.</p></details>

 </section>;
}
