import test from 'node:test'
import assert from 'node:assert/strict'
import {empty,validatePurchases} from '../backend/rules.js'
import {monthRows,metrics,cardBinding,statusLabel,cardCredit,reviewCardRows} from '../src/finance.js'
import {accountPosition,invoiceSummary} from '../src/cardLedger.js'
import {purchaseSituation} from '../src/cardPurchases.js'
import {expenseStatus} from '../src/budgetDetails.js'

const jan='2025-01',feb='2025-02',date=jan+'-02'
function state(){
  const s=empty()
  s.config.start=jan
  s.accounts=[{id:'a',initial:10000},{id:'b',initial:20000}]
  s.cards=[{id:'c',account:'a',close:5,due:15,limit:50000},{id:'d',account:'b',due:20}]
  s.entries=[{id:'x',name:'Compra',type:'expense',method:'Cartão de crédito',card:'c',account:'a',date,first:jan,amount:1001,parts:2,status:'pending'}]
  return s
}
const payment=(amount,extra={})=>({id:'p',name:'Fatura',date:feb+'-03',billMonth:jan,type:'payment',account:'a',card:'c',status:'paid',amount,...extra})
const charge=(s,m=jan)=>monthRows(s,m).find(x=>x.type==='expense')
test('conta e vencimento acompanham o cartão e o servidor recusa combinações incompatíveis',()=>{
  const s=state(),before=structuredClone(s)
  assert.equal(cardBinding(s,'c').account.id,'a')
  assert.ok(cardBinding(s,'').error)
  s.entries[0].card='d'
  assert.equal(charge(s).account,'b')
  assert.equal(charge(s).date,jan+'-20')
  assert.match(validatePurchases(before,s),/conta/)
  s.entries[0].account='b'
  assert.equal(validatePurchases(before,s),'')
  delete s.cards[1].account
  assert.ok(cardBinding(s,'d').error)
  assert.match(validatePurchases(before,s),/conta/)
})
test('baixa por competência, centavos, saldo único e reversão sem mudar a série',()=>{
  const s=state()
  const original=structuredClone(s.entries[0])
  s.entries.push(payment(500))
  assert.equal(statusLabel(charge(s)),'Pago')
  assert.equal(statusLabel(charge(s,feb)),'Em aberto')
  assert.equal(charge(s,feb).amount,501)
  assert.equal(metrics(s,jan).expenseTotal,500)
  assert.equal(metrics(s,feb).expenseTotal,501)
  assert.equal(accountPosition(s,s.accounts[0]).current,9500)
  assert.equal(invoiceSummary(s,s.cards[0],jan).remaining,0)
  s.entries[1].status='pending'
  assert.equal(charge(s).status,'pending')
  assert.equal(accountPosition(s,s.accounts[0]).current,10000)
  assert.deepEqual(s.entries[0],original)
})
test('uma baixa parcial não quita nenhuma linha, nem em Cartões ou Planejamento',()=>{
  const s=state()
  s.entries.push({...s.entries[0],id:'y'},payment(500))
  for(const x of monthRows(s,jan)){
    assert.equal(statusLabel(x),'Em aberto')
    assert.equal(expenseStatus(x,date),'Em aberto')
    assert.equal(purchaseSituation(x,cardCredit(s,'c'),s.cards[0]).status,'open')
  }
  s.entries.push(payment(500,{id:'p2'}))
  assert.ok(monthRows(s,jan).every(x=>x.status==='paid'))
})
test('pagamentos futuros, de outro cartão ou duplicados não quitam a fatura',()=>{
  const s=state()
  s.entries.push(payment(250),payment(250),payment(500,{id:'other',card:'d',account:'b'}),payment(500,{id:'future',date:'2099-12-01'}))
  assert.equal(charge(s).status,'pending')
  assert.equal(accountPosition(s,s.accounts[0]).current,9750)
})
test('cobrança recorrente confirmada permanece aberta até a baixa, sem quitar previsão',()=>{
  const s=state()
  s.entries=[]
  s.fixed=[{id:'f',name:'Assinatura',start:jan,due:2,card:'c',amount:1200,frequency:1}]
  s.overrides['f-'+jan]={posted:true,status:'paid'}
  assert.equal(charge(s).status,'pending')
  assert.equal(charge(s).posted,true)
  s.entries.push(payment(1200))
  assert.equal(charge(s).status,'paid')
  assert.equal(charge(s,feb).posted,false)
  assert.equal(charge(s,feb).status,'pending')
})
test('revisão identifica divergências sem regravar contas, despesas ou pagamentos',()=>{
  const s=state()
  Object.assign(s.entries[0],{account:'b',status:'paid'})
  s.entries.push(payment(100,{account:'b',date}))
  const before=structuredClone(s)
  const findings=reviewCardRows(s,monthRows(s,jan))
  assert.equal(findings.length,2)
  assert.equal(findings[0].issues.length,2)
  assert.equal(accountPosition(s,s.accounts[1]).current,19900)
  assert.deepEqual(s,before)
  assert.equal(validatePurchases(before,s),'')
})
test('estorno e resumo oficial usam saldo auditado sem criar saídas bancárias',()=>{
  const s=state()
  s.entries.push({...s.entries[0],id:'refund',amount:-500,parts:1})
  assert.equal(charge(s).status,'paid')
  assert.equal(accountPosition(s,s.accounts[0]).current,10000)
  s.statementSnapshots=[{card:'c',month:jan,summary:{issue:jan+'-10',official:200}}]
  assert.equal(charge(s).status,'pending')
  s.entries.push(payment(200))
  assert.equal(charge(s).status,'paid')
})
test('rótulos diferenciam receita e despesa comum',()=>{
  assert.equal(statusLabel({type:'income',status:'paid'}),'Recebido')
  assert.equal(statusLabel({type:'expense',status:'paid'}),'Pago')
  assert.equal(statusLabel({type:'income',status:'pending'}),'Pendente')
})
