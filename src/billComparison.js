import {normalize,parseNubank} from './nubank.js'

// Match one occurrence at a time. A payment has no target bill in this CSV.
export function compareBill(text,detail){
  const pending=new Set(detail.forecasts)
  const unmatched=[...detail.rows].sort((a,b)=>Number(pending.has(a))-Number(pending.has(b)))
  const fileOnly=[],forecast=[],payments=[]
  let net=0
  for(const row of parseNubank(text)){
    if(row.invalid)throw Error('Há linhas inválidas no arquivo. Confira o CSV antes de comparar.')
    if(row.kind==='payment'){payments.push(row);continue}
    const amount=row.kind==='expense'?row.amount:-row.amount
    net+=amount
    const index=unmatched.findIndex(x=>x.amount===amount&&normalize(x.name)===normalize(row.name)
      &&Number(x.part||1)===row.part&&Number(x.parts||1)===row.totalParts)
    if(index<0)fileOnly.push({...row,amount})
    else if(pending.has(unmatched.splice(index,1)[0]))forecast.push(row)
  }
  const differences=[]
  for(const row of fileOnly){
    const same=x=>normalize(x.name)===normalize(row.name)&&Number(x.part||1)===row.part&&Number(x.parts||x.totalParts||1)===row.totalParts
    const possible=unmatched.filter(same)
    if(possible.length===1&&fileOnly.filter(same).length===1){
      differences.push({name:row.title,amount:possible[0].amount-row.amount})
    }
  }
  return {net,fileOnly,forecast,payments,unmatched,differences}
}
