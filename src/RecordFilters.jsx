import React,{useState} from 'react'
import {Search,SlidersHorizontal,X} from 'lucide-react'
import {kind,money,statusLabel} from './finance.js'
import {filterDefaults,filterError,entryTotals,entryOrigin} from './cardPurchases.js'

const periods={all:'Todas as datas',today:'Hoje',yesterday:'Ontem',week:'Últimos 7 dias',days30:'Últimos 30 dias',month:'Este mês',previous:'Mês anterior',specific:'Data específica',custom:'Período personalizado'}
const orders={newest:'Data · mais recentes',oldest:'Data · mais antigas',high:'Valor · maior primeiro',low:'Valor · menor primeiro',description:'Descrição · A–Z',reverse:'Descrição · Z–A',category:'Categoria'}
const origins={manual:'Manual',imported:'Importado',recurring:'Recorrente',source:'Fonte de renda'}
const choices=values=>Object.fromEntries([...new Set(values.filter(Boolean))].sort((a,b)=>a.localeCompare(b,'pt-BR')).map(x=>[x,x]))
const names=items=>Object.fromEntries(items.map(x=>[x.id,x.name]))
const br=d=>d?.split('-').reverse().join('/')||''

export function RecordFilters({s,rows,f,onChange,card=false}){
 const [expanded,expand]=useState(false)
 const subset=card||f.movement==='all'?rows:rows.filter(x=>x.type===f.movement)
 const fields={
   search:['Busca'],period:[card?'Data da compra':'Data',periods],
   ...(card?{mode:['Modalidade',{single:'À vista',installment:'Parcelada',recurring:'Recorrente'}],
     history:['Período da fatura',{false:'Fatura selecionada',true:'Todo o histórico'}],bill:['Mês da fatura']}:
     {movement:['Movimentação',kind],basis:['Usar data',{default:'Do lançamento',planned:'Prevista',actual:'Efetiva'}],
     account:['Conta de origem ou destino',names(s.accounts)],
     method:['Forma de pagamento',choices(subset.map(x=>x.method))],
     origin:['Origem',Object.fromEntries(Object.entries(origins).filter(([k])=>subset.some(x=>entryOrigin(x)===k)))]}),
   ...(card||['all','expense','payment'].includes(f.movement)?{card:['Cartão',names(s.cards)]}:{}),
   category:['Categoria',choices(subset.map(x=>x.category||'Sem categoria'))],
   person:['Responsável',{0:s.config.names[0],1:s.config.names[1],shared:'Casal'}],
   type:['Classificação',{individual:'Individual',shared:'Compartilhada'}],
   status:['Situação',card?{planned:'Prevista',open:'Em aberto',paid:'Pago',review:'A conferir'}:choices(subset.map(statusLabel))],
   min:['Mínimo (R$)'],max:['Máximo (R$)']
 }
 const update=(k,v)=>{
   const next={...f,[k]:v}
   if(k==='movement')for(const id of ['card','method','status','origin','category']){
     if(id==='card'? !['all','expense','payment'].includes(v):
       !rows.some(x=>(v==='all'||v===x.type)&&(id==='status'?statusLabel(x):id==='origin'?entryOrigin(x):x[id])===f[id]))next[id]='all'
   }
   if(k==='history')next.bill=''
   if(k==='bill')next.history=false
   if(k==='period'){next.from='';next.to=''}
   onChange(next)
 }
 const active=Object.keys(fields).filter(k=>f[k]!==filterDefaults[k])
 const label=k=>{
   if(k==='period'&&['custom','specific'].includes(f.period))return [br(f.from),br(f.to)].filter(Boolean).join(' – ')||periods[f.period]
   return fields[k][1]?.[f[k]]||String(f[k])
 }
 const select=(k,title,values)=><label key={k} className="field">{title}
   <select value={String(f[k])} onChange={e=>update(k,k==='history'?e.target.value==='true':e.target.value)}>
     {filterDefaults[k]==='all'&&!values.all&&<option value="all">Todos</option>}
     {Object.entries(values).map(([id,name])=><option key={id} value={id}>{name}</option>)}
     {f[k]!=='all'&&values[f[k]]===undefined&&<option value={f[k]}>{label(k)}</option>}
   </select></label>
 const input=(k,title,type)=><label key={k} className="field">{title}<input type={type} inputMode={type==='text'?'decimal':undefined} value={f[k]} onChange={e=>update(k,e.target.value)}/></label>
 return <div className="record-tools">
   <div className="record-bar">
     <div className="cp-search-input"><Search size={16}/><input type="search" aria-label="Buscar descrição" placeholder="Buscar descrição" value={f.search} onChange={e=>update('search',e.target.value)}/></div>
     <button className="btn" type="button" aria-expanded={expanded} onClick={()=>expand(!expanded)}><SlidersHorizontal size={15}/> Filtros ({active.length})</button>
     {select('order','Ordenar por',orders)}
   </div>
   {expanded&&<div className="record-fields">
    {Object.entries(fields).map(([k,[title,values]])=>{
      if(k==='search'||k==='bill'&&f.history)return null
      if(!values)return input(k,title,k==='bill'?'month':'text')
      if(!Object.keys(values).length&&f[k]==='all')return null
      return <React.Fragment key={k}>{select(k,title,values)}
       {k==='period'&&['custom','specific'].includes(f.period)&&input('from',f.period==='custom'?'Data inicial':'Dia','date')}
       {k==='period'&&f.period==='custom'&&input('to','Data final','date')}
      </React.Fragment>
    })}
   </div>}
   <div className="record-chips">
    {active.map(k=><button key={k} type="button" onClick={()=>update(k,filterDefaults[k])} aria-label={'Remover '+fields[k][0]}>{fields[k][0]} · {label(k)} <X size={13}/></button>)}
    <button type="button" className="dash-link" onClick={()=>onChange(filterDefaults)}>Limpar filtros</button>
   </div>
   {filterError(f)&&<p className="footnote" role="status">{filterError(f)}</p>}
 </div>
}

export function EntrySummary({rows}){
 const {income,expense,net}=entryTotals(rows)
 return <div className="record-summary" aria-live="polite">
   <b>{rows.length} {rows.length===1?'registro':'registros'}</b>
   <span>Receitas <b>{money(income)}</b></span><span>Despesas <b>{money(expense)}</b></span>
   <span>Receitas − despesas <b>{money(net)}</b></span>
 </div>
}
