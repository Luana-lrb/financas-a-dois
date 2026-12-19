import {fixedOccurrence,uniqueCardEntries,installmentCents} from './cardSchedule.js';
import {auditCredit,invoiceStatus} from './creditAudit.js';
import {incomeRows,confirmedIncomeRows,incomeLink,incomePendingMatch,incomeExcluded,incomeRecurring,incomeReviewRows} from './incomeSources.js';
export const today = () => new Date().toLocaleDateString('sv-SE');
export const currentMonth = () => today().slice(0, 7);
export const money = n =>
  ((n || 0) / 100).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
export const cents = n => Math.round(Number(n || 0) * 100);
export const real = n => (n || 0) / 100;
export const id = () => crypto.randomUUID();
export const shift = (m, n) => {
  const d = new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1 + n, 1);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
};
export const monthLabel = m =>
  new Date(m + '-15T12:00:00').toLocaleDateString('pt-BR', {
    month: 'long',
    year: 'numeric',
  });
export const monthDiff = (a, b) =>
  (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 +
  Number(b.slice(5, 7)) -
  Number(a.slice(5, 7));
export const day = (m, d) =>
  m +
  '-' +
  String(
    Math.min(
      Number(d || 1),
      new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0).getDate()
    )
  ).padStart(2, '0');
export const sum = (rows, field = 'amount') =>
  rows.reduce((n, x) => n + Number(x[field] || 0), 0);
export const cfg = (s, m) => s.monthConfig[m] || s.config;
export const invoicePayments=(s,cardId,month)=>s.entries.filter(x=>x.type==='payment'&&x.card===cardId&&(x.billMonth||x.date.slice(0,7))===month);
export function cardCredit(s,cardId,asOf=today()){
  return auditCredit(s,cardId,asOf,{shift,monthDiff,day,fixedOccurrence});
}
export function cardBinding(s, id) {
  const card = s.cards.find(c => c.id === id)
  const account = card?.account && s.accounts.find(a => a.id === card.account)
  const error = !card ? 'Selecione um cartão cadastrado.' : !account
    ? 'Em Cartões de crédito, edite o cartão e vincule uma conta bancária.' : ''
  return {card, account, error}
}
export function statusLabel(row) {
  if (row.card && row.cardMode==='recurring' && row.posted===false) return 'Previsto'
  if (row.type === 'expense' && row.card) return row.status === 'paid' ? 'Pago' : 'Em aberto'
  if (row.status !== 'paid') return 'Pendente'
  if (row.type === 'income') return 'Recebido'
  return ['expense','payment'].includes(row.type) ? 'Pago' : 'Realizado'
}
export function reviewCardRows(s,rows) {
  const entries = new Map(s.entries.map(x=>[x.id,x]))
  const findings = []
  for (const row of rows) {
    if (row.type !== 'expense' && row.type !== 'payment') continue
    if (!row.card && row.method !== 'Cartão de crédito' && row.type !== 'payment') continue
    const {card,account} = cardBinding(s,row.card)
    const saved = row.generated ? s.fixed.find(x=>x.id===row.source) : entries.get(row.id)
    const issues = []
    if (!card) issues.push('cartão ausente ou não cadastrado')
    else if (!account) issues.push('cartão sem conta válida')
    else if (saved?.account && saved.account !== account.id) issues.push('conta registrada diferente da conta atual do cartão')
    if (row.type==='payment' && !s.accounts.some(a=>a.id===row.account)) issues.push('pagamento sem conta válida')
    if (row.type==='expense' && saved?.status==='paid' && row.cardMode!=='recurring' && row.status!=='paid')
      issues.push('marcação antiga de pago sem quitação comprovada nesta fatura')
    if (issues.length) findings.push({id:row.id,name:row.name,issues})
  }
  return findings
}
export function monthRows(s, m, credits = new Map()) {
  const rows = scheduledRows(s,m)
  for (const row of rows) {
    if (row.type !== 'expense' || !row.card) continue
    if (!credits.has(row.card)) credits.set(row.card,cardCredit(s,row.card))
    const {account} = cardBinding(s,row.card)
    if (row.cardMode === 'recurring') row.posted = credits.get(row.card).items.some(i=>i.month===m&&i.id===row.id)
    row.status = invoiceStatus(credits.get(row.card),row)
    if (account) row.account = account.id
  }
  return rows.filter(row=>row.type!=='expense'||!row.card||!credits.get(row.card).duplicates.has(row.id+'|'+m))
}
// Projeções de valores e extratos não precisam executar a auditoria para cada mês.
export function scheduledRows(s, m) {
  const rows = [];
  const entries=uniqueCardEntries(s.entries);
  const occurrences=new Set(entries.map(x=>x.recurringOccurrenceId).filter(Boolean));
  for (const x of entries) {
    if(x.type==='income'&&(incomeExcluded(x)||incomeLink(s,x)||incomePendingMatch(s,x)))continue;
    if (x.type === 'expense' && x.card) {
      const p = monthDiff(x.first || x.date.slice(0, 7), m),
        count = Math.max(1,Number(x.parts)||1);
      if (p >= 0 && p < count && !x.excludedBillMonths?.includes(m)) {
        rows.push({
          ...x,
          ...x.installmentEdits?.[m],
          source: x.id,
          amount: installmentCents(x,m,p,count),
          part: p + 1 + Number(x.paidBefore || 0),
          parts: x.originalParts || count,
          ref: m,
          date: day(m, x.firstBillDay || s.cards.find(c => c.id === x.card)?.due || 10),
        });
      }
    } else if ((x.type==='income'&&x.editedPlan&&x.plannedDate||x.date).slice(0, 7) === m)
      rows.push({ ...x, source: x.id, ref: m });
  }
  rows.push(...incomeRows(s,m));
  for(const x of s.fixed){
    for(let offset=0;offset<=2;offset++){
      const occurrence=fixedOccurrence(s,x,shift(m,-offset),{shift,monthDiff,day});
      if(occurrence&&occurrence.ref===m&&!occurrences.has(occurrence.id))rows.push(occurrence);
    }
  }
  return rows.filter(x => !x.hidden);
}
export function investmentValue(s, i, m) {
  if (m < i.start)
    return { value: 0, earn: 0, contrib: 0, withdraw: 0, totalEarn: 0 };
  let value = i.initial,
    earn = 0,
    contrib = 0,
    withdraw = 0,
    totalEarn = 0;
  const end = Math.min(240, monthDiff(i.start, m));
  for (let k = 0; k <= end; k++) {
    const mon = shift(i.start, k),
      manual = s.entries.filter(
        x =>
          x.type === 'yield' &&
          x.investment === i.id &&
          x.date.slice(0, 7) === mon &&
          x.status === 'paid'
      );
    earn = manual.length
      ? sum(manual)
      : i.baseline && k===0 ? 0 : Math.round((value * Number(i.rate || 0)) / 100);
    const incoming = s.entries.filter(
      x =>
        x.investment === i.id &&
        x.date.slice(0, 7) === mon &&
        x.status === 'paid'
    );
    const a = sum(incoming.filter(x => x.type === 'invest')),
      w = sum(incoming.filter(x => x.type === 'withdraw'));
    value += earn + a - w;
    contrib += a;
    withdraw += w;
    totalEarn += earn;
  }
  return { value, earn, contrib, withdraw, totalEarn };
}
export function classifyExpenses(expenses){
 const owner=x=>x.person===0||x.person==='0'?0:x.person===1||x.person==='1'?1:-1;
 const shared=expenses.filter(x=>owner(x)===-1);
 const individual=[0,1].map(i=>expenses.filter(x=>owner(x)===i).reduce((n,x)=>n+Number(x.amount||0),0));
 const sharedTotal=shared.reduce((n,x)=>n+Number(x.amount||0),0);
 return {shared,individual,individualTotal:individual[0]+individual[1],sharedTotal,expenseTotal:sharedTotal+individual[0]+individual[1]};
}
export function metrics(s, m, credits) {
  const rows = monthRows(s, m, credits),
    c = cfg(s, m);
  const income = rows.filter(x => x.type === 'income');
  const expenses = rows.filter(x => x.type === 'expense');
  const {shared,individual,individualTotal,sharedTotal,expenseTotal}=classifyExpenses(expenses);
  const receivedRows=confirmedIncomeRows(s,m,today());
  const received = sum(receivedRows),
    expected = income.reduce((n,x)=>n+Number(x.forecastAmount??x.amount??0),0);
  const recurring=incomeRecurring(s,m),extraIncome=income.filter(x=>!x.incomeSource).reduce((n,x)=>n+(x.forecastAmount??x.amount),0),reviewIncome=incomeReviewRows(s,m);
  const invest = sum(rows.filter(x => x.type === 'invest')),
    withdraw = sum(rows.filter(x => x.type === 'withdraw'));
  const paidShared = sum(
    shared.filter(x => (x.card ? false : x.status === 'paid'))
  );
  const free=received-expenseTotal-invest+withdraw;
  const projectedFree=expected-expenseTotal-invest+withdraw;
  const portfolio = s.investments.map(i => investmentValue(s, i, m));
  return {
    rows,
    income,
    expenses,
    shared,
    received,
    receivedRows,
    expected,
    recurring,
    extraIncome,
    reviewIncome,
    individual,
    individualTotal,
    sharedTotal,
    expenseTotal,
    sharedFixed:sum(shared.filter(x=>x.generated||x.recurringKind==='expense')),
    invest,
    withdraw,
    free,
    projectedFree,
    paidShared,
    portfolio,
    assets: sum(portfolio, 'value'),
    earn: sum(portfolio, 'earn'),
    fixed: sum(expenses.filter(x => x.generated || x.recurringKind==='expense')),
    cards: sum(expenses.filter(x => x.card)),
    
  };
}
export function balance(s,m,credits=new Map()){
  let accumulated=s.config.initial||0;
  const start=s.config.start;
  for(let k=0;k<Math.min(240,Math.max(0,monthDiff(start,m)));k++)accumulated+=metrics(s,shift(start,k),credits).projectedFree;
  return {accumulated};
}
export const kind = {
  income: 'Receita',
  expense: 'Despesa',
  invest: 'Aporte',
  withdraw: 'Resgate',
  yield: 'Rendimento real',
  payment: 'Pagamento de fatura',
  transfer: 'Transferência',
};
export const exportCSV = rows => {
  const cell = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const csv =
    '\uFEFF' +
    [
      ['Data', 'Descrição', 'Tipo', 'Categoria', 'Valor (R$)', 'Situação'],
      ...rows.map(x => [
        x.date,
        x.name,
        kind[x.type],
        x.category,
        real(x.amount).toFixed(2).replace('.', ','),
        statusLabel(x),
      ]),
    ]
      .map(r => r.map(cell).join(';'))
      .join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(
    new Blob([csv], { type: 'text/csv;charset=utf-8' })
  );
  a.download = 'financas-a-dois.csv';
  a.click();
  URL.revokeObjectURL(a.href);
};
