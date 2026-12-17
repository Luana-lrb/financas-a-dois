
import React,{useState,useMemo} from 'react';
import {Search,SlidersHorizontal,X,Pencil,Trash2,Scissors,ChevronDown} from 'lucide-react';
import {money,today,monthLabel} from './finance';
import {Category} from './improvements';
import {collectPurchases,filterPurchases,frequencyLabel,recurringCancellation} from './cardPurchases.js';
const modeLabels={all:'Todas',single:'À vista',installment:'Parceladas',recurring:'Recorrentes'};
const statusLabels={all:'Todas',planned:'Prevista',open:'Em aberto',paid:'Pago',review:'A conferir'};
const defaults={search:'',mode:'all',category:'all',card:'all',person:'all',type:'all',status:'all',history:false,period:'all',from:'',to:'',order:'newest'};
const periods=[['all','Todas as datas'],['today','Hoje'],['week','Últimos 7 dias'],['days30','Últimos 30 dias'],['month','Este mês'],['previous','Mês anterior'],['custom','Período personalizado']];
const orders=[['newest','Data da compra: mais recentes primeiro'],['oldest','Data da compra: mais antigas primeiro'],['high','Valor: maior para menor'],['low','Valor: menor para maior'],['description','Descrição: ordem alfabética']];
const short=m=>m.slice(5)+'/'+m.slice(2,4);
function Action({icon:Icon,label,onClick,disabled,danger}){return <button type="button" className={'cc-icon '+(danger?'danger':'')} title={label} aria-label={label} onClick={onClick} disabled={disabled}><Icon size={16}/></button>}
function SelectFilter({label,value,onChange,options}){return <label className="field"><span>{label}</span><select value={value} onChange={e=>onChange(e.target.value)}>{options.map(([k,n])=><option key={k} value={k}>{n}</option>)}</select></label>}
function PurchaseCard({s,p,busy,onEdit,onSeries,onDelete,onCancel}){
 const x=p.row,locked=s.closed.includes(x.ref),person=p.person==='shared'?'Compartilhada · Casal':'Individual · '+s.config.names[Number(p.person)];
 const mode=p.mode==='installment'?'Parcelada · '+x.part+'/'+x.parts:p.mode==='recurring'?frequencyLabel(p.series?.frequency||x.frequency||x.recurrenceFrequency):'À vista (1x)';
 return <article className="cc-purchase cp-card">
   <div className="cp-main"><div className="cp-title"><h3>{x.name}</h3><div className="cp-category"><Category name={x.category||'Sem categoria'}/></div><small>{p.card?.name||'Cartão'} · {person}</small><small className="cp-purchase-date">{p.mode==='recurring'?'Cobrança':'Compra'} · {p.purchaseDate?<time dateTime={p.purchaseDate}>{p.purchaseDate.split('-').reverse().join('/')}</time>:'Data não informada'}</small></div><div className="cp-amount"><strong>{money(x.amount)}</strong><small>{mode}</small><span className={'cp-status '+p.status}>{statusLabels[p.status]}</span></div></div>
   <div className="cp-bottom"><details><summary>Fatura {short(x.ref)}<ChevronDown size={13}/></summary><div className="cp-detail"><div>Modalidade: {modeLabels[p.mode]}</div>{p.item&&!p.item.excluded&&x.amount>0&&p.item.remaining>0&&<div>Saldo em aberto: <b>{money(p.item.remaining)}</b></div>}{p.reason&&<div>{p.reason}</div>}{x.notes&&<div>{x.notes}</div>}{p.series&&<button type="button" className="dash-link" disabled={busy||locked} onClick={()=>onSeries(p.series)}>Editar recorrência</button>}</div></details><div className="cc-actions"><Action icon={Pencil} label={'Editar '+x.name} onClick={()=>onEdit(p)} disabled={busy||locked}/>{(p.mode==='installment'||p.series)&&<Action icon={Scissors} label={'Cancelar cobranças futuras de '+x.name} onClick={()=>onCancel(p)} disabled={busy}/>}<Action icon={Trash2} danger label={'Excluir '+x.name} onClick={()=>onDelete(p)} disabled={busy||locked}/></div></div>
 </article>;
}
export function CardPurchases({s,month,credits,busy,onEdit,onEditSeries,onManageInstallment,onDeleteOccurrence,onCancelRecurring,onScopeDelete}){
 const [f,setF]=useState(defaults),[showFilters,setShowFilters]=useState(false),[limit,setLimit]=useState(30);
 const set=(k,v)=>{setF(old=>({...old,[k]:v}));setLimit(30)};
 const all=useMemo(()=>collectPurchases(s,month,f.history,credits),[s,month,f.history,credits]);
 const filtered=filterPurchases(all,f),amount=filtered.reduce((n,p)=>n+p.row.amount,0);
 const categories=[...new Set([...s.categories,...all.map(x=>x.row.category||'Sem categoria')])].sort((a,b)=>a.localeCompare(b,'pt-BR'));
 const count=['category','card','person','type','status','history'].filter(k=>f[k]!==defaults[k]).length;
 const invalid=f.period==='custom'&&(!f.from||!f.to?'Informe a data inicial e a final.':f.from>f.to?'A data final deve ser igual ou posterior à inicial.':'');
 const edit=p=>onEdit(p.row,p.row.ref);
 const del=p=>onScopeDelete(p.row,p.row.ref,'single');
 const cancel=p=>onScopeDelete(p.row,p.row.ref,'future');
 return <section className="panel cc-purchases cp-section">
  <div className="cc-section-head"><div><h2>Compras no cartão</h2><small>{f.history?'Histórico até '+monthLabel(month>today().slice(0,7)?month:today().slice(0,7)):monthLabel(month)}</small></div></div>
  <div className="cp-search"><div className="cp-search-input"><Search size={17}/><input aria-label="Buscar compras" placeholder="Buscar compra ou descrição" value={f.search} onChange={e=>set('search',e.target.value)}/>{f.search&&<button type="button" aria-label="Limpar busca" onClick={()=>set('search','')}><X size={15}/></button>}</div><button className="btn cp-filter-toggle" type="button" aria-expanded={showFilters} onClick={()=>setShowFilters(v=>!v)}><SlidersHorizontal size={16}/> Filtros{count?' ('+count+')':''}</button></div>
  <div className="cp-tabs" role="group" aria-label="Modalidade">{Object.entries(modeLabels).map(([k,n])=><button type="button" key={k} aria-pressed={f.mode===k} onClick={()=>set('mode',k)}>{n}</button>)}</div>
  <div className="cp-dates">
    <SelectFilter label="Data da compra" value={f.period} onChange={v=>set('period',v)} options={periods}/>
    <SelectFilter label="Ordenar por" value={f.order} onChange={v=>set('order',v)} options={orders}/>
    {f.period==='custom'&&<>
      <label className="field">Data inicial<input type="date" value={f.from} onChange={e=>set('from',e.target.value)}/></label>
      <label className="field">Data final<input type="date" value={f.to} onChange={e=>set('to',e.target.value)}/></label>
    </>}
  </div>
  {showFilters&&<div className="cp-filters">
    <SelectFilter label="Categoria" value={f.category} onChange={v=>set('category',v)} options={[['all','Todas'],...categories.map(n=>[n,n])]}/>
    <SelectFilter label="Cartão" value={f.card} onChange={v=>set('card',v)} options={[['all','Todos'],...s.cards.map(c=>[c.id,c.name])]}/>
    <SelectFilter label="Responsável" value={f.person} onChange={v=>set('person',v)} options={[['all','Todos'],...s.config.names.map((n,i)=>[String(i),n]),['shared','Casal']]}/>
    <SelectFilter label="Tipo de despesa" value={f.type} onChange={v=>set('type',v)} options={[['all','Todas'],['shared','Compartilhada'],['individual','Individual']]}/>
    <SelectFilter label="Situação" value={f.status} onChange={v=>set('status',v)} options={Object.entries(statusLabels)}/>
    <SelectFilter label="Período da fatura" value={f.history?'history':'month'} onChange={v=>set('history',v==='history')} options={[['month','Fatura selecionada'],['history','Todo o histórico']]}/>
  </div>}
  {invalid?<p role="status" className="footnote">{invalid}</p>:<div className="cp-result" aria-live="polite"><div><b>{filtered.length} {filtered.length===1?'cobrança':'cobranças'}</b><small>Total filtrado</small></div><strong>{money(amount)}</strong></div>}
  <button type="button" className="dash-link cp-clear" onClick={()=>{setF(defaults);setLimit(30)}}>Limpar todos os filtros</button>
  {!invalid&&(filtered.length?filtered.slice(0,limit).map(p=><PurchaseCard key={p.key} {...{s,p,busy,onEdit:edit,onSeries:onEditSeries,onDelete:del,onCancel:cancel}}/>):<div className="cc-empty">Nenhuma compra encontrada para estes filtros.</div>)}
  {filtered.length>limit&&<button className="cc-more" type="button" onClick={()=>setLimit(n=>n+30)}>Mostrar mais ({filtered.length-limit})<ChevronDown size={16}/></button>}
  <details className="dash-more"><summary>Sobre os valores e situações</summary><p className="footnote">O total soma as cobranças filtradas por competência, inclusive créditos/estornos, sem somar o valor integral de compras parceladas. Não representa o saldo a pagar. A situação é baseada na auditoria do cartão; A conferir indica que a quitação individual não pode ser confirmada. O histórico termina no mês atual ou no mês selecionado, se posterior; previsões futuras podem ser consultadas pelo seletor de mês.</p></details>

 </section>;
}
