import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
import * as rules from '../backend/rules.js'
import {parseBankCSV,parsePdfPages,statementTotals,reconciliation,classify} from '../src/bankImport.js'
import {bankKey,possibleMovement,settleMovement,reviewLabel,transferAccounts} from '../src/importReview.js'
import {empty,validState} from '../backend/rules.js'
import {metrics} from '../src/finance.js'
import {accountPosition} from '../src/cardLedger.js'

const pages=[
 `Cliente fictício
VALORES EM R$
Saldo inicial 1.000,00
Rendimento líquido +0,01
Total de entradas +110,00
Total de saídas -36,00
Saldo final 1.074,01
Movimentações
03 JAN 2024 Total de entradas + 110,00
Transferência recebida pelo Pix Empresa 100,00
Tem alguma dúvida?
Extrato gerado dia 06`,
 `Cliente fictício
VALORES EM R$
Teste
Resgate RDB 5,00
Estorno - Transferência enviada pelo Pix 5,00
Total de saídas - 26,00
Compra no débito via NuPay 2,00
Loja do bairro
Pagamento de fatura 20,00
Aplicação RDB 4,00
04 JAN 2024 Total de saídas - 10,00
Pagamento de boleto efetuado 10,00
Ouvidoria 30,00`
]
test('PDF agrupa dias, continua descrições e totais em outra página e ignora rodapés',()=>{
 const doc=parsePdfPages(pages)
 assert.equal(doc.card,false)
 assert.deepEqual(doc.mismatches,[])
 assert.deepEqual(doc.rows.map(r=>r.kind),['review','withdraw','refund','expense','payment','invest','expense'])
 assert.match(doc.rows[0].name,/Empresa Teste/)
 assert.match(doc.rows[3].name,/Loja do bairro/)
 assert.equal(doc.rows.at(-1).date,'2024-01-04')
 assert.deepEqual(statementTotals(doc.rows),{incoming:11000,outgoing:3600,credits:3,debits:4})
 assert.equal(reconciliation(doc).delta,0)
 assert.deepEqual(parsePdfPages(pages.map(p=>p.replace('RDB 4,00','RDB 3,00'))).mismatches,['2024-01-03'])
})
test('mantém faturas de cartão em PDF e CSV e extrato BB',()=>{
 const bill=parsePdfPages(['Data de vencimento: 08 JAN 2024\nTRANSAÇÕES\n21 DEZ Mercado R$ 12,34'])
 assert.equal(bill.card,true)
 assert.equal(bill.rows[0].date,'2023-12-21')
 assert.equal(parseBankCSV('date,title,amount\n2024-01-01,Loja,12.50','teste.csv').card,true)
 const bb=parseBankCSV('Data;Lançamento;Detalhes;Valor\n01/01/2024;Saldo anterior;;34,00\n02/01/2024;Boleto;Escola;-10,00\n02/01/2024;Saldo atual;;24,00','teste.csv')
 assert.equal(bb.rows.length,1)
 assert.equal(reconciliation(bb).delta,0)
 assert.equal(classify('Pagamento de fatura',-200,false),'payment')
})
test('identidade por conta e transação independe do período, nome editado e arquivo',()=>{
 const read=text=>parseBankCSV('Data;Valor;Identificador;Descrição\n'+text,'teste.csv').rows
 const [a,b]=read('02/01/2024;-12,34;A;Mercado\n02/01/2024;-12,34;B;Mercado')
 const c=read('01/01/2024;1,00;C;Teste\n02/01/2024;-12,34;A;Mercado local')[1]
 const key=(r,account='a')=>bankKey({...r,account})
 assert.equal(key(a),key(c))
 assert.notEqual(key(a),key(b))
 assert.notEqual(key(a),key(a,'b'))
 const rows=parseBankCSV('Data;Valor;Descrição\n02/01/2024;-12,34;Loja\n02/01/2024;-12,34;Loja\n02/01/2024;-12,34;Café','teste.csv').rows
 assert.equal(new Set(rows.map(r=>key(r))).size,3)
 assert.equal(key(rows[0]),key({...rows[0],date:'2024-02-05',name:'Editado'}))
})
test('conciliação atualiza previsão existente uma vez e mantém a categoria',()=>{
 const x={id:'e',date:'2024-01-05',amount:900,status:'pending',type:'income',name:'Bolsa acadêmica',category:'Bolsa',account:'a'}
 const r={kind:'income',date:'2024-01-07',signed:880,amount:880,account:'a',name:'Bolsa academica mensal'}
 assert.ok(possibleMovement(x,r))
 assert.ok(!possibleMovement({...x,account:'b'},r))
 assert.equal(reviewLabel({r,exact:[],matching:[x]}),'Correspondência com lançamento previsto')
 settleMovement(x,r)
 settleMovement(x,r)
 const s=empty()
 s.config.start='2024-01'
 s.accounts=[{id:'a',name:'Conta',initial:0}]
 s.entries=[x]
 assert.equal(validState(s),true)
 assert.equal(x.category,'Bolsa')
 assert.equal(metrics(s,'2024-01').received,880)
 assert.equal(metrics(s,'2024-01').expected,900)
 assert.equal(accountPosition(s,s.accounts[0],'2024-01-10').current,880)
})
test('transferência interna reconhece a outra ponta e não vira receita ou despesa',()=>{
 const r={signed:750,amount:750,account:'b',destination:'a',date:'2024-01-05',kind:'transfer'}
 const x={...transferAccounts(r),type:'transfer',status:'paid',amount:750,id:'t',date:r.date}
 assert.equal(x.account,'a')
 assert.ok(possibleMovement(x,r))
 const s=empty()
 s.entries=[x]
 const m=metrics(s,'2024-01')
 assert.equal(m.received,0)
 assert.equal(m.expenseTotal,0)
})

test('duas importações na mesma revisão só persistem uma vez',async()=>{
 const family={id:'f',owner_email:'a@example.invalid',partner_email:'b@example.invalid',state:empty(),revision:1}
 const db={
   auth:{getUser:async id=>({data:{user:{email:id+'@example.invalid',email_confirmed_at:'ok'}}})},
   from(table){
     const filters={}
     let changes
     return {
       select(){return this},
       eq(k,v){filters[k]=v;return this},
       update(patch){changes=patch;return this},
       async maybeSingle(){
         if(table==='fd_memberships')return {data:{family_id:'f'}}
         if(changes){
           if(filters.revision!==family.revision)return {data:null}
           Object.assign(family,changes)
         }
         return {data:structuredClone(family)}
       }
     }
   }
 }
 // Exercise the production revision check against an in-memory database.
 const code=readFileSync(new URL('../backend/server.js',import.meta.url),'utf8')
   .replace(/^import .*$/gm,'').replace(/^function admin\(\).*$/m,'function admin(){return db}')
   .replace('export function route','function route')
 const handler=vm.runInNewContext(code+"\nroute('family')",{...rules,db,structuredClone})
 const send=async id=>{
   const state=empty()
   state.entries=[{id,type:'expense',amount:100,name:'Teste',date:'2024-01-01',status:'paid',importFingerprint:'registro'}]
   const res={setHeader(){},status(code){this.code=code;return this},json(){return this.code}}
   return handler({method:'PUT',headers:{authorization:'Bearer '+id},body:{revision:1,state}},res)
 }
 assert.deepEqual((await Promise.all([send('a'),send('b')])).sort(),[200,409])
 assert.equal(family.revision,2)
 assert.equal(family.state.entries.length,1)
})
