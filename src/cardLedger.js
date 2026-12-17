import {monthRows,scheduledRows,shift,today,sum,day,monthDiff,cardCredit} from './finance.js';
import {bankPosition} from './bankReconcile.js';

// Grupos disjuntos do limite. Os abatimentos já estão refletidos em remaining.
export function limitBreakdown(ledger,month,closeDate){
  const groups={previous:[],current:[],afterClose:[],future:[],other:[]}
  const reductions=[]
  for(const item of ledger.items){
    if(item.excluded)continue
    for(const r of item.reductions) reductions.push({...r,month:item.month,name:item.name})
    if(item.remaining<=0)continue
    const group=item.month<month?'previous':item.month===month?'current':
      item.total>1?'future':item.date>closeDate?'afterClose':'other'
    groups[group].push(item)
  }
  return {groups,reductions}
}

export function invoiceSummary(s,card,month,ledger=cardCredit(s,card.id)){
  const audits=new Map([[card.id,ledger]])
  const chargesFor=m=>monthRows(s,m,audits).filter(x=>x.card===card.id&&x.type==='expense')
  const rows=chargesFor(month)
  const audited=ledger.bills.find(b=>b.month===month)
  const covered=!!(ledger.snapshot&&month<ledger.snapshot.month)
  const snapshot=(s.statementSnapshots||[]).filter(x=>x.card===card.id&&x.month===month&&x.summary?.issue<=ledger.asOf)
    .sort((a,b)=>a.summary.issue.localeCompare(b.summary.issue)).at(-1)
  const q=snapshot?.summary
  const closeDate=q?.issue||day(Number(card.close)<Number(card.due)?month:shift(month,-1),card.close)
  const confirmed=card.creditReview?.settled?.[month]
  const reference=(card.creditReview?.billReferences?.[month]||[]).filter(r=>r.date<=ledger.asOf)
    .sort((a,b)=>a.date.localeCompare(b.date)||String(a.at).localeCompare(String(b.at))).at(-1)
  const {groups,reductions}=limitBreakdown(ledger,month,closeDate)
  const identified=new Set(ledger.items.filter(i=>i.month===month).map(i=>i.id))
  const forecasts=rows.filter(x=>!identified.has(x.id))
  const nextMonth=shift(month,1)
  const nextIds=new Set(ledger.items.filter(i=>i.month===nextMonth).map(i=>i.id))
  const next=(ledger.bills.find(b=>b.month===nextMonth)?.unpaid||0)+sum(chargesFor(nextMonth).filter(x=>!nextIds.has(x.id)))
  const calculated=q?(q.previous||0)+(q.purchases||0)+(q.iof||0)+(q.other||0)-(q.pays||0):null
  const {charges=0,base=0,credits=0,fees=0,installment=0,recurring=0,settled=0,paid=0,recorded=0,advances=0,net=0,unpaid=0}=audited||{}
  const purchases=charges-fees-base
  return {rows,groups,reductions,forecasts,scheduled:sum(rows),forecast:sum(forecasts),charges,base,settled,
    purchases,installment,oneOff:purchases-installment-recurring,recurring,fees,credits,advances,
    priorPayments:q?.pays||0,final:net,paid,recorded,remaining:unpaid,confirmed,reference,covered,audited,next,
    future:sum(groups.future,'remaining'),ledger,q,calculated,delta:q?calculated-q.official:null,
    ledgerDelta:q?sum(rows)-(q.purchases||0)-(q.iof||0)-(q.other||0):null}
}
export function accountPosition(s,a,asOf=today()){return bankPosition(s,a,asOf,{monthRows:scheduledRows,shift,monthDiff});}
export function accountBalance(s,a){return accountPosition(s,a).current;}
