
import {monthRows,scheduledRows,shift,today,sum,day,monthDiff,cardCredit,invoicePayments} from './finance.js';
import {bankPosition} from './bankReconcile.js';
export function invoiceSummary(s,card,month){
  const currentCredit=cardCredit(s,card.id);
  const rows=monthRows(s,month,new Map([[card.id,currentCredit]])).filter(x=>x.card===card.id&&x.type==='expense');
  const positive=rows.filter(x=>x.amount>0),credits=-sum(rows.filter(x=>x.amount<0));
  const installment=sum(positive.filter(x=>Number(x.originalParts||x.parts||1)>1));
  const fees=sum(positive.filter(x=>x.financialFee));
  const recurring=sum(positive.filter(x=>x.cardMode==='recurring'&&!x.financialFee));
  const purchases=sum(positive)-fees,oneOff=purchases-installment-recurring;
  const snapshot=(s.statementSnapshots||[]).filter(x=>x.card===card.id&&x.month===month).at(-1);
  const q=snapshot?.summary;
  const paidRows=invoicePayments(s,card.id,month).filter(x=>x.status==='paid'&&x.date<=today());
  const closeDate=q?.issue||day(card.close<card.due?month:shift(month,-1),card.close);
  const advances=sum(paidRows.filter(x=>x.date<=closeDate));
  // A closed bank statement is an immutable historical reference, not a live bank balance.
  const paid=q?sum(paidRows.filter(x=>x.date>q.issue)):sum(paidRows);
  const final=q?q.official:purchases+fees-credits;
  const priorPayments=q?q.pays:0;
  const confirmed=card.creditReview?.settled?.[month];
  const reference=(card.creditReview?.billReferences?.[month]||[]).filter(r=>r.date<=today()).sort((a,b)=>a.date.localeCompare(b.date)||String(a.at).localeCompare(String(b.at))).at(-1);
  const audited=currentCredit.bills.find(b=>b.month===month);
  const covered=!!(currentCredit.snapshot&&month<currentCredit.snapshot.month);
  const remaining=audited?.unpaid??0;
  const nextMonth=shift(month,1);
  const next=sum(scheduledRows(s,nextMonth).filter(x=>x.card===card.id&&x.type==='expense'));
  let future=0;
  for(let i=1;i<=120;i++)future+=sum(scheduledRows(s,shift(month,i)).filter(x=>x.card===card.id&&x.type==='expense'&&Number(x.originalParts||x.parts||1)>1));
  const ledger=currentCredit;
  const calculated=q?q.previous+q.purchases+q.iof+q.other-q.pays:null;
  return {rows,purchases,installment,oneOff,recurring,fees,credits,advances,priorPayments,final,paid,remaining,confirmed,reference,covered,audited,next,future,ledger,q,calculated,delta:q?calculated-q.official:null,ledgerDelta:q?sum(rows)-q.purchases-q.iof-q.other:null};
}
export function accountPosition(s,a,asOf=today()){return bankPosition(s,a,asOf,{monthRows:scheduledRows,shift,monthDiff});}
export function accountBalance(s,a){return accountPosition(s,a).current;}
