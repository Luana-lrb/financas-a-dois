import test from 'node:test'
import assert from 'node:assert/strict'
import {compareBill} from '../src/billComparison.js'
import {empty,validState} from '../backend/rules.js'
import {editReceipt,incomeRows} from '../src/incomeSources.js'
import {metrics,monthRows,cardCredit,day,shift,monthDiff,statusLabel} from '../src/finance.js'
import {accountPosition,invoiceSummary} from '../src/cardLedger.js'
import {reviseFixed,changeDirectSeries} from '../src/cardSchedule.js'

const m='2024-02', next='2024-03', date=m+'-12', key='income-r-'+m
function state(){
 const s=empty()
 s.config.start='2024-01'
 s.accounts=[{id:'a',name:'Conta',initial:3000}]
 s.incomeSources=[{id:'r',name:'Bolsa',amount:900,person:'0',category:'Bolsa',start:'2024-01',due:3,frequency:1,account:'a'}]
 return s
}
const form={name:'Bolsa mensal',plannedDate:m+'-25',plannedAmount:800,amount:770,date,
 status:'paid',account:'a',person:'1',category:'Bolsa',notes:'Ajuste'}
for(const kind of ['virtual','materializada','avulsa'])test('receita '+kind+' preserva previsão ao desfazer e reconfirmar',()=>{
 let s=state()
 if(kind==='avulsa')s.incomeSources=[]
 if(kind!=='virtual'){
   s.entries=[{id:'e',type:'income',date,name:'Bolsa',amount:900,account:'a',status:'pending',person:'0'}]
   if(kind==='materializada'){
     s.entries[0].recurringOccurrenceId=key
     s.overrides[key]={hidden:true}
   }
 }
 const read=()=>metrics(s,m)
 const update=status=>{s=editReceipt(s,read().income[0],{...form,status},date)}
 assert.equal(read().received,0)
 update('paid')
 assert.equal(read().received,770)
 assert.equal(accountPosition(s,s.accounts[0],date).current,3770)
 update('pending')
 assert.equal(read().income.length,1)
 assert.equal(read().income[0].date,form.plannedDate)
 assert.equal(read().received,0)
 assert.equal(read().expected,800)
 assert.equal(read().projectedFree,800)
 assert.equal(read().free,0)
 assert.equal(accountPosition(s,s.accounts[0],date).current,3000)
 assert.equal(read().income[0].notes,form.notes)
 assert.equal(read().income[0].previousReceipt.amount,770)
 if(kind!=='avulsa')assert.equal(metrics(s,next).expected,900)
 update('paid')
 assert.equal(read().received,770)
 assert.equal(read().expected,800)
 assert.equal(validState(s),true)
})
test('somente previsões futuras herdam a edição, sem confirmação por vencimento',()=>{
 const s=state(),r=incomeRows(s,m)[0]
 assert.throws(()=>editReceipt(s,r,{...form,date:m+'-26'},date))
 const changed=editReceipt(s,r,{...form,scope:'future'},date)
 assert.equal(validState(changed),true)
 assert.equal(metrics(changed,'2024-01').expected,900)
 assert.equal(metrics(changed,next).expected,800)
 assert.equal(metrics(changed,next).received,0)
 assert.equal(incomeRows(changed,next)[0].date,next+'-25')
 assert.equal(incomeRows(changed,next)[0].status,'pending')
 assert.equal(incomeRows(s,m)[0].status,'pending')
 s.closed=[m]
 assert.throws(()=>editReceipt(s,r,form,date))
})
test('cobrança bimestral no último dia passa de prevista a aberta e paga sem duplicar',()=>{
 const s=state(), card={id:'c',name:'Cartão',due:10,close:5,limit:5000}
 s.cards=[card]
 s.fixed=[{id:'f',name:'Seguro',card:'c',amount:400,due:31,start:m,frequency:2,billingSchedule:'charge'}]
 const read=asOf=>invoiceSummary(s,card,next,cardCredit(s,'c',asOf))
 assert.equal(read(date).forecast,400)
 assert.equal(read(date).ledger.used,0)
 assert.equal(statusLabel(read(date).rows[0]),'Previsto')
 for(let i=0;i<2;i++){
   const d=read(m+'-29')
   assert.equal(d.final,400)
   assert.equal(d.remaining,400)
   assert.equal(d.ledger.used,400)
   assert.equal(statusLabel(d.rows[0]),'Em aberto')
   assert.equal(d.next,0)
 }
 assert.deepEqual(s.overrides,{})
 s.entries.push({id:'p',type:'payment',card:'c',billMonth:next,amount:400,status:'paid',date:next+'-01'})
 assert.equal(statusLabel(read(next+'-02').rows[0]),'Pago')
 assert.equal(read(next+'-02').ledger.used,0)
})
test('suspensão, retomada e alteração em conta preservam histórico',()=>{
 const s=state(),old={id:'f',name:'Curso',amount:400,due:5,start:m,frequency:1}
 s.fixed=[reviseFixed(s,old,{...old,amount:500,pauseFrom:next+'-01',resumeOn:'2024-04-01'},date,{day,shift,monthDiff})]
 const expense=m=>monthRows(s,m).find(x=>x.type==='expense')
 assert.equal(expense(m).amount,400)
 assert.equal(expense(next),undefined)
 assert.equal(expense('2024-04').amount,500)
 changeDirectSeries(s,{...expense('2024-04'),amount:600,date:'2024-04-08',status:'paid'})
 assert.equal(expense('2024-05').amount,600)
 assert.equal(expense('2024-05').date,'2024-05-08')
 assert.equal(expense('2024-05').status,'pending')
})

test('comparação de valores ignora descrições ambíguas e preserva todas as linhas',()=>{
 const csv='date,title,amount\n2024-01-02,Curso,13.99\n2024-01-02,Clube,2.00'
 const rows=[{name:'Curso',amount:1600},{name:'Clube',amount:350},{name:'Clube',amount:400}]
 const r=compareBill(csv,{rows,forecasts:[]})
 assert.deepEqual(r.differences,[{name:'Curso',amount:201}])
 assert.equal(r.unmatched.length,3)
 assert.equal(r.fileOnly.length,2)
})
