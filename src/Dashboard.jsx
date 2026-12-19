
import React,{useState} from 'react';
import {Wallet,TrendingUp,ArrowDownLeft,ArrowUpRight,CreditCard,ChartNoAxesCombined,ChevronRight,Info,X,CalendarDays,AlertTriangle} from 'lucide-react';
import {money,today,currentMonth,shift,day,monthLabel,monthRows,metrics,cardCredit,sum,kind,statusLabel} from './finance';
import {accountPosition} from './cardLedger';
import {limitInfo,categoryColor} from './limits';
import {budgetCategories} from './budgetDetails';
import {Category} from './improvements';

const shortDate=d=>d?d.slice(8,10)+'/'+d.slice(5,7)+'/'+d.slice(0,4):'—';
const monthShort=m=>m.slice(5)+'/'+m.slice(2,4);
const positive=x=>Math.max(0,x);
function Row({name,value,sub,onClick,tone}){
 return <button type="button" className="dash-row" onClick={onClick} disabled={!onClick}><span className="dash-row-text"><b>{name}</b>{sub&&<small>{sub}</small>}</span><span className={'dash-row-value '+(tone||'')}>{value}</span>{onClick&&<ChevronRight size={14}/>}</button>;
}
function Panel({title,children,action,onAction}){
 return <section className="panel dash-panel"><div className="dash-section-head"><h2>{title}</h2>{action&&<button type="button" className="dash-link" onClick={onAction}>{action}<ChevronRight size={14}/></button>}</div>{children}</section>;
}
function Card({icon:Icon,title,value,sub,tone,onClick}){
 return <button type="button" className={'dash-kpi '+tone} onClick={onClick}><span className="dash-kpi-label"><Icon size={16}/><span>{title}</span><Info size={13} className="dash-info"/></span><strong>{value}</strong>{sub&&<small>{sub}</small>}</button>;
}
export function Dashboard({s,month,v,b,c,Chart,Progress,onNavigate,onBankBalances,onReceive,onIncomeReview}){
 const [detail,setDetail]=useState(null),[allCategories,setAllCategories]=useState(false);
 const now=today(),current=currentMonth();
 const accounts=s.accounts.map(account=>({account,...accountPosition(s,account)}));
 const cash=sum(accounts,'current'), credits=s.cards.map(card=>({card,credit:cardCredit(s,card.id)}));
 // Display existing audited debt by invoice competence, not forecasts or future charges counted twice.
 const bills=credits.flatMap(({card,credit})=>credit.bills.filter(x=>x.unpaid>0).map(x=>({id:card.id+'|'+x.month,name:card.name,card:card.id,month:x.month,date:day(x.month,card.due),amount:x.unpaid}))).sort((a,b)=>a.date.localeCompare(b.date));
 const monthBills=bills.filter(x=>x.month===month),open=sum(monthBills),nextBill=bills.find(x=>x.date>=now);
 const audits=new Map(credits.map(({card,credit})=>[card.id,credit]));
 const currentAssets=month===current?v:metrics(s,current,audits);
 const installment=limitInfo(s,month);
 const categoryRows=budgetCategories([...new Set(v.expenses.map(x=>x.category||'Sem categoria'))],v.expenses.map(x=>({...x,category:x.category||'Sem categoria'})),{}).filter(x=>x.amount!==0).sort((a,b)=>b.amount-a.amount);
 // Use exactly the categories and scope of the monthly planning screen.
 const budget=budgetCategories(s.categories,v.shared,s.budgets[month]).filter(x=>x.budget>0&&x.amount/x.budget>=.8).sort((a,b)=>b.amount/b.budget-a.amount/a.budget);
 const nextEnd=shift(current,1)+'-31';
 const upcoming=[...monthRows(s,current,audits),...monthRows(s,shift(current,1),audits)].filter(x=>x.type==='expense'&&!x.card&&x.status!=='paid'&&x.date<=nextEnd).map(x=>({id:x.id,name:x.name,date:x.date,amount:x.amount,month:x.ref||x.date.slice(0,7)}));
 const due=[...upcoming,...bills.filter(x=>x.date<=nextEnd)].sort((a,b)=>a.date.localeCompare(b.date));
 const recent=[...v.rows].filter(x=>x.date<=now).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,5);
 const shares=[{name:'Compartilhadas',amount:v.sharedTotal,color:'var(--navy)'},...c.names.map((name,i)=>({name,amount:v.individual[i],color:i===0?'var(--terracotta)':'var(--action)'}))];
 const shareMax=Math.max(1,...shares.map(x=>Math.abs(x.amount)));
 const history=Array.from({length:6},(_,i)=>{const m=shift(month,i-5),z=metrics(s,m,audits);return {label:monthShort(m),a:z.expected,b:z.expenseTotal};});
 const portfolio=Array.from({length:6},(_,i)=>{const m=shift(current,i-5);return {m,value:metrics(s,m,audits).assets};});
 const portfolioMax=Math.max(1,...portfolio.map(x=>x.value));
 const openDetail=k=>setDetail(k);
 const jump=(p,m,card,type)=>{setDetail(null);onNavigate(p,m,card,type)};
 const detailTitles={cash:'Saldo disponível hoje',free:'Saldo previsto do mês',income:'Renda conjunta',expenses:'Despesas totais',bills:'Faturas em aberto',assets:'Patrimônio investido'};
 const details=detail==='free'?<>
   {[[ 'Renda efetivamente recebida',v.received],['Despesas compartilhadas',-v.sharedTotal],...c.names.map((name,i)=>['Gastos de '+name,-v.individual[i]]),['Aportes',-v.invest],['Resgates',v.withdraw],['Saldo com renda recebida',v.free]].map(([name,value])=><Row key={name} name={name} value={money(value)}/>)}
   <Row name="Projeção com toda a renda prevista" value={money(v.projectedFree)}/><p className="footnote">Saldo sobre renda recebida, menos todas as despesas e aportes, mais resgates. Não representa o saldo bancário.</p><button className="btn" onClick={()=>jump(2)}>Abrir planejamento</button>
 </>:detail==='income'?<>
   <Row name="Renda recorrente configurada" value={money(v.recurring)}/><Row name="Receitas avulsas" value={money(v.extraIncome)}/><Row name="Total previsto do mês" value={money(v.expected)}/><Row name="Recebida no mês" value={money(v.received)}/>{v.receivedRows?.some(x=>!v.income.some(r=>r.id===x.id))&&<details className="dash-more"><summary>Recebimentos de outras competências</summary>{v.receivedRows.filter(x=>!v.income.some(r=>r.id===x.id)).map(x=><Row key={x.id} name={x.name} sub={shortDate(x.date)} value={money(x.amount)}/>)}</details>}
   {v.income.map(x=><div key={x.id} className="income-dash-row"><Row name={x.name} sub={x.status==='paid'?'Recebida · '+shortDate(x.date):'Prevista · '+shortDate(x.date)} value={money(x.forecastAmount??x.amount)}/>{x.status==='paid'&&x.forecastAmount!==undefined&&x.forecastAmount!==x.amount&&<small className="muted">Recebido: {money(x.amount)}</small>}{x.status!=='paid'&&!s.closed.includes(month)&&<button className="btn income-confirm" onClick={()=>{setDetail(null);onReceive(x)}}>Receber</button>}</div>)}
   <p className="footnote">A previsão usa as fontes vigentes e receitas avulsas. O recebido considera a data efetiva. Receitas antigas sem vínculo continuam visíveis até serem revisadas.</p>{v.reviewIncome?.length>0&&<button className="btn" onClick={()=>{setDetail(null);onIncomeReview()}}>Revisar vínculos de receitas ({v.reviewIncome.length})</button>}<button className="btn" onClick={()=>jump(1,month,undefined,'income')}>Ver receitas</button>
 </>:detail==='expenses'?<>
   {shares.map(x=><Row key={x.name} name={x.name} value={money(x.amount)}/>)}<Row name="Total" value={money(v.expenseTotal)}/>
   <p className="footnote">Despesas compartilhadas e individuais, sem duplicar pagamentos de faturas.</p><div className="actions"><button className="btn" onClick={()=>jump(1,month,undefined,'expense')}>Ver despesas</button><button className="btn" onClick={()=>jump(5)}>Gastos individuais</button></div>
 </>:detail==='bills'?<>
   <Row name={'Em aberto · '+monthLabel(month)} value={money(open)}/>
   {monthBills.map(x=><Row key={x.id} name={x.name} sub={'Vencimento '+shortDate(x.date)} value={money(x.amount)} onClick={()=>jump(3,x.month,x.card)}/>)}
   {nextBill&&<Row name="Próxima fatura a vencer" sub={nextBill.name+' · '+shortDate(nextBill.date)} value={money(nextBill.amount)} onClick={()=>jump(3,nextBill.month,nextBill.card)}/>}
   <Row name="Obrigações atuais e futuras de cartão" value={money(sum(credits.map(x=>x.credit),'used'))}/>
   <p className="footnote">Saldo em aberto identificado no cadastro, sem somar novamente parcelas futuras. O próximo vencimento considera as dívidas identificadas em qualquer mês.</p><button className="btn" onClick={()=>jump(3)}>Abrir cartões</button>
 </>:detail==='assets'?<>
   <Row name="Patrimônio estimado atual" value={money(currentAssets.assets)}/><Row name="Rendimento mensal" value={money(currentAssets.earn)}/><Row name="Aportes do mês selecionado" value={money(v.invest)}/>
   {s.investments.map((x,i)=><Row key={x.id} name={x.name} value={money(currentAssets.portfolio[i]?.value)}/>)}
   <p className="footnote">Estimativa baseada nos saldos, aportes, resgates e rendimentos cadastrados.</p><button className="btn" onClick={()=>jump(6,current)}>Abrir investimentos</button>
 </>:null;
 return <div className="dashboard-compact">
   <div className="dash-topline"><span>Resumo · {monthLabel(month)}</span></div>
   <div className="dash-kpis">
    <Card icon={Wallet} title="Saldo disponível hoje" value={accounts.length?money(cash):'Configurar saldo inicial'} sub={accounts.length?'Ver e atualizar contas':'Informe os valores em conta'} tone={'cash'+(!accounts.length?' cash-empty':'')} onClick={onBankBalances}/>
    <Card icon={TrendingUp} title="Saldo previsto do mês" value={money(v.projectedFree)} sub={"Com renda recebida: "+money(v.free)} tone={v.projectedFree<0?'free deficit':'free'} onClick={()=>openDetail('free')}/>
    <Card icon={ArrowDownLeft} title="Renda recebida" value={money(v.received)} sub={"Previsto: "+money(v.expected)} tone="income" onClick={()=>openDetail('income')}/>
    <Card icon={ArrowUpRight} title="Despesas totais" value={money(v.expenseTotal)} sub="Mês selecionado" tone="expense" onClick={()=>openDetail('expenses')}/>
    <Card icon={CreditCard} title="Faturas em aberto" value={money(open)} sub={monthShort(month)+(nextBill?' · Próx. '+shortDate(nextBill.date).slice(0,5):' · Sem próximo vencimento')} tone="bills" onClick={()=>openDetail('bills')}/>
    <Card icon={ChartNoAxesCombined} title="Patrimônio investido" value={money(currentAssets.assets)} sub={'Rendimento '+money(currentAssets.earn)} tone="assets" onClick={()=>openDetail('assets')}/>
   </div>
   {(v.free<0||installment.total>installment.limit&&installment.total>0||due.some(x=>x.date<now))&&<div className="dash-alert" role="status"><AlertTriangle size={17}/><div>{v.free<0&&<div>Falta cobrir com a renda recebida: <b>{money(-v.free)}</b></div>}{installment.total>installment.limit&&installment.total>0&&<div>Parcelamentos acima do limite em <b>{money(-installment.remaining)}</b></div>}{due.some(x=>x.date<now)&&<div>{due.filter(x=>x.date<now).length} compromisso(s) vencido(s) no cadastro</div>}</div></div>}
   <div className="dash-sections">
    <Panel title="Distribuição das despesas" action="Detalhes" onAction={()=>openDetail('expenses')}>
      <div className="dash-share">{shares.map(x=><div key={x.name}><div className="dash-share-line"><span><i style={{background:x.color}}/>{x.name}</span><b>{money(x.amount)}</b></div><div className="dash-share-track"><i style={{background:x.color,width:Math.abs(x.amount)/shareMax*100+'%'}}/></div></div>)}</div>
    </Panel>
    <Panel title="Parcelamentos" action="Cartões" onAction={()=>jump(3)}>
      <div className="dash-installment"><strong>{installment.income?installment.pct.toLocaleString('pt-BR',{maximumFractionDigits:1})+'%':'—'}</strong><span>da renda · limite {s.config.installmentLimit??10}%</span></div>
      <Progress value={installment.usage}/>
      <div className="dash-pair"><div><small>Comprometido</small><b>{money(installment.total)}</b></div><div><small>Disponível para parcelas</small><b className={installment.remaining<0?'red':''}>{money(installment.remaining)}</b></div></div>
    </Panel>
    <Panel title="Próximos vencimentos" action="Cartões" onAction={()=>jump(3)}>
      {due.length?due.slice(0,5).map(x=><Row key={x.id} name={x.name} sub={(x.date<now?'Vencido · ':'')+shortDate(x.date)+(x.card?' · Fatura':'')} value={money(x.amount)} tone={x.date<now?'red':''} onClick={()=>jump(x.card?3:1,x.month,x.card,x.card?undefined:'expense')}/>):<p className="dash-empty">Nenhum compromisso pendente até o fim do próximo mês.</p>}
      {due.length>5&&<details className="dash-more"><summary>Mais {due.length-5} compromisso(s)</summary>{due.slice(5).map(x=><Row key={x.id} name={x.name} sub={shortDate(x.date)} value={money(x.amount)} onClick={()=>jump(x.card?3:1,x.month,x.card,x.card?undefined:'expense')}/>)}</details>}
    </Panel>
    <Panel title="Gastos por categoria" action="Lançamentos" onAction={()=>jump(1,month,undefined,'expense')}>
      {categoryRows.length?(allCategories?categoryRows:categoryRows.slice(0,5)).map(x=><div className="dash-category" key={x.name}><div className="dash-share-line"><Category name={x.name}/><b>{money(x.amount)}</b></div><Progress color={categoryColor(s,x.name)} value={Math.abs(x.amount)*100/Math.max(1,...categoryRows.map(r=>Math.abs(r.amount)))}/></div>):<p className="dash-empty">Sem despesas no mês.</p>}
      {categoryRows.length>5&&<button className="dash-link" onClick={()=>setAllCategories(x=>!x)}>{allCategories?'Mostrar menos':'Todas as categorias'}<ChevronRight size={14}/></button>}
    </Panel>
    {budget.length>0&&<Panel title="Orçamento em atenção" action="Planejamento" onAction={()=>jump(2)}>{budget.map(x=><div key={x.name} className="dash-category"><div className="dash-share-line"><Category name={x.name}/><b className={x.amount>x.budget?'red':''}>{Math.round(x.amount/x.budget*100)}%</b></div><Progress value={x.amount/x.budget*100}/><small className="muted">{money(x.amount)} de {money(x.budget)}</small></div>)}</Panel>}
    <Panel title="Receitas e despesas" action="Relatórios" onAction={()=>jump(8)}>
      <div className="dash-legend"><span><i style={{background:'var(--income-chart)'}}/>Receitas</span><span><i style={{background:'var(--expense-chart)'}}/>Despesas</span><small>6 meses</small></div><Chart data={history}/>
    </Panel>
    {s.investments.length>0&&<Panel title="Evolução do patrimônio" action="Investimentos" onAction={()=>jump(6,current)}><div className="dash-portfolio">{portfolio.map(x=><div key={x.m}><span title={money(x.value)} style={{height:positive(x.value)/portfolioMax*100+'%'}}/><small>{monthShort(x.m)}</small></div>)}</div><details className="dash-more"><summary>Valores por mês</summary>{portfolio.map(x=><Row key={x.m} name={monthShort(x.m)} value={money(x.value)}/>)}</details></Panel>}
    <Panel title="Últimos lançamentos" action="Ver todos" onAction={()=>jump(1)}>{recent.length?recent.map(x=><Row key={x.id} name={x.name} sub={shortDate(x.date)+' · '+(x.category||kind[x.type])+' · '+statusLabel(x)} value={money(x.amount)} tone={x.type==='expense'?'red':x.type==='income'?'green':''} onClick={()=>jump(1,month,undefined,x.type)}/>):<p className="dash-empty">Nenhum lançamento neste período.</p>}</Panel>
   </div>
   {detail&&<div className="overlay" onClick={()=>setDetail(null)}><section role="dialog" aria-modal="true" aria-label={detailTitles[detail]} className="dialog dash-detail" onClick={e=>e.stopPropagation()}><div className="sectionhead"><h2>{detailTitles[detail]}</h2><button className="smallbtn" aria-label="Fechar detalhes" onClick={()=>setDetail(null)}><X size={20}/></button></div>{details}</section></div>}
 </div>;
}
