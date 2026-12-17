
export function billMonths(x,shift){
  return Array.from({length:Math.max(1,Math.min(120,Number(x.parts)||1))},(_,i)=>shift(x.first||x.date.slice(0,7),i));
}
export function omitBills(x,months){
  return {...x,excludedBillMonths:[...new Set([...(x.excludedBillMonths||[]),...months])].sort()};
}
export function installmentValue(x,m,shift){
  const months=billMonths(x,shift),i=months.indexOf(m),base=Math.floor(x.amount/months.length);
  if(i<0)return 0;
  return x.installmentEdits?.[m]?.amount??x.installmentActuals?.[m]??(i===months.length-1?x.amount-base*(months.length-1):base);
}
export function replacementFields(row,old,cut){
  // New entry must not inherit import identities or initial-balance flags.
  const fields={};
  for(const k of ['name','amount','date','category','person','status','posted','method','card','account','notes','first','firstBillDay','cardMode','recurrenceFrequency','recurrenceEnd'])if(row[k]!==undefined)fields[k]=row[k];
  return {...fields,type:'expense',parts:1,originalParts:1,paidBefore:0,convertedFrom:old.id,convertedFromMonth:cut,creditForecast:row.cardMode==='recurring'&&!row.posted};
}
