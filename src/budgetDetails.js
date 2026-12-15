export function budgetCategories(categories,shared,budgets){
 return categories.map(name=>{
  const items=shared.filter(x=>x.category===name);
  return {name,items,amount:items.reduce((n,x)=>n+Number(x.amount||0),0),budget:budgets?.[name]||0};
 });
}
export function expenseType(row){
 if(row.card&&Number(row.originalParts||row.parts||1)>1)return 'Parcelada';
 if(row.generated||row.recurringKind==='expense')return 'Fixa';
 return 'Variável';
}
export function expenseStatus(row,asOf,invoice){
 if(row.card){
  if(invoice&&invoice.charges>0&&invoice.paid>=invoice.charges)return 'Paga';
  // A partial card payment cannot identify which individual purchase was paid.
  if(invoice&&invoice.paid>0)return 'Pendente';
 }else if(row.status==='paid'&&row.date<=asOf)return 'Paga';
 return row.date>asOf?'Prevista':'Pendente';
}
