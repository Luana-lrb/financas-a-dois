import React,{useState} from 'react'
import {money,monthLabel,sum} from './finance.js'
import {parseMoneyInput} from './MoneyInput.jsx'
import {compareBill} from './billComparison.js'

const names={
  previous:'Faturas anteriores em aberto',
  current:'Fatura selecionada',
  afterClose:'Compras após o fechamento',
  future:'Parcelas futuras em aberto',
  other:'Outras cobranças de faturas seguintes'
}
function Group({label,lines,field='amount'}){
  return <details className="audit-group">
    <summary><span>{label} ({lines.length})</span><b>{money(sum(lines,field))}</b></summary>
    {lines.length?lines.map((x,i)=><div className="audit-row" key={x.key||i}>
      <span>{x.name}{x.total>1?' · '+x.part+'/'+x.total:''}
        <small>{monthLabel(x.month||x.ref)}{x.date?' · '+x.date.split('-').reverse().join('/'):''}
          {x.label?' · '+x.label:''}{x.origin?' · '+x.origin:''}</small>
      </span><b>{money(x[field])}</b>
    </div>):<small>Sem registros.</small>}
  </details>
}

function Compare({label,calculated,scheduled,rows,allowNegative=false}){
  const [input,setInput]=useState('')
  const actual=input.trim()?parseMoneyInput(input,allowNegative):null
  const diff=actual===null?null:actual-calculated
  const projectedDiff=actual!==null&&scheduled!==undefined?actual-scheduled:null
  const matches=rows.filter(x=>x.amount&&[Math.abs(diff),Math.abs(projectedDiff)].includes(Math.abs(x.amount)))
  return <div>
    <label className="field">{label}
      <input type="text" inputMode="decimal" placeholder="R$ 0,00" value={input} onChange={e=>setInput(e.target.value)}/>
    </label>
    <small>Calculado · {money(calculated)}</small>
    <div role="status">{diff===null?(input.trim()?'Informe um valor em reais.':''):
      diff===0?'Valores iguais':money(Math.abs(diff))+(diff>0?' a mais no banco':' a menos no banco')}</div>
    {projectedDiff!==null&&scheduled!==calculated&&<small>Banco menos projeção · {money(projectedDiff)}</small>}
    {!!matches.length&&<details><summary>Mesmo valor da diferença ({matches.length})</summary>
      <small>Coincidência de valor não comprova erro.</small>
      {matches.map((x,i)=><p key={i}>{x.name} · {money(x.amount)}</p>)}
    </details>}
  </div>
}

function FileCheck({detail}){
  const [csv,setCsv]=useState('')
  async function read(event){
    const file=event.target.files[0]
    event.target.value=''
    if(!file)return
    try{setCsv(file.size>1024*1024?null:await file.text())}
    catch{setCsv(null)}
  }
  let report,error=csv===null?'Use um CSV legível de até 1 MB.':''
  try{if(csv)report=compareBill(csv,detail)}catch(e){error=e.message}
  return <details className="audit-group">
    <summary>Comparar CSV do Nubank</summary>
    <p>Use o arquivo do mês selecionado. Leitura local, sem importar. A comparação usa descrição, valor e parcela. Confira datas e nomes editados.</p>
    <input type="file" accept=".csv" aria-label="CSV da fatura" style={{maxWidth:'100%'}} onChange={read}/>
    {error&&<p role="alert">{error}</p>}
    {report&&<>
      <p>CSV sem pagamentos · {money(report.net)}<br/>CSV menos total líquido · {money(report.net-detail.final)}</p>
      {!!report.differences.length&&<details>
        <summary>Possíveis diferenças de valor ({report.differences.length})</summary>
        <small>Cadastro menos CSV para descrições e parcelas iguais. Confira antes de corrigir.</small>
        {report.differences.map((r,i)=><p key={i}>{r.name} · {money(r.amount)}</p>)}
      </details>}
      {[['Sem par no cadastro',report.fileOnly],['No CSV e ainda previsto',report.forecast],['Sem par no CSV',report.unmatched],['Pagamentos sem mês indicado no CSV',report.payments]].map(([label,rows])=>
        <details key={label}><summary>{label} ({rows.length})</summary>
          {rows.map((r,i)=><p key={i}>{r.title||r.name} · {money(r.amount)} · {r.ref?monthLabel(r.ref):r.date}</p>)}
        </details>)}
      <button className="btn" type="button" onClick={()=>setCsv('')}>Limpar comparação</button>
    </>}
  </details>
}

export function BillBreakdown({detail:d,month}){
  const {groups,reductions,ledger}=d
  const schedules=d.rows.map(x=>({...x,total:x.parts,date:x.chargeDate||'',month:x.ref}))
  const predicted=new Set(d.forecasts.map(x=>x.id))
  const actual=schedules.filter(x=>!predicted.has(x.id))
  return <div className="bill-audit">
    <h3>Conferir com o banco</h3>
    <p className="footnote">Informe os valores de hoje. A comparação é temporária e não altera o histórico.</p>
    <div className="formgrid">
      <Compare label={'Total líquido · '+monthLabel(month)} calculated={d.final} scheduled={d.scheduled} rows={schedules}/>
      <Compare label="Limite disponível no banco" calculated={ledger.available} rows={ledger.items} allowNegative/>
    </div>
    <FileCheck detail={d}/>
    <h3>Composição da fatura</h3>
    <Group label="Compras e encargos identificados" lines={actual.filter(x=>x.amount>0)}/>
    <Group label="Estornos e descontos lançados" lines={actual.filter(x=>x.amount<0)}/>
    <Group label="Previsões fora da fatura" lines={schedules.filter(x=>predicted.has(x.id))}/>
    <div className="audit-row"><span>Projeção dos lançamentos</span><b>{money(d.scheduled)}</b></div>
    {d.scheduled!==d.remaining&&<div className="audit-row"><span>Projeção menos saldo em aberto</span><b>{money(d.scheduled-d.remaining)}</b></div>}
    {d.covered&&<p className="footnote">Uma fatura oficial posterior já inclui este período. Confira o documento antes de inferir quitação.</p>}
    {d.base>0&&<p className="footnote">Saldo consolidado de {money(d.base)} substitui os registros já abrangidos pelo documento ou referência adotada.</p>}
    {[
      ['Base bruta da fatura',d.charges],['Créditos aplicados',-d.credits],['Quitação conferida sem movimento',-d.settled],
      ['Total líquido',d.final],['Pagamentos aplicados',-d.paid],['Saldo em aberto',d.remaining]
    ].map(([name,amount])=><div className="audit-row" key={name}><span>{name}</span><b>{money(amount)}</b></div>)}
    {d.recorded!==d.paid&&<p className="footnote">Pagamentos registrados no mês de referência · {money(d.recorded)}. Confira antecipações e vínculos no detalhamento.</p>}
    <h3>Composição do limite</h3>
    {Object.entries(groups).map(([key,lines])=><Group key={key} label={names[key]} lines={lines} field="remaining"/>)}
    <div className="audit-row"><span>Utilizado</span><b>{money(ledger.used)}</b></div>
    <div className="audit-row"><span>Disponível</span><b>{money(ledger.available)}</b></div>
    <p className="footnote">Cada saldo entra uma vez. A próxima fatura é uma previsão. Os abatimentos abaixo já foram descontados.</p>
    <Group label="Créditos aplicados" lines={reductions.filter(x=>x.kind==='credit')}/>
    <Group label="Antecipações aplicadas" lines={reductions.filter(x=>x.kind==='advance')}/>
    <Group label="Demais pagamentos aplicados" lines={reductions.filter(x=>x.kind==='payment')}/>
    <Group label="Quitações conferidas" lines={reductions.filter(x=>x.kind==='settled')}/>
  </div>
}
