import {normalize} from './nubank.js'

export const transferAccounts=r=>r.signed>0
  ?{account:r.destination,destination:r.account}
  :{account:r.account,destination:r.destination}

// Document numbers can repeat. Only a declared transaction identifier is unique.
export function bankKey(r){
  if(!r.account)return ''
  if(r.transactionId)return JSON.stringify(['transaction',r.account,r.transactionId])
  return JSON.stringify(['movement',r.account,r.originalDate||r.date,r.signed,normalize(r.title),r.bankId||'',r.ordinal])
}
export function sameDescription(a,b){
  const x=normalize(a),y=normalize(b)
  if(!x||!y)return false
  if(x===y||x.includes(y)||y.includes(x))return true
  const words=x.split(' ').filter(w=>w.length>=4)
  return words.some(w=>y.split(' ').includes(w))
}
export function possibleMovement(x,r){
  const type=r.kind==='refund'?'expense':r.kind
  const delta=Math.abs(new Date(x.date)-new Date(r.date))/86400000
  if(x.incomeDuplicateOf||x.hidden||x.card&&x.type==='expense')return false
  if(x.type==='transfer'){
    const side=r.signed>0?x.destination:x.account
    const other=r.signed>0?x.account:x.destination
    return ['transfer','review'].includes(type)&&side===r.account&&(!r.destination||other===r.destination)&&x.amount===r.amount&&delta<=3
  }
  if(type!=='review'&&type!==x.type)return false
  if(type==='review'&&!(r.signed>0?['income','withdraw']:['expense','invest','payment']).includes(x.type))return false
  if(x.account&&r.account&&x.account!==r.account)return false
  if(x.type==='payment'&&r.card&&x.card!==r.card)return false
  if(x.investment&&r.investment&&x.investment!==r.investment)return false
  if(x.type==='expense'&&(x.amount<0)!==(r.signed>0))return false
  const similar=sameDescription(x.name,r.name)||sameDescription(x.importOriginal,r.title)
  const sameAmount=Math.abs(Math.abs(x.amount)-r.amount)<=1
  return sameAmount&&(delta<=3||similar&&delta<=10||x.status==='pending'&&delta<=31)||
    similar&&x.status==='pending'&&delta<=10
}

export function reviewLabel({r,exact,matching,cross}){
  if(exact.length)return 'Já cadastrado'
  if(r.invalid||r.kind==='review'||r.splitReview)return 'Necessita de revisão'
  if(matching.some(x=>x.status==='pending'&&(!x.card||x.type==='payment'||x.cardMode==='recurring'&&!x.posted)))return 'Correspondência com lançamento previsto'
  if(matching.length||cross)return 'Possível duplicata'
  if(r.kind==='transfer'&&!r.destination||r.kind==='payment'&&!r.card||['invest','withdraw'].includes(r.kind)&&!r.investment)return 'Necessita de revisão'
  return 'Novo lançamento'
}

export function settleMovement(entry,r){
  if(entry.status==='paid')return
  entry.plannedDate??=entry.date
  entry.plannedAmount??=entry.amount
  if(entry.type==='income'){
    entry.forecastAmount=entry.plannedAmount
    entry.editedPlan=true
  }
  entry.date=r.date
  entry.status='paid'
  entry.amount=r.kind==='refund'?-r.amount:r.amount
  if(r.kind==='transfer')Object.assign(entry,transferAccounts(r))
  else entry.account=r.account
  if(r.kind==='payment'){entry.card=r.card;entry.billMonth=r.paymentMonth}
  if(r.kind==='invest'||r.kind==='withdraw')entry.investment=r.investment
}
