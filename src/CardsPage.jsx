
import React,{useState} from 'react';
import {CreditCard,Plus,Pencil,Trash2,ChevronDown,ChevronRight,CalendarDays,Info,X,AlertTriangle,Scissors} from 'lucide-react';
import {money,today,currentMonth,shift,day,monthLabel,monthRows,cardCredit,invoicePayments,sum,cardBinding} from './finance';
import {invoiceSummary} from './cardLedger';
import {BillBreakdown} from './BillBreakdown.jsx';
import {CreditAudit} from './CreditAudit.jsx';
import {CardPurchases} from './CardPurchases.jsx';
import {Category,FutureCalendar} from './improvements';
import {displayCardColor,isInstallment,installmentsByMonth,limitInfo} from './limits';
import {billMonths,installmentValue} from './purchaseCorrection';

const shortMonth=m=>m.slice(5)+'/'+m.slice(2,4);
const shortDate=d=>d?d.slice(8,10)+'/'+d.slice(5,7)+'/'+d.slice(0,4):'—';
const owner=(s,x)=>['0','1'].includes(String(x.person))?'Individual · '+(s.config.names[Number(x.person)]||'Integrante'):'Compartilhada · Casal';
const cap=n=>Math.min(100,Math.max(0,n));
const scheduled=(x)=>billMonths(x,shift).filter(m=>!x.excludedBillMonths?.includes(m));
function Line({label,amount}){return <div className="cc-line"><span>{label}</span><b>{money(amount)}</b></div>}
function Fold({title,sub,children,className=''}){return <details className={'cc-fold '+className}><summary><span>{title}{sub&&<small>{sub}</small>}</span><ChevronDown size={16}/></summary><div className="cc-fold-body">{children}</div></details>}
function Action({icon:Icon,label,onClick,disabled,danger}){return <button type="button" className={'cc-icon '+(danger?'danger':'')} title={label} aria-label={label} onClick={onClick} disabled={disabled}><Icon size={16}/></button>}
function CardSummary({s,card,month,credit,busy,closed,onEditCard,onRemoveCard,onInvoice,onPayment,onSaveReview,onEditPayment}){
 const binding=cardBinding(s,card.id);
 const detail=invoiceSummary(s,card,month,credit);
 const charges=detail.final,paid=detail.paid;
 const pending=sum(invoicePayments(s,card.id,month).filter(x=>x.status!=='paid'||x.date>today()));
 const nextDue=credit.bills.filter(x=>x.unpaid>0&&day(x.month,card.due)>=today()).sort((a,b)=>a.month.localeCompare(b.month))[0];
 const due=detail.q?.due||day(month,card.due);
 const nextDate=nextDue?day(nextDue.month,card.due):null;
 const billStatus=detail.remaining===0?(detail.covered?'Em fatura posterior':detail.reference?.apply||detail.confirmed?'Conferida':detail.audited?.charges>0?'Sem saldo em aberto':'Sem dívida identificada'):paid>0?'Parcialmente paga':'Em aberto';
 return <article className="panel cc-card" style={{'--card-color':displayCardColor(card.color)}}>
  <div className="cc-card-head"><span className="cc-card-icon"><CreditCard size={20}/></span><div className="cc-card-name"><h2>{card.name}</h2><small>{[card.bank,s.config.names[Number(card.holder)]].filter(Boolean).filter((x,i,a)=>a.indexOf(x)===i&&x!==card.name).join(' · ')||'Cartão de crédito'}</small></div><div className="cc-actions"><Action icon={Pencil} label={'Editar cartão '+card.name} onClick={()=>onEditCard(card)} disabled={busy}/><Action icon={Trash2} danger label={'Excluir cartão '+card.name} onClick={()=>onRemoveCard(card)} disabled={busy}/></div></div>
  <small className="footnote">{binding.account?'Conta vinculada · '+binding.account.name:'Edite o cartão para vincular uma conta bancária.'}</small>
  <div className="cc-limit"><div className="cc-primary-label"><span>Limite disponível</span><Info size={13} aria-label="Estimado na data atual"/></div><strong className={credit.available<0?'cc-negative':''}>{money(credit.available)}</strong><div className="cc-limit-track" role="progressbar" aria-label="Limite utilizado" aria-valuemin={0} aria-valuemax={100} aria-valuenow={credit.total?cap(credit.used/credit.total*100):0}><i style={{width:credit.total?cap(credit.used/credit.total*100)+'%':'0%',background:credit.available<0?'var(--danger-dark)':'var(--action)'}}/></div><div className="cc-limit-values"><div><small>Total</small><b>{money(credit.total)}</b></div><div><small>Utilizado</small><b>{money(credit.used)}</b></div></div></div>
  <div className="cc-invoice"><div className="cc-invoice-head"><div><small>Fatura em aberto · {shortMonth(month)}</small><strong className={detail.remaining>0?'cc-debt':''}>{money(detail.remaining)}</strong></div><span className={'pill '+(detail.remaining?'pending':'')}>{billStatus}</span></div>
    <div className="cc-invoice-grid"><div><small>Pagamentos aplicados</small><b>{money(paid)}</b></div><div><small>Vencimento da fatura</small><b>{shortDate(due)}</b></div><div><small>Próxima prevista · {shortMonth(shift(month,1))}</small><b>{money(detail.next)}</b></div><div><small>Parcelas futuras em aberto</small><b>{money(detail.future)}</b></div></div>
    {nextDate&&nextDate!==due&&<div className="cc-next"><CalendarDays size={13}/> Próximo vencimento: {shortDate(nextDate)}</div>}
    {detail.remaining>0&&due<today()&&<div className="cc-next red"><AlertTriangle size={13}/> Fatura vencida no cadastro</div>}
  </div>
  <div className="cc-main-actions"><button className="btn" onClick={()=>onInvoice(card.id,month)}><Pencil size={14}/> {closed?'Consultar fatura':'Editar fatura'}</button><button className="btn primary" disabled={closed||busy} onClick={()=>onPayment(card,month,detail.remaining)}>Registrar pagamento</button></div>
  <Fold title="Compras e pagamentos" sub={money(detail.purchases)+' em compras'}>{[['Compras do período',detail.purchases],['Compras à vista',detail.oneOff],['Compras parceladas',detail.installment],['Cobranças recorrentes',detail.recurring],['Encargos',detail.fees],['Créditos e estornos',detail.credits],['Base consolidada',detail.base],['Quitação conferida',detail.settled],['Total líquido',charges],['Pagamentos aplicados',paid],['Dos quais antecipados',detail.advances],['Saldo em aberto',detail.remaining],['Próxima fatura prevista',detail.next],['Parcelas futuras em aberto',detail.future]].map(([label,amount])=><Line key={label} label={label} amount={amount}/>)}{pending>0&&<Line label="Pagamento previsto" amount={pending}/>} {paid>charges&&<Line label="Crédito excedente" amount={paid-charges}/>}</Fold>
  <Fold title="Limite e conciliação" sub="Composição, pagamentos e referência bancária">
   <p className="footnote">Limite estimado na data de hoje, independente do mês selecionado. Previsões de cobranças não confirmadas não consomem crédito. Pagamentos de fatura não são novas despesas.</p>
   <BillBreakdown key={card.id+month} detail={detail} month={month}/>
   <CreditAudit state={s} card={card} credit={credit} busy={busy} onEditPayment={onEditPayment} onSave={r=>onSaveReview(card.id,r)}/>
  </Fold>
  {(detail.q||detail.reference)&&<Fold title="Referências bancárias">{detail.q&&<><p className="footnote">Emissão: {detail.q.issue} · vencimento: {detail.q.due}</p>{[['Fatura anterior',detail.q.previous],['Compras',detail.q.purchases],['IOF',detail.q.iof],['Outros',detail.q.other],['Pagamentos recebidos no período',detail.priorPayments],['Calculado',detail.calculated],['Oficial',detail.q.official],['Diferença',detail.delta],['Limite utilizado na emissão',detail.q.used],['Próxima fatura na emissão',detail.q.next],['Saldo futuro na emissão',detail.q.future],['Diferença lançamentos / documento',detail.ledgerDelta]].map(([label,amount])=><Line key={label} label={label} amount={amount}/>)}<p className="footnote">Valores históricos do documento, não atualizados pelo banco em tempo real.</p></>}{detail.reference&&<p className="footnote">Saldo informado em {detail.reference.date}: {money(detail.reference.amount)}. {detail.reference.apply?'Base confirmada, quando aplicável.':'Referência para comparação.'}</p>}</Fold>}
 </article>;
}
function ManagePurchase({s,x,credit,mode,busy,onClose,onDelete,onCancel}){
 const months=scheduled(x),future=months.filter(m=>m>currentMonth());
 const [cut,setCut]=useState(future[0]||''),[saving,setSaving]=useState(false),[problem,setProblem]=useState('');
 const affected=mode==='delete'?months:future.filter(m=>m>=cut);
 const card=s.cards.find(c=>c.id===x.card);
 const protectedMonth=m=>s.closed.includes(m);
 const verified=m=>x.installmentActuals?.[m]!==undefined||(credit?.items||[]).some(r=>r.id===x.id&&r.month===m&&r.reductions?.length>0)||(s.statementSnapshots||[]).some(r=>r.card===x.card&&r.month===m)||card?.creditReview?.settled?.[m]||card?.creditReview?.billReferences?.[m]?.some(r=>r.apply);
 const blocked=affected.some(protectedMonth)||(mode==='future'&&affected.some(verified));
 const total=sum(affected.map(m=>({amount:installmentValue(x,m,shift)})));
 const save=async()=>{
   if(!affected.length||blocked||saving||busy)return;
   setSaving(true);setProblem('');
   try{const ok=mode==='delete'?await onDelete(x):await onCancel(x,affected);if(ok)onClose();else setProblem('Não foi possível salvar. Confira o aviso da aplicação.');}finally{setSaving(false);}
 };
 return <div className="overlay" onClick={onClose}><section className="dialog cc-manage" role="dialog" aria-modal="true" aria-label={mode==='delete'?'Excluir parcelamento':'Encerrar parcelas futuras'} onClick={e=>e.stopPropagation()}>
  <div className="sectionhead"><h2>{mode==='delete'?'Excluir parcelamento':'Encerrar parcelas futuras'}</h2><Action icon={X} label="Fechar" onClick={onClose} disabled={saving}/></div><h3>{x.name}</h3>
  {mode==='delete'?<p>Exclui a compra inteira do cadastro, inclusive parcelas anteriores. Pagamentos e documentos bancários não serão apagados. Use apenas para cadastro indevido; para cancelar próximas cobranças, escolha encerrar.</p>:<><p>Retira somente as parcelas futuras do planejamento e do cálculo de crédito, preservando as anteriores. Confirme primeiro o cancelamento ou estorno no banco.</p><label className="field">A partir da fatura<select value={cut} onChange={e=>setCut(e.target.value)}>{!future.length&&<option value="">Sem parcelas futuras</option>}{future.map(m=><option key={m} value={m}>{monthLabel(m)}</option>)}</select></label></>}
  <div className="cc-manage-total"><span>{affected.length} parcela(s) afetada(s)</span><b>{money(total)}</b></div>
  {blocked&&<div className="alert">{affected.some(protectedMonth)?'Há competências encerradas. Reabra em Relatórios antes de corrigir.':'Há parcelas importadas, conciliadas ou com reduções registradas. Revise a fatura correspondente antes de cancelar.'}</div>}
  {mode==='delete'&&affected.some(verified)&&<p className="footnote">Existem referências financeiras associadas. A exclusão poderá deixar diferenças de conciliação; confira os documentos e pagamentos.</p>}
  {problem&&<div className="alert">{problem}</div>}
  <div className="cc-main-actions"><button className="btn" onClick={onClose} disabled={saving}>Voltar</button><button className="btn danger" disabled={busy||saving||blocked||!affected.length} onClick={save}>{saving?'Salvando…':mode==='delete'?'Excluir compra':'Confirmar encerramento'}</button></div>
 </section></div>;
}
function FutureSummary({s,month}){
 const totals=installmentsByMonth(s),info=Array.from({length:12},(_,i)=>limitInfo(s,shift(month,i),totals)),critical=info.filter(x=>x.total>0&&x.total>x.limit),first=info[0];
 const [expanded,setExpanded]=useState(false);
 return <section className="panel cc-future"><div className="cc-section-head"><div><h2>Comprometimento futuro</h2><small>Todos os cartões · {s.config.installmentLimit??10}% da renda recorrente</small></div></div>
  <div className="cc-future-stats"><div><small>Comprometido · {shortMonth(month)}</small><strong>{money(first.total)}</strong></div><div><small>Disponível para parcelas</small><strong className={first.remaining<0?'red':''}>{money(first.remaining)}</strong></div></div>
  {critical.length>0?<div className="cc-critical"><AlertTriangle size={15}/><div><b>{critical.length} mês(es) acima do limite</b><small>{critical.slice(0,3).map(x=>shortMonth(x.m)+' ('+money(-x.remaining)+')').join(' · ')}{critical.length>3?' · +'+(critical.length-3):''}</small></div></div>:<div className="cc-ok">Nenhum mês acima do limite nos próximos 12 meses.</div>}
  <div className="cc-mini-chart" aria-label="Comprometimento dos próximos seis meses">{info.slice(0,6).map(x=><div key={x.m}><div className="cc-mini-track"><i style={{height:cap(x.usage)+'%',background:x.usage>100?'var(--red)':x.usage>80?'var(--gold)':'var(--blue)'}}/></div><small>{shortMonth(x.m)}</small><b>{x.income?x.pct.toLocaleString('pt-BR',{maximumFractionDigits:0})+'%':'—'}</b></div>)}</div>
  <button type="button" className="cc-more" aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>{expanded?'Recolher calendário':'Ver calendário completo · 12 meses'}<ChevronDown size={16}/></button>
  {expanded&&<div className="cc-full-calendar"><FutureCalendar s={s} month={month} rows={monthRows}/></div>}
 </section>;
}
export function CardsPage({s,month,filter,setFilter,busy,closed,onAdd,onReconcile,onEditCard,onRemoveCard,onInvoice,onPayment,onEditPurchase,onEditPayment,onSaveReview,onRemovePurchase,onCancelFuture,onEditSeries,onDeleteOccurrence,onCancelRecurring,onScopeDelete}){
 const [manage,setManage]=useState(null);
 const visible=s.cards.filter(c=>filter==='all'||c.id===filter);
 const credits=new Map(s.cards.map(c=>[c.id,cardCredit(s,c.id)]));
 const openManage=(x,mode)=>setManage({id:x.id,mode});
 const managed=manage&&s.entries.find(x=>x.id===manage.id);
 return <div className="cc-page">
  <div className="cc-toolbar"><select className="filter" aria-label="Filtrar cartão" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">Todos os cartões</option>{s.cards.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select><button className="btn" onClick={onReconcile}>Conciliar faturas</button><button className="btn primary" disabled={busy} onClick={onAdd}><Plus size={15}/> Cartão</button></div>
  {filter==='all'&&s.cards.length>1&&<Fold title="Resumo dos cartões" sub={money(visible.reduce((n,x)=>n+credits.get(x.id).available,0))+' disponíveis'}>{[['Limite total','total'],['Limite utilizado','used'],['Limite disponível','available']].map(([label,key])=><Line key={key} label={label} amount={visible.reduce((n,x)=>n+credits.get(x.id)[key],0)}/>)}<Line label="Faturas em aberto do mês" amount={sum(visible.map(c=>({amount:credits.get(c.id).bills.find(b=>b.month===month)?.unpaid||0})))}/></Fold>}
  <div className="cc-cards-grid">{visible.map(card=><CardSummary key={card.id+'|'+month} {...{s,card,month,credit:credits.get(card.id),busy,closed,onEditCard,onRemoveCard,onInvoice,onPayment,onSaveReview,onEditPayment}}/>)}</div>
  {!s.cards.length&&<div className="panel cc-empty">Cadastre seu primeiro cartão para acompanhar as faturas.</div>}
  <FutureSummary s={s} month={month}/>
  <CardPurchases {...{s,month,credits,busy,onEdit:onEditPurchase,onEditSeries,onManageInstallment:openManage,onDeleteOccurrence,onCancelRecurring,onScopeDelete}}/>
  {managed&&<ManagePurchase key={managed.id+'|'+manage.mode} s={s} x={managed} credit={credits.get(managed.card)} mode={manage.mode} busy={busy} onClose={()=>setManage(null)} onDelete={onRemovePurchase} onCancel={onCancelFuture}/>}
 </div>;
}
