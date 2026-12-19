import test from 'node:test'
import assert from 'node:assert/strict'
import {empty} from '../backend/rules.js'
import {collectPurchases,filterPurchases,purchaseRange,filterEntries,entryTotals,filterError,entryPeriod} from '../src/cardPurchases.js'
import {invoiceSummary} from '../src/cardLedger.js'

const now='2024-03-03'
const defaults={mode:'all',category:'all',card:'all',person:'all',type:'all',status:'all'}
function fixture(){
 const s=empty()
 s.cards=[{id:'c',due:12,close:5,limit:100000}]
 const base={card:'c',type:'expense',status:'pending',person:'shared',category:'Casa'}
 s.entries=[
  {...base,id:'a',name:'Zebra',date:'2024-02-26',first:'2024-03',amount:2001,parts:2},
  {...base,id:'b',name:'Água',date:now,first:'2024-03',amount:400,parts:1},
  {...base,id:'d',name:'Antiga',date:'2024-03-01',first:'2024-03',amount:900,parts:1,setupImported:true}
 ]
 s.fixed=[{...base,id:'f',name:'Internet',amount:1500,due:28,start:'2024-02',firstBill:'2024-03',billingSchedule:'charge'}]
 return s
}
const collect=(s,month='2024-03',history=false)=>collectPurchases(s,month,history,new Map(),now)
const filter=(rows,options)=>filterPurchases(rows,{...defaults,...options},now)
test('datas adicionais, ordem inversa e limites em centavos são compartilhados',()=>{
 assert.deepEqual(purchaseRange({period:'yesterday'},'2024-03-01'),['2024-02-29','2024-02-29'])
 const rows=collect(fixture())
 assert.deepEqual(filter(rows,{period:'specific',from:now}).map(x=>x.row.name),['Água'])
 assert.deepEqual(filter(rows,{order:'reverse',min:'9,00',max:'15.00'}).map(x=>x.row.name),['Zebra','Internet','Antiga'])
 assert.ok(filterError({min:'15',max:'14,99'}))
 assert.equal(filter(rows,{period:'custom',from:now,to:''}).length,0)
})
test('lançamentos combinam filtros, datas efetivas e previstas, origem e destino sem alterar indicadores',()=>{
 const base={date:now,account:'a',person:'shared',status:'paid',method:'PIX'}
 const rows=[
  {...base,id:'i',name:'Crédito',type:'income',amount:2050,plannedDate:'2024-03-01',category:'Bolsa',incomeSource:true},
  {...base,id:'e',name:'Lanche',type:'expense',amount:110,category:'Alimentação',status:'pending'},
  {...base,id:'t',name:'Mover',type:'transfer',destination:'b',amount:9000},
  {...base,id:'p',name:'Fatura',type:'payment',amount:1200}
 ]
 const before=structuredClone(rows)
 const f={basis:'planned',period:'specific',from:'2024-03-01',movement:'income',method:'PIX',account:'a',search:'credito',origin:'source',person:'shared',category:'Bolsa',status:'Recebido',type:'shared',min:'20,50',max:'20,50'}
 assert.deepEqual(filterEntries(rows,f),[rows[0]])
 assert.equal(filterEntries(rows,{...f,basis:'actual'}).length,0)
 assert.deepEqual(filterEntries(rows,{account:'b'}),[rows[2]])
 assert.deepEqual(filterEntries(rows.slice(0,2),{order:'category'}),[rows[1],rows[0]])
 assert.deepEqual(entryTotals(filterEntries(rows,{})),{income:2050,expense:110,net:1940})
 assert.deepEqual(rows,before)
})
test('período de lançamentos atravessa competências sem repetir uma fonte de renda',()=>{
 const s=empty()
 s.incomeSources=[{id:'r',name:'Bolsa',start:'2024-02',frequency:1,due:28,amount:800}]
 s.overrides['income-r-2024-02']={status:'paid',amount:800,date:now}
 const f={period:'specific',from:now,basis:'actual'}
 const rows=entryPeriod(s,'2024-01',[],f,new Map())
 assert.equal(filterEntries(rows,f).length,1)
})
test('intervalos inclusivos atravessam mês, ano e fevereiro bissexto',()=>{
 const range=period=>purchaseRange({period},now)
 assert.deepEqual(range('today'),[now,now])
 assert.deepEqual(range('week'),['2024-02-26',now])
 assert.deepEqual(range('days30'),['2024-02-03',now])
 assert.deepEqual(range('month'),['2024-03-01','2024-03-31'])
 assert.deepEqual(range('previous'),['2024-02-01','2024-02-29'])
 assert.deepEqual(purchaseRange({period:'previous'},'2025-01-10'),['2024-12-01','2024-12-31'])
})
test('data de origem é independente do vencimento e do período da fatura',()=>{
 const s=fixture(), rows=collect(s)
 assert.deepEqual(filter(rows,{period:'previous'}).map(x=>x.purchaseDate),['2024-02-28','2024-02-26'])
 assert.equal(filter(rows,{period:'today'})[0].row.name,'Água')
 assert.equal(filter(rows,{period:'week'}).length,3)
 const options={period:'custom',from:'2024-02-26',to:'2024-02-26',mode:'installment',category:'Casa',type:'shared',person:'shared',card:'c',search:'zeb',status:'open'}
 assert.deepEqual(filter(collect(s,'2024-04'),options).map(x=>x.row.amount),[1001])
 assert.deepEqual(filter(collect(s,'2024-04',true),options).map(x=>x.row.amount),[1001,1000])
 assert.equal(filter(rows,{...options,from:now}).length,0)
 assert.equal(filter(rows,{...options,to:''}).length,0)
})
test('ordena sem alterar a fatura e mantém registros sem data no fim da ordem cronológica',()=>{
 const s=fixture(), before=structuredClone(s), rows=collect(s), original=structuredClone(rows)
 const names=order=>filter(rows,{order}).map(x=>x.row.name)
 assert.deepEqual(names(),['Água','Internet','Zebra','Antiga'])
 assert.deepEqual(names('oldest'),['Zebra','Internet','Água','Antiga'])
 assert.deepEqual(names('description'),['Água','Antiga','Internet','Zebra'])
 assert.deepEqual(names('low'),['Água','Antiga','Zebra','Internet'])
 assert.deepEqual(names('high'),['Internet','Zebra','Antiga','Água'])
 assert.equal(filter(rows,{period:'previous'}).reduce((n,x)=>n+x.row.amount,0),2500)
 const summary=invoiceSummary(s,s.cards[0],'2024-03')
 assert.equal(summary.scheduled,3800)
 assert.equal(summary.forecast,0)
 assert.equal(summary.final,3800)
 assert.equal(summary.remaining,3800)
 assert.deepEqual(rows,original)
 assert.deepEqual(s,before)
})
