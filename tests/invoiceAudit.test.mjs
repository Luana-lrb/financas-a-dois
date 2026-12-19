import test from 'node:test'
import assert from 'node:assert/strict'
import {empty} from '../backend/rules.js'
import {cardCredit,monthRows,metrics,sum} from '../src/finance.js'
import {invoiceSummary,accountPosition} from '../src/cardLedger.js'
import {installmentsByMonth} from '../src/limits.js'
import {compareBill} from '../src/billComparison.js'

test('CSV separa pagamentos e estornos, confere previsões e preserva repetições',()=>{
 const row={name:'Loja',amount:125,part:2,parts:3}
 const csv=['date,title,amount','2025-01-01,Loja - Parcela 2/3,1.25','2025-01-01,Loja - Parcela 2/3,1.25',
   '2025-01-01,Estorno,-0.10','2025-01-01,Pagamento recebido,-1.10'].join('\n')
 const result=compareBill(csv,{rows:[row],forecasts:[row]})
 assert.equal(result.net,240)
 assert.deepEqual(result.fileOnly.map(x=>x.amount),[125,-10])
 assert.equal(result.payments.length,1)
 assert.equal(result.forecast.length,1)
 assert.equal(result.unmatched.length,0)
})

const month='2025-03',next='2025-04',date='2025-03-03',asOf='2025-03-22'
const purchase=(id,amount,extra={})=>({id,name:id,type:'expense',card:'card',amount,first:month,parts:1,date,status:'pending',...extra})
const payment=(id,amount,extra={})=>({id,name:id,type:'payment',account:'bank',card:'card',amount,billMonth:month,date:'2025-03-15',status:'paid',...extra})
function state(...entries){
 const s=empty()
 s.config.start='2025-01'
 s.cards=[{id:'card',limit:50000,due:20,close:10}]
 s.accounts=[{id:'bank',initial:50000}]
 s.entries=entries
 return s
}
function inspect(s,m=month){
 const before=structuredClone(s)
 const ledger=cardCredit(s,'card',asOf)
 const d=invoiceSummary(s,s.cards[0],m,ledger)
 assert.equal(d.remaining,d.final-d.paid)
 assert.equal(ledger.used,sum(ledger.items,'remaining'))
 assert.equal(ledger.used,sum(Object.values(d.groups).flat(),'remaining'))
 assert.equal(ledger.available,ledger.total-ledger.used)
 assert.equal(d.remaining,sum(d.groups.current,'remaining'))
 assert.deepEqual(s,before)
 return d
}

test('separa projeção, status legado, despesas futuras e recorrências efetivamente lançadas',()=>{
 const s=state(purchase('antiga',700,{status:'paid'}),purchase('prevista',100,{status:'planned'}),
   purchase('futura',200,{date:'2025-03-25'}),purchase('mensal',330,{cardMode:'recurring',status:'paid'}))
 s.fixed=[{id:'r',name:'Serviço',card:'card',start:month,due:3,amount:999,frequency:1}]
 s.overrides['r-'+month]={status:'paid'}
 let d=inspect(s)
 assert.equal(d.final,2029)
 assert.equal(d.paid,0)
 assert.equal(d.forecast,300)
 assert.equal(d.ledger.used,2029)
 s.overrides['r-'+month].posted=true
 d=inspect(s)
 assert.equal(d.recurring,1329)
 assert.equal(d.remaining,2029)
 assert.equal(d.ledger.used,2029)
 assert.equal(d.next,999)
})

test('pagamentos parciais, estorno, IOF e quitação distinguem despesa e caixa',()=>{
 const s=state(purchase('compra',5000),purchase('IOF',105,{financialFee:true}),
   purchase('estorno',-505),payment('parcial',1200),payment('pendente',3400,{status:'pending'}))
 const d=inspect(s)
 assert.deepEqual([d.charges,d.fees,d.credits,d.final,d.paid,d.remaining],[5105,105,505,4600,1200,3400])
 assert.equal(metrics(s,month).expenseTotal,4600)
 assert.equal(accountPosition(s,s.accounts[0],asOf).current,48800)
 s.entries.at(-1).status='paid'
 assert.equal(inspect(s).remaining,0)
 assert.equal(accountPosition(s,s.accounts[0],asOf).current,45400)
})

test('parcelas em centavos, saldo anterior e compra após fechamento entram uma vez',()=>{
 const s=state(purchase('parcelas',1001,{parts:3}),purchase('anterior',37,{first:'2025-02',date:'2025-02-01'}),
  purchase('nova',456,{first:next,date:'2025-03-12'}),payment('parcial',100))
 const d=inspect(s)
 assert.deepEqual([d.remaining,d.future,d.next,d.ledger.used],[233,668,789,1394])
 assert.equal(sum(d.groups.afterClose,'remaining'),456)
 assert.equal(sum(d.groups.previous,'remaining'),37)
 assert.equal(inspect(s,'2025-05').final,335)
})

test('excedente só avança com autorização e respeita pagamentos específicos',()=>{
 const s=state(purchase('parcelas',3000,{parts:3}),payment('adiantado',1800),payment('abril',500,{billMonth:next}))
 assert.equal(inspect(s).future,1500)
 s.entries[1].creditAdvance=true
 const d=inspect(s)
 assert.equal(d.future,700)
 assert.equal(d.ledger.used,700)
 assert.equal(inspect(s,next).paid,1000)
 assert.equal(inspect(s,'2025-05').advances,300)
 assert.equal(d.ledger.bills.reduce((n,b)=>n+b.paid,0),2300)
})

test('pagamento sem vínculo tem saída bancária mas aguarda conferência da competência',()=>{
 const s=state(purchase('compra',1200),payment('antigo',900,{billMonth:undefined}))
 const d=inspect(s)
 assert.equal(d.paid,0)
 assert.equal(d.remaining,1200)
 assert.ok(d.ledger.payments[0].unlinked)
 assert.equal(accountPosition(s,s.accounts[0],asOf).current,49100)
})

test('identidade importada repetida é única nos limites, planejamento e fatura',()=>{
 const s=state(purchase('a',900,{parts:3,importFingerprint:'csv'}),purchase('b',900,{parts:3,linkedImports:['csv']}))
 assert.equal(inspect(s).ledger.used,900)
 assert.equal(installmentsByMonth(s)[month],300)
 assert.equal(metrics(s,month).expenseTotal,300)
 assert.equal(monthRows(s,month).length,1)
 s.entries[1].linkedImports=[]
 s.entries[1].name='a'
 assert.equal(inspect(s).ledger.used,1800)
 assert.ok(inspect(s).ledger.candidates.length)
})

test('referência de comparação não altera cálculo e resumo oficial não duplica pagamentos',()=>{
 const s=state(purchase('item',500),payment('antes',100,{date:'2025-03-09'}),payment('depois',200))
 s.cards[0].creditReview={billReferences:{[month]:[{date,amount:10,apply:false}]}}
 assert.equal(inspect(s).remaining,200)
 s.statementSnapshots=[{card:'card',month,summary:{issue:'2025-03-10',official:400,purchases:500,pays:100}}]
 const d=inspect(s)
 assert.deepEqual([d.base,d.final,d.paid,d.remaining,d.recorded],[400,400,200,200,300])
})

test('uma ocorrência materializada substitui a virtual sem apagar a série',()=>{
 const s=state(purchase('avulsa',550,{recurringOccurrenceId:'serie-'+month,cardMode:'recurring',posted:true}))
 s.fixed=[{id:'serie',name:'Serviço',card:'card',start:month,due:3,amount:550,frequency:1}]
 s.overrides['serie-'+month]={posted:true}
 const d=inspect(s)
 assert.equal(d.recurring,550)
 assert.equal(d.scheduled,550)
 assert.equal(d.next,550)
})
