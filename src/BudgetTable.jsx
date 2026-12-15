
import React,{useState} from 'react';
import {ChevronDown,ChevronRight,Pencil} from 'lucide-react';
import {money,sum,today,invoicePayments} from './finance';
import {expenseType,expenseStatus} from './budgetDetails';
import {Category} from './improvements';

export function BudgetTable({categories,state,month,expenses,closed,onEdit,Progress}){
  const [expanded,setExpanded]=useState(()=>new Set());
  const toggle=name=>setExpanded(previous=>{const next=new Set(previous);if(next.has(name))next.delete(name);else next.add(name);return next;});
  const asOf=today();
  const bills=new Map(state.cards.map(c=>[c.id,{
    charges:sum(expenses.filter(x=>x.card===c.id)),
    paid:sum(invoicePayments(state,c.id,month).filter(x=>x.status==='paid'&&x.date<=asOf))
  }]));
  return <div className="tablewrap budget-table-wrap"><table className="budget-table">
    <thead><tr>{['Categoria','Planejado','Realizado/comprometido','Restante','Utilização',''].map((h,i)=><th key={i} scope="col">{h}</th>)}</tr></thead>
    <tbody>{categories.map((x,index)=>{
      const open=expanded.has(x.name),detailId='budget-detail-'+index;
      const items=[...x.items].sort((a,b)=>(a.date||'').localeCompare(b.date||'')||a.name.localeCompare(b.name));
      return <React.Fragment key={x.name}>
        <tr className={open?'budget-category expanded':'budget-category'}>
          <td><button type="button" className="budget-expand" aria-expanded={open} aria-controls={detailId} aria-label={(open?'Recolher ':'Expandir ')+x.name} onClick={()=>toggle(x.name)}>
            {open?<ChevronDown size={17}/>:<ChevronRight size={17}/>}<Category name={x.name}/>
          </button></td>
          <td data-label="Planejado">{money(x.budget)}</td><td data-label="Comprometido" className="amount">{money(x.amount)}</td><td data-label="Restante">{money(x.budget-x.amount)}</td>
          <td data-label="Utilização"><Progress value={x.budget?(x.amount/x.budget)*100:x.amount?101:0}/>{x.budget?Math.round(x.amount/x.budget*100)+'%':'—'}</td>
          <td><button type="button" className="smallbtn" disabled={closed} aria-label={'Editar orçamento de '+x.name} title="Editar orçamento" onClick={()=>onEdit(x)}><Pencil size={15}/></button></td>
        </tr>
        {open&&<tr className="budget-detail-row" id={detailId}><td colSpan={6}>
          <div className="budget-detail">
            <div className="budget-detail-heading"><b>Despesas de {x.name}</b><span>{items.length} lançamento(s) no mês</span></div>
            {items.length?<table className="budget-detail-table"><thead><tr><th scope="col">Descrição</th><th scope="col">Tipo de despesa</th><th scope="col">Situação</th><th scope="col" className="budget-value">Valor</th></tr></thead>
              <tbody>{items.map((item,i)=>{
                const type=expenseType(item),bill=bills.get(item.card),status=expenseStatus(item,asOf,bill);
                const partial=item.card&&bill&&bill.paid>0&&bill.paid<bill.charges;
                return <tr key={(item.id||item.source||'item')+'-'+i}>
                  <td><b>{item.name}</b>{type==='Parcelada'&&item.part&&<small className="muted"> · {item.part}/{item.originalParts||item.parts}</small>}{item.card&&<small className="budget-card-name">{state.cards.find(c=>c.id===item.card)?.name||'Cartão'}</small>}</td>
                  <td data-label="Tipo"><span className={'budget-type '+(type==='Fixa'?'fixed-type':type==='Parcelada'?'installment-type':'variable-type')}>{type}</span></td>
                  <td data-label="Situação"><span title={partial?'Fatura parcialmente paga: não há identificação de qual compra foi quitada.':item.card?'Situação baseada no pagamento da fatura.':undefined} className={'budget-status '+(status==='Paga'?'paid-status':status==='Prevista'?'planned-status':'pending-status')}>{status}</span>{partial&&<small className="budget-card-name">Fatura parcial</small>}</td>
                  <td data-label="Valor" className="budget-value amount">{money(item.amount)}</td>
                </tr>;
              })}</tbody>
            </table>:<p className="budget-empty">Nenhuma despesa compartilhada nesta categoria para o mês selecionado.</p>}
            <div className="budget-detail-total"><b>Total comprometido da categoria</b><strong>{money(x.amount)}</strong></div>
          </div>
        </td></tr>}
      </React.Fragment>;
    })}</tbody>
  </table></div>;
}
