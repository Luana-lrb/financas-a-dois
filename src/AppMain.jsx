import {RecordFilters,EntrySummary} from './RecordFilters.jsx'
import {filterDefaults,entryPeriod,filterEntries} from './cardPurchases.js'
import React, { useEffect, useState } from 'react';
import { api, auth, afterReset } from './supabaseClient.js';
import { AccountSecurity, LoginForm } from './AuthForms.jsx';
import { expired, familyError } from './authFlow.js';
import {
  Wallet,
  LayoutDashboard,
  List,
  CalendarDays,
  CreditCard,
  Repeat,
  Users,
  TrendingUp,
  Target,
  ChartNoAxesCombined,
  Settings,
  Plus,
  ChevronLeft,
  ChevronRight,
  Menu,
  Sun,
  Moon,
  RefreshCw,
  LogOut,
  Pencil,
  Trash2,
  Copy,
  Check,
  X,
  Download,
} from 'lucide-react';
import {
  today,
  currentMonth,
  money,
  cents,
  real,
  id,
  shift,
  monthLabel,
  monthDiff,
  day,
  sum,
  cfg,
  monthRows,
  investmentValue,
  metrics,
  balance,
  kind,
  exportCSV,
  invoicePayments,
  cardCredit,
  cardBinding,
  statusLabel,
  reviewCardRows,
} from './finance';
import './ui.css';
import { Dashboard } from './Dashboard';
import { BankBalances } from './BankBalances';
import { CardsPage } from './CardsPage';
import {ScopeDialog} from './ScopeDialog';
import {IncomeSettings,IncomeReceipt,IncomeReview} from './IncomeSettings';
import { billForDate,reviseFixed,changeDirectSeries } from './cardSchedule.js';
import { billMonths,omitBills,installmentValue,replacementFields } from './purchaseCorrection';
import { MoneyInput, NumberInput } from './MoneyInput';
import { InvoiceEditor } from './InvoiceEditor';
import { BudgetTable } from './BudgetTable';
import { budgetCategories } from './budgetDetails';
import { BankImport } from './BankImport.jsx';
import { invoiceSummary,accountBalance,accountPosition } from './cardLedger';
import { Reconcile } from './Reconcile';
import { CreditAudit } from './CreditAudit.jsx';
import {Colors,Category,ColorPicker,Mark,MonthPicker,FutureCalendar,InstallmentPreview,SetupWizard} from './improvements';
import {categoryColor,purchasePreview,recurringIncome,limitInfo,displayCardColor,brandColors} from './limits';
const pages = [
  ['Visão geral', LayoutDashboard],
  ['Lançamentos', List],
  ['Planejamento mensal', CalendarDays],
  ['Cartões de crédito', CreditCard],
  ['Gastos fixos', Repeat],
  ['Gastos individuais', Users],
  ['Investimentos', TrendingUp],
  ['Metas financeiras', Target],
  ['Relatórios', ChartNoAxesCombined],
  ['Configurações', Settings],
];
const payMethods = [
  'PIX',
  'Dinheiro',
  'Cartão de débito',
  'NuPay',
  'Cartão de crédito',
  'Boleto',
  'Transferência bancária',
];
const incomeCats = [
  'Salário',
  'Bolsa acadêmica',
  'Estágio',
  'Décimo terceiro',
  'Férias',
  'Bonificação',
  'Trabalho extra',
  'Freelance',
  'Reembolso',
  'Presentes recebidos',
  'Outras receitas',
];
function Btn({
  children,
  onClick,
  primary = false,
  danger = false,
  disabled = false,
  type = 'button',
  className = '',
}) {
  return (
    <button
      type={type}
      disabled={disabled}
      className={
        'btn ' +
        (primary ? 'primary ' : '') +
        (danger ? 'danger ' : '') +
        className
      }
      onClick={onClick}
    >
      {children}
    </button>
  );
}
function Field({ label, children }) {
  return (
    <label className="field">
      {label}
      {children}
    </label>
  );
}
function Input({
  label,
  value,
  onChange,
  type = 'text',
  required = false,
  ...props
}) {
  return (
    <Field label={label}>
      {type==='number'?<NumberInput {...props} value={value} required={required} onChange={onChange}/>:<input
        {...props}
        type={type}
        value={value ?? ''}
        required={required}
        onChange={e => onChange(e.target.value)}
      />}
    </Field>
  );
}
function Select({ label, value, onChange, options, required = false }) {
  const category=label==='Categoria';
  const s=React.useContext(Colors);
  return (
    <Field label={label}>
      <div className={category?"category-select":""}>{category&&<i style={{background:categoryColor(s,value)}}/>}<select
        value={value ?? ''}
        required={required}
        onChange={e => onChange(e.target.value)}
      >
        {options.map(o =>
          typeof o === 'string' ? (
            <option key={o}>{o}</option>
          ) : (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          )
        )}
      </select></div>
    </Field>
  );
}
const opt = (value, label) => ({ value, label });
function Metric({ label, value, small, negative = false }) {
  return (
    <div className="metric" data-tone={/invest|aportes|patrimônio|rendimento/i.test(label)?"blue":/meta/i.test(label)?"gold":/despesa|fatura|compromisso|gastos|obrigações/i.test(label)?"clay":/renda|receita/i.test(label)?"income":"green"}>
      <span className="label">{label}</span>
      <strong className={negative ? 'red' : ''}>{value}</strong>
      {small && <small>{small}</small>}
    </div>
  );
}
function Progress({ value, color }) {
  return (
    <div className="bar">
      <span
        style={{
          width: Math.min(100, Math.max(0, value)) + '%',
          background: color || (value > 100 ? 'var(--red)' : value > 75 ? 'var(--gold)' : 'var(--accent)'),
        }}
      />
    </div>
  );
}
function Empty({
  children = 'Nenhum registro ainda. Comece cadastrando um novo item.',
}) {
  return <div className="empty">{children}</div>;
}
function Table({ heads, rows }) {
  return rows.length ? (
    <div className="tablewrap responsive-table">
      <table>
        <thead>
          <tr>
            {heads.map((h, i) => (
              <th key={i}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((v, j) => (
                <td key={j} data-label={heads[j]||'Ações'} className={j===0?'mobile-main':/^(Valor|Valor previsto|Saldo atual estimado|Total|Despesas totais)$/i.test(heads[j])?'mobile-value':!heads[j]?'mobile-actions':''}>{v}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <Empty />
  );
}
function Actions({ edit, remove, duplicate }) {
  return (
    <div className="actions">
      {edit && (
        <button
          className="smallbtn"
          title="Editar"
          aria-label="Editar"
          onClick={edit}
        >
          <Pencil size={15} />
        </button>
      )}
      {duplicate && (
        <button
          className="smallbtn"
          title="Duplicar"
          aria-label="Duplicar"
          onClick={duplicate}
        >
          <Copy size={15} />
        </button>
      )}
      {remove && (
        <button
          className="smallbtn"
          title="Excluir"
          aria-label="Excluir"
          onClick={remove}
        >
          <Trash2 size={15} />
        </button>
      )}
    </div>
  );
}
function Chart({ data }) {
  const max = Math.max(1, ...data.flatMap(x => [x.a, x.b]));
  return (
    <div className="chart">
      {data.map((x, i) => (
        <div className="group" key={i}>
          <div className="columns">
            <span
              title={money(x.a)}
              style={{
                height: Math.max(0, (x.a / max) * 100) + '%',
                background: 'var(--income-chart)',
              }}
            />
            <span
              title={money(x.b)}
              style={{
                height: Math.max(0, (x.b / max) * 100) + '%',
                background: 'var(--expense-chart)',
              }}
            />
          </div>
          <small>{x.label}</small>
        </div>
      ))}
    </div>
  );
}
function AppMain() {
  const [user, setUser] = useState(undefined),
    [data, setData] = useState(undefined),
    [err, setErr] = useState(''),
    [busy, setBusy] = useState(false),
    [page, setPage] = useState(0),
    [month, setMonth] = useState(currentMonth),
    [modal, setModal] = useState(null),
    [invoice,setInvoice]=useState(null),
    [scopeRequest,setScopeRequest]=useState(null),
    [incomeReceipt,setIncomeReceipt]=useState(null),
    [incomeReview,setIncomeReview]=useState(false),
    [nubank,setNubank]=useState(null),
    [reconcile,setReconcile]=useState(false),
    [bankBalances,setBankBalances]=useState(false),
    [cardFilter,setCardFilter]=useState('all'),
    [toast, setToast] = useState(''),
    [entryFilters,setEntryFilters]=useState(filterDefaults),
    [mobile, setMobile] = useState(false),
    [collapsed,setCollapsed]=useState(false),
    [setup,setSetup]=useState(false),
    [dark, setDark] = useState(localStorage.getItem('f2-dark') === '1'),
    [partner, setPartner] = useState(''),
    [backupFile,setBackupFile]=useState(null),
    [sim, setSim] = useState({ initial: 10000, aporte: 1000, rate: 1, n: 12 });
  const load = async () => {
    let authenticated = false;
    try {
      setErr('');
      const u = await auth.getUser();
      if (u) {
        authenticated = true;
        const r = await api.get('/api/family');
        setData(r.data);
      }
      setUser(u);
    } catch (e) {
      setErr(authenticated && e.message !== expired ? familyError(e.response?.status) : e.message);
      setUser(null);
    }
  };
  useEffect(() => {
    if (afterReset) {
      history.replaceState(null, '', '/');
      setUser(null);
    } else load();
  }, []);
  const notify = x => {
    setToast(x);
    setTimeout(() => setToast(''), 3000);
  };
  const request = async fn => {
    setBusy(true);
    setErr('');
    try {
      const r = await fn();
      setData(r.data);
      return true;
    } catch (e) {
      setErr(
        e?.response?.data?.error || e.message || 'Não foi possível salvar.'
      );
      return false;
    } finally {
      setBusy(false);
    }
  };
  const s = data?.state;
  const showSetup=setup;
  const save = async (next, close = true) => {
    if (!data || busy) return false;
    const ok = await request(() =>
      api.put('/api/family', { state: next, revision: data.revision })
    );
    if (ok) {
      if (close) setModal(null);
      notify('Alterações salvas');
    }
    return ok;
  };
  const mutate = (fn, close = true) => {
    const next = JSON.parse(JSON.stringify(s));
    fn(next);
    return save(next, close);
  };
  const remove = (collection, row) => {
    if (
      !confirm(
        'Excluir ' + row.name + '? Esta ação altera os cálculos relacionados.'
      )
    )
      return;
    mutate(n => {
      n[collection] = n[collection].filter(x => x.id !== row.id);
    });
  };
  const open = (collection, row = {}) => setModal({ collection, row });
  if (user === undefined || (user && data === undefined))
    return (
      <div className="login">
        <div className="loginCard">
          <Mark size={64} className="loading-mark"/><h1>Finanças a Dois</h1>
          <p>Carregando seu ambiente seguro…</p>
          {err && <p>{err}</p>}
        </div>
      </div>
    );
  if (!user || !data)
    return (
      <div className="login">
        <div className="loginCard">
          <span
            style={{
              color: 'var(--terracotta)',
              fontSize: 13,
              fontWeight: 700,
              letterSpacing: 2,
            }}
          >
            UM FUTURO, DUAS PESSOAS
          </span>
          <Mark size={64}/><h1>Finanças a Dois</h1>
          <p>
            Planejem juntos, acompanhem as despesas e construam seus objetivos
            com tranquilidade.
          </p>
          {err && <div className="alert">{err}</div>}
          {!user ? (
            <LoginForm load={load} clear={()=>setErr('')}/>
          ) : (
            <>
              <p>
                Login confirmado para {user.email}. Nenhuma família vinculada.
                Se recebeu um convite, confira o endereço autorizado com o titular
                e verifique o convite novamente antes de criar uma família.
              </p>
              <Btn
                primary
                disabled={busy}
                onClick={() => request(() => api.post('/api/family', {}))}
              >
                Criar minha família
              </Btn>
              <Btn onClick={load}>Verificar convite novamente</Btn>
              <Btn
                onClick={async () => {
                  await auth.signOut();
                  location.reload();
                }}
              >
                Sair
              </Btn>
            </>
          )}
        </div>
      </div>
    );
  const audits = new Map();
  const v = metrics(s, month, audits),
    b = balance(s, month, audits),
    c = cfg(s, month),
    closed = s.closed.includes(month);
  const catRows = budgetCategories(s.categories,v.shared,s.budgets[month]);
  const cardBy = x => s.cards.find(i => i.id === x)?.name || '—';
  const person = x =>
    x === 'shared' || x === undefined ? 'Casal' : c.names[Number(x)] || 'Casal';
  const receiptsToCheck=page===1?v.income.filter(x=>x.status==='paid'&&(
    x.date>today()||!s.accounts.some(a=>a.id===x.account)||x.plannedDate&&x.date<x.plannedDate
  )):[];
  const findings = page===1 ? reviewCardRows(s,v.rows) : [];
  const visiblePeriod=page===1?entryPeriod(s,month,v.rows,entryFilters,audits):v.rows
  const entryRows=page===1?filterEntries(visiblePeriod,entryFilters):v.rows
  const openScope=(row,m,action,initialScope='single')=>{setErr('');setScopeRequest({row,month:m,action,initialScope,revision:data.revision});};
  const entryActions = x => s.closed.includes(x.ref||month) ? <span className="muted">Mês encerrado</span> : (
    <Actions
      edit={()=>x.type==='income'?setIncomeReceipt(x):x.type==='expense'&&x.card?openScope(x,x.ref||month,'edit'):open('entries',x.generated?x:s.entries.find(t=>t.id===x.source)||x)}
      duplicate={
        !x.generated
          ? () =>
              open('entries', {
                ...s.entries.find(t => t.id === x.source),
                recurringOccurrenceId: undefined,
                incomeDecision: undefined,
                incomeDuplicateOf: undefined,
                incomeOccurrence: undefined,
                incomeSource: undefined,
                previousReceipt: undefined,
                editedPlan: undefined,
                plannedDate: undefined,
                forecastAmount: undefined,
                plannedAmount: undefined,
                recurringKind: undefined,
                nubankImportKey: undefined,
                nubankInvoiceMonth: undefined,
                nubankImported: undefined,
                nubankInstallmentAmount: undefined,
                setupImported: undefined,
                excludedBillMonths: undefined,
                installmentEdits: undefined,
                convertedFrom: undefined,
                convertedFromMonth: undefined,
                id: undefined,
                name: x.name + ' (cópia)',
              })
          : undefined
      }
      remove={() =>
        x.type==='income'&&x.incomeSource?setIncomeReview(true):
        x.type==='expense'&&x.card?openScope(x,x.ref||month,'delete'):
        x.generated
          ? confirm('Remover somente esta ocorrência?') &&
            mutate(n => {
              n.overrides[x.id] = { ...n.overrides[x.id], hidden: true };
            })
          : remove('entries', s.entries.find(t => t.id === x.source) || x)
      }
    />
  );
  const txTable = rows => (
    <Table
      heads={[
        'Descrição',
        'Data',
        'Categoria',
        'Origem',
        'Valor',
        'Situação',
        '',
      ]}
      rows={rows.map(x => [
        <>
          <b>{x.name}</b>
          {x.incomeSource&&<div className="muted">Fonte de renda{x.autoIncomeLink?' · vínculo sugerido':''}</div>}
          {x.generated&&x.type!=='income'&&<div className="muted">Recorrente · {x.posted||x.status==='paid'?'ocorrência lançada':'ocorrência prevista'} {x.card&&<button type="button" className="smallbtn" title="Editar série recorrente" disabled={closed} onClick={()=>{const template=s.fixed.find(t=>t.id===x.source);if(template)open('fixed',template)}}><Pencil size={13}/> Série</button>}</div>}
          {x.recurringOccurrenceId&&<div className="muted">Recorrente · ocorrência ajustada {x.card&&s.fixed.some(t=>x.recurringOccurrenceId.startsWith(t.id+'-'))&&<button type="button" className="smallbtn" disabled={closed} onClick={()=>open('fixed',s.fixed.find(t=>x.recurringOccurrenceId.startsWith(t.id+'-')))}><Pencil size={13}/> Série</button>}</div>}
          {x.card&&x.type==='expense'&&<small className="credit-note">{x.cardMode==='recurring'?'Cobrança recorrente':Number(x.originalParts||x.parts||1)>1?'Compra parcelada':'Compra à vista'} · {cardBy(x.card)}{x.chargeDate?' · cobrança '+x.chargeDate.split('-').reverse().join('/'):''}</small>}
          {x.type==='expense'&&x.card&&<small className="muted">{cardBinding(s,x.card).account?.name||'Conta não vinculada'}</small>}
          {x.part && Number(x.parts)>1 && (
            <small className="muted">
              {' '}
              · {x.part}/{x.parts}
            </small>
          )}
        </>,
        <>{x.date.split('-').reverse().join('/')}{x.plannedDate&&x.plannedDate!==x.date&&<small style={{display:'block'}}>Prevista · {x.plannedDate.split('-').reverse().join('/')}</small>}{x.type==='payment'&&<div className="muted">Fatura: {monthLabel(x.billMonth||x.date.slice(0,7))}</div>}</>,
        <Category name={x.category || kind[x.type]}/>,
        person(x.person),
        <span className={'amount ' + (x.type === 'expense' ? 'red' : '')}>
          {money(x.amount)}{x.type==='income'&&x.forecastAmount!==undefined&&x.forecastAmount!==x.amount&&<small className="muted" style={{display:'block'}}>Previsto: {money(x.forecastAmount)}</small>}
        </span>,
        <span className={'pill ' + (x.status === 'paid' ? '' : 'pending')}>
          {statusLabel(x)}{x.type==='income'&&x.status!=='paid'&&x.date<today()?' · em atraso':''}
        </span>,
        <div className="actions">{x.type==='income'&&x.status!=='paid'&&!s.closed.includes(x.ref||month)&&<button className="btn income-confirm" onClick={()=>setIncomeReceipt({...x,confirmNow:true})}><Check size={14}/> Receber</button>}{entryActions(x)}</div>,
      ])}
    />
  );
  const dashboard = () => <Dashboard s={s} month={month} v={v} b={b} c={c} Chart={Chart} Progress={Progress} onIncomeReview={()=>setIncomeReview(true)} onReceive={row=>setIncomeReceipt({...row,confirmNow:true})} onBankBalances={()=>setBankBalances(true)} onNavigate={(p,m,card,type)=>{setEntryFilters({...filterDefaults,movement:type||'all'});if(m)setMonth(m);if(card)setCardFilter(card);else if(p===3)setCardFilter('all');setPage(p);}}/>;
  const planning = () => (
    <>
      <div className="grid">
        <Metric label="Renda total prevista" value={money(v.expected)} />
        <Metric
          label="Orçamento por categorias"
          value={money(sum(catRows, 'budget'))}
        />
        <Metric
          label="Compromissos compartilhados"
          value={money(sum(v.shared))}
        />
        <Metric label="Saldo previsto do mês" value={money(v.projectedFree)} small={"Com renda recebida: "+money(v.free)} />
      </div>
      <div className="panel">
        <div className="sectionhead">
          <h2>Orçamento de {monthLabel(month)}</h2>
          <Btn
            disabled={closed}
            onClick={() =>
              mutate(n => {
                n.budgets[month] = { ...(n.budgets[shift(month, -1)] || {}) };
              })
            }
          >
            Copiar mês anterior
          </Btn>
        </div>
        <BudgetTable key={month} categories={catRows} state={s} month={month} expenses={v.expenses} closed={closed} onEdit={x=>open('budget',{name:x.name,amount:x.budget})} Progress={Progress}/>
      </div>
    </>
  );
  const cards = () => <CardsPage s={s} month={month} filter={cardFilter} setFilter={setCardFilter} busy={busy} closed={closed} onAdd={()=>open('cards')} onReconcile={()=>setReconcile(true)} onEditCard={card=>open('cards',card)} onRemoveCard={card=>{if(s.entries.some(x=>x.card===card.id)||s.fixed.some(x=>x.card===card.id)){notify('Remova os vínculos antes de excluir.');return;}remove('cards',card);}} onInvoice={(cardId,m)=>setInvoice({cardId,month:m,revision:data.revision})} onPayment={(card,m,amount)=>open('entries',{type:'payment',card:card.id,account:cardBinding(s,card.id).account?.id||'',name:'Pagamento '+card.name,amount,date:today(),billMonth:m})} onEditPurchase={(row,m)=>openScope(row,m,'edit')} onScopeDelete={(row,m,initial)=>openScope(row,m,'delete',initial)} onEditSeries={row=>open('fixed',row)} onDeleteOccurrence={p=>mutate(n=>{if(p.row.generated)n.overrides[p.row.id]={...n.overrides[p.row.id],hidden:true};else n.entries=n.entries.map(x=>x.id===p.source.id?omitBills(x,[p.row.ref]):x);},false)} onCancelRecurring={(series,plan)=>mutate(n=>{n.fixed=n.fixed.map(x=>x.id===series.id?{...x,end:plan.month,endDate:plan.end}:x);},false)} onEditPayment={pid=>{const p=s.entries.find(x=>x.id===pid);if(p)open('entries',p);}} onSaveReview={(cardId,review)=>mutate(n=>{n.cards=n.cards.map(x=>x.id===cardId?{...x,creditReview:review}:x);},false)} onRemovePurchase={row=>mutate(n=>{n.entries=n.entries.filter(x=>x.id!==row.id);},false)} onCancelFuture={(row,months)=>mutate(n=>{n.entries=n.entries.map(x=>x.id===row.id?omitBills(x,months):x);},false)}/>;
  const fixedDue=v.expenses.filter(x=>x.generated||x.recurringKind==='expense');
  const fixedTotal=sum(fixedDue);
  const fixed = () => (
    <>
      <div className="sectionhead">
        <p className="sub">
          Ocorrências geradas automaticamente sem duplicação. Edite o valor real
          em Lançamentos.
        </p>
        <Btn primary onClick={() => open('fixed')}>
          <Plus size={15} /> Gasto fixo
        </Btn>
      </div>
      <div className="panel">
        <Table
          heads={[
            'Nome',
            'Categoria',
            'Valor previsto',
            'Dia',
            'Pagamento',
            'Frequência',
            'Início',
            '',
          ]}
          rows={s.fixed.map(x => [
            x.name,
            <Category name={x.category}/>,
            money(x.amount),
            x.due,
            x.card?'Cartão · '+cardBy(x.card):'Direto em conta',
            {
              1: 'Mensal',
              2: 'Bimestral',
              3: 'Trimestral',
              6: 'Semestral',
              12: 'Anual',
            }[x.frequency],
            x.start,
            <Actions
              edit={() => open('fixed', x)}
              remove={x.start>today().slice(0,7)&&!x.history?.length&&!Object.keys(s.overrides).some(k=>k.startsWith(x.id+'-'))&&!s.entries.some(e=>e.recurringOccurrenceId?.startsWith(x.id+'-'))?()=>remove('fixed',x):undefined}
            />,
          ])}
        />
        <div className="fixed-total"><div><b>Total de gastos fixos previstos</b><small>{fixedDue.length} compromisso(s) em {monthLabel(month)} · conforme a frequência cadastrada</small></div><strong>{money(fixedTotal)}</strong></div>
        {v.fixed!==fixedTotal&&<div className="fixed-adjusted"><span>Total com ajustes nos lançamentos do mês</span><b>{money(v.fixed)}</b></div>}
      </div>
    </>
  );
  const individualExpenses = () => (
    <>
      <div className="sectionhead"><div><h2>Gastos individuais · {monthLabel(month)}</h2><p className="footnote">Todos os gastos integram o orçamento conjunto. A identificação por integrante é apenas para acompanhamento, sem restrições pessoais.</p></div></div>
      <div className="grid">{c.names.map((name,i)=><Metric key={i} label={'Gastos de '+name} value={money(v.individual[i])}/>)}<Metric label="Total de gastos individuais" value={money(v.individualTotal)}/></div>
      <div className="two">
      {c.names.map((name,i)=>{
        const rows=v.expenses.filter(x=>String(x.person)===String(i));
        const categories=budgetCategories([...new Set(rows.map(x=>x.category||'Sem categoria'))],rows.map(x=>({...x,category:x.category||'Sem categoria'})),{}).filter(x=>x.amount!==0).sort((a,b)=>b.amount-a.amount);
        return <div className="panel individual-person" key={i}>
          <div className="sectionhead"><h2>{name}</h2><Btn disabled={closed} primary onClick={()=>open('entries',{type:'expense',person:String(i)})}>Novo gasto individual</Btn></div>
          <Metric label="Total no mês" value={money(v.individual[i])} small={rows.length+' lançamento(s), incluindo parcelas do mês'}/>
          <h3>Gastos por categoria</h3>
          {categories.length?categories.map(x=><div key={x.name}><div className="line"><Category name={x.name}/><b>{money(x.amount)}</b></div><Progress color={categoryColor(s,x.name)} value={Math.max(0,100*x.amount/Math.max(1,v.individual[i]))}/></div>):<p className="footnote">Nenhuma despesa individual neste mês.</p>}
          <h3>Histórico do mês</h3>
          {txTable([...rows].sort((a,b)=>b.date.localeCompare(a.date)))}
        </div>;
      })}
      </div>
    </>
  );
  const investments = () => {
    let final = Number(sim.initial) || 0;
    const n = Math.min(600, Math.max(0, Number(sim.n) || 0));
    for (let i = 0; i < n; i++)
      final =
        final * (1 + (Number(sim.rate) || 0) / 100) + (Number(sim.aporte) || 0);
    const capital = Number(sim.initial) + Number(sim.aporte) * n;
    return (
      <>
        <div className="grid">
          <Metric label="Patrimônio estimado" value={money(v.assets)} />
          <Metric
            label="Rendimento mensal (estimado ou registrado)"
            value={money(v.earn)}
          />
          <Metric
            label="Aportes planejados e realizados no mês"
            value={money(v.invest)}
          />
        </div>
        <div className="sectionhead">
          <h2>Carteira</h2>
          <Btn primary onClick={() => open('investments')}>
            <Plus size={15} /> Investimento
          </Btn>
        </div>
        <div className="grid">
          {s.investments.map(x => {
            const z = investmentValue(s, x, month);
            return (
              <div className="panel" key={x.id}>
                <div className="sectionhead">
                  <h2>{x.name}</h2>
                  <Actions
                    edit={() => open('investments', x)}
                    remove={() => {
                      if (
                        s.entries.some(t => t.investment === x.id) ||
                        s.goals.some(t => t.investment === x.id)
                      ) {
                        notify('Remova os vínculos antes de excluir.');
                        return;
                      }
                      remove('investments', x);
                    }}
                  />
                </div>
                <span className="muted">
                  {x.kind} · {x.bank}
                </span>
                <h2 style={{ fontSize: 26, marginTop: 12 }}>
                  {money(z.value)}
                </h2>
                <div className="line">
                  <span>Taxa estimada mensal</span>
                  <b>{x.rate}%</b>
                </div>
                <div className="line">
                  <span>Rendimentos acumulados</span>
                  <b>{money(z.totalEarn)}</b>
                </div>
                <div className="actions" style={{ marginTop: 15 }}>
                  <Btn
                    onClick={() =>
                      open('entries', { type: 'invest', investment: x.id })
                    }
                  >
                    Aporte
                  </Btn>
                  <Btn
                    onClick={() =>
                      open('entries', { type: 'withdraw', investment: x.id })
                    }
                  >
                    Resgate
                  </Btn>
                  <Btn
                    onClick={() =>
                      open('entries', { type: 'yield', investment: x.id })
                    }
                  >
                    Rendimento real
                  </Btn>
                </div>
              </div>
            );
          })}
        </div>
        <div className="panel">
          <h2>Simulador de juros compostos</h2>
          <div className="formgrid">
            {[
              ['initial', 'Valor inicial (R$)'],
              ['aporte', 'Aporte mensal (R$)'],
              ['rate', 'Taxa mensal (%)'],
              ['n', 'Prazo em meses'],
            ].map(([k, l]) => k==='initial'||k==='aporte'?(
              <Field key={k} label={l}>
                <MoneyInput label={l} value={cents(sim[k])} onChange={x=>setSim({...sim,[k]:x/100})}/>
              </Field>
            ):(
              <Input key={k} label={l} type="number" step="any" value={sim[k]} onChange={x=>setSim({...sim,[k]:x})}/>
            ))}
          </div>
          <div className="grid" style={{ marginTop: 20 }}>
            <Metric label="Patrimônio projetado" value={money(cents(final))} />
            <Metric label="Capital aportado" value={money(cents(capital))} />
            <Metric
              label="Rendimento estimado"
              value={money(cents(final - capital))}
            />
          </div>
          <p className="footnote">
            Saldo anterior × (1 + taxa mensal) + aportes − resgates. Aportes no
            fim do mês. Taxas estimadas não garantem retorno.
          </p>
        </div>
      </>
    );
  };
  const goals = () => (
    <>
      <div className="sectionhead">
        <p className="sub">Cada passo aproxima vocês de um objetivo.</p>
        <Btn primary onClick={() => open('goals')}>
          <Plus size={15} /> Meta
        </Btn>
      </div>
      <div className="grid">
        {s.goals.map(x => {
          const invest = s.investments.find(i => i.id === x.investment);
          const value = invest
            ? investmentValue(s, invest, month).value
            : x.value;
          const pct = x.target ? (value / x.target) * 100 : 0;
          const remaining = Math.max(0, x.target - value);
          return (
            <div className="panel goalcard" key={x.id}>
              <div className="sectionhead">
                <h2>{x.name}</h2>
                <Actions
                  edit={() => open('goals', x)}
                  remove={() => remove('goals', x)}
                />
              </div>
              <strong>
                {money(value)} / {money(x.target)}
              </strong>
              <Progress value={pct} />
              <div className="line">
                <span>{pct.toFixed(1)}% concluído</span>
                <span>{money(remaining)} restantes</span>
              </div>
              <p className="muted">
                Prazo: {x.deadline || 'não definido'} · Aporte necessário:{' '}
                {x.deadline
                  ? money(
                      Math.ceil(
                        remaining /
                          Math.max(1, monthDiff(month, x.deadline) + 1)
                      )
                    )
                  : '—'}
                /mês
              </p>
            </div>
          );
        })}
      </div>
      {!s.goals.length && (
        <div className="panel">
          <Empty>Cadastrem sua primeira meta financeira.</Empty>
        </div>
      )}
    </>
  );
  const reports = () => (
    <>
      <div className="actions" style={{ marginBottom: 15 }}>
        <Btn onClick={() => exportCSV(v.rows)}>
          <Download size={15} /> Exportar mês CSV
        </Btn>
        <Btn
          onClick={() =>
            exportCSV(
              Array.from({ length: 12 }, (_, i) =>
                monthRows(
                  s,
                  month.slice(0, 4) + '-' + String(i + 1).padStart(2, '0'), audits
                )
              ).flat()
            )
          }
        >
          Exportar ano CSV
        </Btn>
        <Btn onClick={() => window.print()}>Imprimir / PDF</Btn>
      </div>
      <div className="panel">
        <h2>Comparativo dos últimos 12 meses</h2>
        <Chart
          data={Array.from({ length: 12 }, (_, i) => {
            const m = shift(month, i - 11),
              z = metrics(s, m, audits);
            return { label: m.slice(5), a: z.expected, b: z.expenseTotal };
          })}
        />
        <Table
          heads={[
            'Mês',
            'Receita prevista',
            'Receita recebida',
            'Despesas compartilhadas',
            ...s.config.names.map(n=>'Gastos de '+n),
            'Despesas totais',
            'Aportes',
            'Resgates',
            'Saldo sobre renda recebida',
            'Saldo projetado',
            'Patrimônio estimado',
          ]}
          rows={Array.from({ length: 12 }, (_, i) => {
            const m = shift(month, i - 11),
              z = metrics(s, m, audits);
            return [
              monthLabel(m),
              money(z.expected),
              money(z.received),
              money(z.sharedTotal),
              money(z.individual[0]),
              money(z.individual[1]),
              money(z.expenseTotal),
              money(z.invest),
              money(z.withdraw),
              money(z.free),
              money(z.projectedFree),
              money(z.assets),
            ];
          })}
        />
      </div>
      <div className="panel" style={{ marginTop: 15 }}>
        <h2>Fechamento mensal</h2>
        <p className="footnote">
          O fechamento congela a configuração de renda do mês e protege
          os lançamentos mensais da edição direta. Saldo transportado não é nova
          receita.
        </p>
        <Btn
          disabled={busy}
          onClick={() => {
            if (confirm(closed ? 'Reabrir este mês?' : 'Encerrar este mês?'))
              mutate(n => {
                if (closed) n.closed = n.closed.filter(x => x !== month);
                else {
                  n.closed.push(month);
                  n.monthConfig[month] = cfg(n, month);
                }
              });
          }}
        >
          {closed ? 'Reabrir mês' : 'Fechar mês'}
        </Btn>
      </div>
    </>
  );
  const settings = () => (
    <>
      <AccountSecurity key={user.userId} user={user}/>
      <div className="panel setup-banner"><div><h2>Configuração financeira inicial</h2><p className="footnote">Comece de onde vocês estão, sem recadastrar o passado. {s.setupDone?'Configuração concluída; complemente somente os dados que faltam.':''}</p></div><Btn primary onClick={()=>setSetup(true)}>{s.setupDraft?'Continuar preenchimento':s.setupDone?'Complementar dados':'Iniciar configuração'}</Btn></div>
      <IncomeSettings s={s} month={month} onMonth={setMonth} busy={busy} onSave={next=>save(next,false)} onReview={()=>setIncomeReview(true)} onConfig={()=>open('config',s.config)}/>
      <div className="two">
        <div className="panel">
          <div className="sectionhead">
            <h2>Nosso casal</h2>
            <Btn onClick={() => open('config', s.config)}>
              Editar configuração
            </Btn>
          </div>
          <p>
            <b>{s.config.name}</b>
          </p>
          {s.config.names.map((n,i)=><div className="line" key={i}><span>Integrante {i+1}</span><b>{n}</b></div>)}
          <p className="muted">Gestão conjunta, com identificação informativa dos gastos individuais.</p>
          <p className="muted">Saldo inicial: {money(s.config.initial)}</p>
        </div>
        <div className="panel">
          <h2>Acesso compartilhado</h2>
          <p className="footnote">
            Sua conta: {user.email}. Apenas os e-mails autorizados têm acesso ao
            ambiente.
          </p>
          {data.partnerEmail ? (
            <div className="notice">
              Segundo integrante autorizado: {data.partnerEmail}. Envie a ele o
              endereço deste site e peça para entrar com esse e-mail.
            </div>
          ) : data.owner ? (
            <>
              <Input
                label="E-mail do segundo integrante"
                value={partner}
                onChange={setPartner}
                type="email"
              />
              <div className="actions" style={{ marginTop: 12 }}>
                <Btn
                  primary
                  disabled={busy || !partner}
                  onClick={async () => {
                    if (
                      await request(() =>
                        api.post('/api/partner', { email: partner })
                      )
                    )
                      notify('Parceiro autorizado');
                  }}
                >
                  Autorizar acesso
                </Btn>
              </div>
            </>
          ) : null}
        </div>
      </div>
      <div className="two">
        <div className="panel">
          <div className="sectionhead">
            <h2>Contas bancárias</h2>
            <div className="actions"><Btn onClick={()=>setReconcile(true)}>Conciliar</Btn><Btn primary onClick={()=>setBankBalances(true)}>Atualizar saldos</Btn></div>
          </div>
          <Table
            heads={['Conta', 'Saldo de referência', 'Saldo disponível hoje', '']}
            rows={s.accounts.map(x => [
              x.name,
              money(accountPosition(s,x).ref?.amount??x.initial),
              money(accountBalance(s,x)),
              <Actions
                edit={() => open('accounts', x)}
                remove={() => {
                  if (
                    s.cards.some(card=>card.account===x.id) || s.entries.some(
                      t => t.account === x.id || t.destination === x.id
                    )
                  ) {
                    notify('Remova os vínculos antes de excluir.');
                    return;
                  }
                  remove('accounts', x);
                }}
              />,
            ])}
          />
        </div>
        <div className="panel">
          <div className="sectionhead">
            <h2>Categorias</h2>
            <Btn onClick={() => open('category')}>Adicionar</Btn>
          </div>
          <Table
            heads={['Categoria', '']}
            rows={[...new Set([...s.categories,...incomeCats])].map(name => [
              <Category name={name}/>,
              <Actions
                edit={() => open('category', { name, old: name, color:categoryColor(s,name) })}
                remove={incomeCats.includes(name)?undefined:() => {
                  if (
                    s.entries.some(x => x.category === name) ||
                    s.fixed.some(x => x.category === name)
                  ) {
                    notify('Categoria em uso.');
                    return;
                  }
                  if (confirm('Excluir categoria?'))
                    mutate(n => {
                      n.categories = n.categories.filter(x => x !== name);
                    });
                }}
              />,
            ])}
          />
        </div>
      </div>
      <div className="panel">
        <h2>Preferências e backup</h2>
        <div className="actions">
          <Btn
            onClick={() => {
              setDark(!dark);
              localStorage.setItem('f2-dark', dark ? '0' : '1');
            }}
          >
            {dark ? 'Modo claro' : 'Modo escuro'}
          </Btn>
          <Btn
            onClick={() => {
              const a = document.createElement('a');
              a.href = URL.createObjectURL(
                new Blob([JSON.stringify(s, null, 2)], {
                  type: 'application/json',
                })
              );
              a.download = 'financas-backup.json';
              a.click();
              URL.revokeObjectURL(a.href);
            }}
          >
            Baixar backup JSON
          </Btn>
          {data.owner&&<label className="btn">Selecionar backup para restaurar<input type="file" accept=".json,application/json" style={{display:'none'}} onChange={async e=>{const file=e.target.files?.[0];e.target.value='';if(!file)return;try{if(file.size>1000000)throw Error('Backup acima de 1 MB.');const parsed=JSON.parse(await file.text());if(!parsed.config||!Array.isArray(parsed.entries))throw Error('Backup inválido.');setBackupFile({name:file.name,state:parsed});}catch(e){setErr(e.message);}}}/></label>}
          {backupFile&&<div className="overlay"><section className="dialog" role="dialog" aria-modal="true"><h2>Restaurar backup</h2><p>{backupFile.name}</p><p>{backupFile.state.entries.length} registros. A importação só é permitida em uma família nova, antes de autorizar o parceiro. Os dados financeiros serão enviados diretamente à sua conta Supabase.</p><div className="actions"><button className="btn" disabled={busy} onClick={()=>setBackupFile(null)}>Cancelar</button><button className="btn primary" disabled={busy} onClick={async()=>{if(await request(()=>api.post('/api/restore',{state:backupFile.state,revision:data.revision}))){setBackupFile(null);notify('Backup restaurado');}}}>Confirmar importação</button></div>{err&&<p className="alert">{err}</p>}</section></div>}

          <Btn
            danger
            onClick={async () => {
              await auth.signOut();
              location.reload();
            }}
          >
            <LogOut size={15} /> Sair
          </Btn>
        </div>
      </div>
    </>
  );
  return (
    <Colors.Provider value={s}><div className={'shell ' + (dark ? 'dark ' : '')+(collapsed?'collapsed':'')}>
      <aside className={mobile ? 'menuopen' : ''}>
        <div className="brand"><Mark size={44}/><div className="brand-text">Finanças a Dois<small>Um futuro juntos</small></div><button className="collapse-button" title={collapsed?'Expandir menu':'Recolher menu'} onClick={()=>{if(mobile)setMobile(false);else setCollapsed(!collapsed)}}>{collapsed?<ChevronRight size={18}/>:<ChevronLeft size={18}/>}</button></div>
        <nav>{pages.map(([name,Icon],i)=><React.Fragment key={name}>{({0:'Visão geral',1:'Gestão financeira',6:'Patrimônio',8:'Análises',9:'Preferências'})[i]&&<div className="nav-group">{({0:'Visão geral',1:'Gestão financeira',6:'Patrimônio',8:'Análises',9:'Preferências'})[i]}</div>}<button title={name} className={i===page?'active':''} onClick={()=>{setPage(i);setMobile(false);setEntryFilters(filterDefaults)}}><Icon size={18}/><span>{name}</span></button></React.Fragment>)}</nav>
        <footer><button className="profile-footer" title="Configurações" onClick={()=>{setPage(9);setMobile(false)}}>{user.picture?<img src={user.picture} alt="Perfil"/>:<span className="avatar">{(s.config.names[data.owner?0:1]||user.name||user.email).split(' ').map(x=>x[0]).slice(0,2).join('').toUpperCase()}</span>}<span className="profile-text"><b>{s.config.names[data.owner?0:1]}</b><small>Configurações</small></span><Settings size={16}/></button></footer>
      </aside>
      <main>
        <header className="app-header">
          <div className="header-title">
            <div className="header-brand">
              <button
                className="btn navtoggle"
                onClick={() => setMobile(!mobile)}
                aria-label="Abrir menu"
              >
                <Menu size={18} />
              </button>
              <Mark size={46} className="header-mark"/><span className="crumb">Finanças a Dois</span>
            </div>
            <h1 className="heading">{pages[page][0]}</h1>
          </div>
          <div className="tools">
            <MonthPicker month={month} onChange={setMonth}/>
            <Btn onClick={load} disabled={busy}>
              <RefreshCw size={16} aria-label="Atualizar" />
            </Btn>
            <Btn
              onClick={() => {
                setDark(!dark);
                localStorage.setItem('f2-dark', dark ? '0' : '1');
              }}
            >
              {dark ? <Sun size={16} aria-label="Modo claro" /> : <Moon size={16} aria-label="Modo escuro" />}
            </Btn>
            {page===1&&<Btn disabled={busy} onClick={async()=>{
              setBusy(true)
              try{
                const fresh=(await api.get('/api/family')).data
                if(!fresh?.state)throw Error()
                setData(fresh);setErr('');setNubank({revision:fresh.revision})
              }catch{setErr('Não foi possível consultar os lançamentos da família. Tente novamente.')}
              finally{setBusy(false)}
            }}><Download size={16}/> Importar lançamentos</Btn>}
            <Btn
              primary
              className="newmain"
              disabled={busy || closed}
              onClick={() => open('entries')}
            >
              <Plus size={17} /> <span>Novo lançamento</span>
            </Btn>
          </div>
        </header>
        {err && (
          <div className="alert">
            {err}{' '}
            <button className="smallbtn" onClick={load}>
              Atualizar
            </button>
          </div>
        )}
        {!s.setupDone&&!s.setupDismissed&&page===0&&<div className="panel setup-banner"><div><h2>Comecem pela situação financeira atual</h2><p className="footnote">Configure saldos, investimentos e parcelas existentes em seis etapas.</p></div><div className="actions"><Btn primary onClick={()=>setSetup(true)}>Configuração financeira inicial</Btn><Btn onClick={()=>mutate(n=>{n.setupDismissed=true},false)}>Depois</Btn></div></div>}
        {closed && (
          <div className="notice">
            Mês encerrado. Reabra em Relatórios para lançar novas movimentações.
          </div>
        )}
        {page === 0 ? (
          dashboard()
        ) : page === 1 ? (
          <div className="panel">
            <div className="sectionhead">
              <h2>Lançamentos {entryFilters.period==='all'?'de '+monthLabel(month):'por data'}</h2>
              <Btn onClick={() => exportCSV(entryRows)}>CSV</Btn>
            </div>
            {!!receiptsToCheck.length&&<details className="dash-more">
              <summary>Conferir recebimentos ({receiptsToCheck.length})</summary>
              {receiptsToCheck.map(x=><div key={x.id} className="line"><span>{x.name} · {x.date>today()?'data efetiva futura':!s.accounts.some(a=>a.id===x.account)?'conta ausente':'recebimento antecipado'}</span>
                {!closed&&<button className="btn" onClick={()=>setIncomeReceipt(x)}>Revisar</button>}</div>)}
            </details>}
            {!!findings.length&&<details className="dash-more">
              <summary>Conferir vínculos e faturas deste mês ({findings.length})</summary>
              <p className="footnote">Confira os vínculos em Cartões de crédito. Pagamentos podem ter sido feitos por outra conta. O histórico foi mantido.</p>
              {findings.map(x=><p key={x.id} className="footnote"><b>{x.name}</b> · {x.issues.join(' · ')}</p>)}
            </details>}
            <RecordFilters s={s} rows={visiblePeriod} f={entryFilters} onChange={setEntryFilters}/>
            <EntrySummary rows={entryRows}/>
            {txTable(entryRows)}
          </div>
        ) : page === 2 ? (
          planning()
        ) : page === 3 ? (
          cards()
        ) : page === 4 ? (
          fixed()
        ) : page === 5 ? (
          individualExpenses()
        ) : page === 6 ? (
          investments()
        ) : page === 7 ? (
          goals()
        ) : page === 8 ? (
          reports()
        ) : (
          settings()
        )}
      </main>
      {toast && (
        <div className="toast">
          <Check size={15} /> {toast}
        </div>
      )}
      {showSetup&&<SetupWizard s={s} month={month} busy={busy} error={err} onClose={()=>setSetup(false)} onSave={async(next,finish)=>{const ok=await save(next,false);if(ok&&finish)setSetup(false);return ok}}/>}
      {bankBalances&&<BankBalances s={s} busy={busy} onSave={fn=>mutate(fn,false)} onClose={()=>setBankBalances(false)} onEditEntry={row=>{setBankBalances(false);if(row.type==='income'&&row.incomeSource)setIncomeReceipt(row);else open('entries',row)}}/>}
      {reconcile&&<Reconcile s={s} month={month} busy={busy} onSave={fn=>mutate(fn,false)} onClose={()=>setReconcile(false)} onEdit={(collection,row)=>{setReconcile(false);open(collection,row)}} onCard={(cardId,m)=>{setReconcile(false);setCardFilter(cardId);setMonth(m);setPage(3)}}/>}
      {nubank&&<BankImport state={s} month={month} user={user} busy={busy} error={err} onClose={()=>setNubank(null)} onSave={async(next,count)=>{
        let fresh
        try{fresh=(await api.get('/api/family')).data}
        catch{setErr('Não foi possível conferir a revisão da família. Tente novamente.');return false}
        if(!fresh?.state){setErr('Não foi possível confirmar o acesso à família.');return false}
        if(fresh.revision!==nubank.revision){setData(fresh);setNubank({revision:fresh.revision});setErr('Dados atualizados. Confira as correspondências novamente antes de salvar.');return false}
        if(nubank.revision!==data.revision){setErr('Os dados mudaram. Reabra a importação para revisar as duplicatas.');return false;}
        const ok=await save(next,false);
        if(ok){setNubank(null);notify(count?count+' movimentações revisadas e salvas':'Importação desfeita');}
        return ok;
      }}/>}
      {invoice&&<InvoiceEditor key={invoice.cardId+'-'+invoice.month} state={s} cardId={invoice.cardId} month={invoice.month} busy={busy} error={err} onClose={()=>setInvoice(null)} onSave={async next=>{
        if(invoice.revision!==data.revision){setErr('Os dados foram atualizados. Feche e abra a fatura novamente para evitar sobrescrever alterações.');return false;}
        const ok=await save(next,false);
        if(ok)setInvoice(null);
        return ok;
      }} onEditPurchase={row=>openScope(row,invoice.month,'edit')} onScopeDelete={row=>openScope(row,invoice.month,'delete')}/>}
      {incomeReview&&<IncomeReview s={s} month={month} busy={busy} onSave={next=>save(next,false)} onClose={()=>setIncomeReview(false)}/>}
      {incomeReceipt&&<IncomeReceipt key={incomeReceipt.id} s={s} row={incomeReceipt} busy={busy} onClose={()=>setIncomeReceipt(null)} onSave={next=>save(next,false)}/>}
      {scopeRequest&&<ScopeDialog key={scopeRequest.row.id+'|'+scopeRequest.month+'|'+scopeRequest.action} s={s} request={scopeRequest} busy={busy} error={err} onClose={()=>setScopeRequest(null)} onSave={async next=>{if(scopeRequest.revision!==data.revision){setErr('Os dados foram atualizados. Feche e abra a cobrança novamente.');return false;}const ok=await save(next,false);if(ok){setScopeRequest(null);setInvoice(null);}return ok;}} onAdvanced={(row,m)=>{setScopeRequest(null);setInvoice(null);setMonth(m);open('entries',{...row,editBill:m})}}/>}
      {modal && (
        <Editor
          key={modal.collection + '-' + (modal.row.id || 'new')}
          modal={modal}
          state={s}
          month={month}
          busy={busy}
          error={err}
          close={() => setModal(null)}
          submit={async row => {
            if (closed && modal.collection === 'entries') {
              setErr('Mês encerrado. Reabra em Relatórios.');
              return;
            }
            const coll = modal.collection;
            if(coll==='entries'){
              const destination = row.type==='expense'&&row.card ? (row.first||row.date.slice(0,7)) : row.date.slice(0,7);
              const previous=s.entries.find(x=>x.id===row.id);
              const paymentClosed=row.type==='payment'&&s.closed.includes(row.billMonth||row.date.slice(0,7));
              const previousPaymentClosed=previous?.type==='payment'&&(s.closed.includes(previous.billMonth||previous.date.slice(0,7))||s.closed.includes(previous.date.slice(0,7)));
              if(s.closed.includes(destination)||s.closed.includes(row.date.slice(0,7))||paymentClosed||previousPaymentClosed){
                setErr('O período de destino está encerrado. Reabra o mês em Relatórios para editar.');
                return;
              }
              if(row.type==='expense'&&row.card&&!row.conversionCut){
                const old=s.entries.find(x=>x.id===row.id);
                const financialChange=!old||old.amount!==row.amount||old.parts!==row.parts||old.first!==row.first||old.card!==row.card||row.cardMode==='recurring';
                if(financialChange){
                  const impacted=(x)=>x&&x.type==='expense'&&x.card?Array.from({length:Number(x.parts)||1},(_,i)=>shift(x.first||x.date.slice(0,7),i)):[];
                  if([...impacted(old),...impacted(row)].some(m=>s.closed.includes(m))){
                    setErr('A compra possui parcelas em mês encerrado. Reabra os períodos afetados antes de alterar o parcelamento.');
                    return;
                  }
                }
              }
            }
            const result = await mutate(n => {
              if(coll==='entries'&&row.conversionCut){
                const old=n.entries.find(x=>x.id===row.id),cut=row.conversionCut;
                const affected=billMonths(old,shift).filter(m=>m>=cut&&!old.excludedBillMonths?.includes(m));
                n.entries=n.entries.map(x=>x.id===old.id?omitBills(x,affected):x);
                const corrected=replacementFields(row,old,cut);
                if(row.cardMode==='recurring'){
                  const rid=id(),start=corrected.date.slice(0,7),end=row.recurrenceEnd||'',key=rid+'-'+start;
                  n.fixed.push({id:rid,name:corrected.name,amount:corrected.amount,category:corrected.category,person:corrected.person,card:corrected.card,account:corrected.account,method:'Cartão de crédito',due:Number(corrected.date.slice(8)),frequency:Number(row.recurrenceFrequency)||1,start,startDate:corrected.date,end:end?end.slice(0,7):'',endDate:end,firstBill:corrected.first,billingSchedule:'charge',active:true,notes:corrected.notes||'',convertedFrom:old.id,convertedFromMonth:cut});
                  if(corrected.posted)n.overrides[key]={posted:true,status:'pending',chargeDate:corrected.date,billMonth:corrected.first};
                }else n.entries.push({...corrected,id:id()});
                return;
              }
              if (coll === 'budget') {
                n.budgets[month] = {
                  ...n.budgets[month],
                  [row.name]: row.amount,
                };
                return;
              }
              if (coll === 'config') {
                const previous = n.config;
                let cursor = previous.start;
                let guard = 0;
                while (cursor < month && guard++ < 240) {
                  if (!n.monthConfig[cursor]) n.monthConfig[cursor] = previous;
                  cursor = shift(cursor, 1);
                }
                n.config = row;
                return;
              }
              if (coll === 'category') {
                n.categoryColors={...(n.categoryColors||{}),[row.name]:row.color};
                if(row.old&&incomeCats.includes(row.old))return;
                if (row.old) {
                  n.categories = n.categories.map(x =>
                    x === row.old ? row.name : x
                  );
                  n.entries.forEach(x => {
                    if (x.category === row.old) x.category = row.name;
                  });
                  n.fixed.forEach(x => {
                    if (x.category === row.old) x.category = row.name;
                  });
                } else if (!n.categories.includes(row.name))
                  n.categories.push(row.name);
                return;
              }
              if(coll==='entries'&&row.type==='expense'&&row.card&&row.cardMode==='recurring'&&!row.generated&&!row.recurringOccurrenceId){
                const rid=id(),start=row.date.slice(0,7),end=row.recurrenceEnd||'';
                const template={id:rid,name:row.name,amount:row.amount,category:row.category,person:row.person,card:row.card,account:row.account,method:'Cartão de crédito',due:Number(row.date.slice(8)),frequency:Number(row.recurrenceFrequency)||1,start,startDate:row.date,end:end?end.slice(0,7):'',endDate:end,firstBill:row.first,billingSchedule:'charge',active:true,notes:row.notes||''};
                n.fixed.push(template);
                const key=rid+'-'+start;
                // Reuse an existing purchase as the first occurrence, or confirm a new first occurrence.
                // Never register both the template's first occurrence and a separate charge.
                if(row.id){
                  n.overrides[key]={hidden:true};
                  const record={...row,cardMode:'recurring',parts:1,originalParts:1,recurringOccurrenceId:key,recurringKind:'expense'};
                  n.entries=n.entries.map(x=>x.id===row.id?record:x);
                }else if(row.posted){
                  n.overrides[key]={posted:true,status:'pending',chargeDate:row.date,billMonth:row.first};
                }
                return;
              }
              if(coll==='entries'&&row.expenseScope){
                if(row.expenseScope==='future')changeDirectSeries(n,row)
                delete row.expenseScope
              }
              if (coll==='entries' && row.generated) {
                // Freeze just this occurrence as a normal entry; suppress its virtual original.
                // Both operations are saved in the same revision-checked database write.
                const occurrenceId=row.id;
                const {generated,source,ref,hidden,id:virtualId,part,recurringOccurrenceId:unused,...fields}=row;
                n.overrides[occurrenceId]={...n.overrides[occurrenceId],hidden:true};
                const existing=n.entries.find(x=>x.recurringOccurrenceId===occurrenceId);
                const record={
                  ...fields,
                  id:existing?.id||id(),
                  recurringOccurrenceId:occurrenceId,
                  recurringKind:modal.row.type,
                };
                if(existing)n.entries=n.entries.map(x=>x.id===existing.id?record:x);
                else n.entries.push(record);
                return;
              }
              if(coll==='incomeSources'){n.incomeSources=n.incomeSources||[];const old=n.incomeSources.find(x=>x.id===row.id);if(old&&row.start>old.start){old.end=shift(row.start,-1);n.incomeSources.push({...row,id:id()});return;}}
              const exists = n[coll].find(x => x.id === row.id);
              if (exists)
                n[coll] = n[coll].map(x => (x.id === row.id ? (coll==='fixed'?reviseFixed(n,x,row,today(),{shift,monthDiff,day}):row) : x));
              else n[coll].push({ ...row, id: id() });
            });
            if(result&&coll==='entries'){
              const destination=row.type==='expense'&&row.card?(row.first||row.date.slice(0,7)):row.date.slice(0,7);
              if(destination!==month){
                setMonth(destination);
                setPage(1);
                if(!modal.row.id)setEntryFilters(filterDefaults);
                notify('Lançamento atualizado e movido para '+monthLabel(destination));
              }
            }
          }}
        />
      )}
    </div></Colors.Provider>
  );
}
function Editor({ modal, state: s, month, busy, error, close, submit }) {
  const coll = modal.collection,
    r = modal.row;
  const defaults = {
    entries: {
      type: 'expense',
      name: '',
      amount: 0,
      date: day(month, Number(today().slice(8))),
      category: s.categories[0],
      person: 'shared',
      status: 'paid',
      method: 'PIX',
      card: '',
      account: '',
      destination: '',
      investment: '',
      parts: 1,
      cardMode:'single',
      recurrenceFrequency:1,
      recurrenceEnd:'',
      first: month,
      notes: '',
    },
    cards: {
      name: '',
      bank: '',
      limit: 0,
      close: 25,
      due: 10,
      color: brandColors.navy,
      holder: '0',
    },
    fixed: {
      name: '',
      amount: 0,
      category: s.categories[0],
      due: 10,
      frequency: 1,
      start: month,
      end: '',
      card: '',
      person:'shared',
      active: true,
    },
    investments: {
      name: '',
      kind: 'Reserva de emergência',
      bank: '',
      initial: 0,
      rate: 0,
      start: month,
      planned: 0,
    },
    goals: {
      name: '',
      target: 0,
      value: 0,
      deadline: shift(month, 12),
      investment: '',
    },
    accounts: { name: '', bank: '', initial: 0, holder: 'shared' },
    budget: { name: '', amount: 0 },
    category: { name: '',color:brandColors.neutral },
    incomeSources:{name:'',amount:0,person:'shared',category:'Outras receitas',due:5,start:month,end:'',account:''},
    config: {...s.config,installmentLimit:s.config.installmentLimit??10,installmentMode:s.config.installmentMode||'block'},
  };
  const [f, setF] = useState({ ...defaults[coll], ...r, ...(r.type==='income'&&!r.id?{status:'pending'}:{}), ...(coll==='entries'?{parts:Math.max(1,Number(r.parts)||1),method:r.type==='payment'?(r.method||'PIX'):r.card?'Cartão de crédito':r.method||'PIX',cardMode:r.cardMode==='recurring'?'recurring':Number(r.originalParts||r.parts||1)>1?'installment':'single',...(r.generated&&r.card?{date:r.chargeDate||r.date,first:r.ref||r.first||month}:{}),...(r.type==='payment'?{billMonth:r.billMonth||(r.id?'':r.date?.slice(0,7)||month)}:{})}:{}) }),
    [local, setLocal] = useState('');
  const creditPurchase = coll==='entries' && f.type==='expense' && f.method==='Cartão de crédito';
  const binding = cardBinding(s,f.card);
  const editMonth = r.editBill || r.ref || r.first || month;
  const originalCharge = React.useMemo(()=>creditPurchase && r.id && r.card
    ? monthRows(s,editMonth).find(x=>x.id===r.id && x.card===r.card)
    : null,[s,editMonth,r.id,r.card,creditPurchase]);
  const sameBill = originalCharge && f.card===r.card && f.first===(r.first||r.ref||month);
  const originalSeries=coll==='entries'&&r.id&&r.card&&Number(r.originalParts||r.parts||1)>1&&!r.generated;
  const sourceBills=originalSeries?billMonths(r,shift).filter(m=>!r.excludedBillMonths?.includes(m)):[];
  const correctionMonth=sourceBills.includes(r.editBill)?r.editBill:sourceBills.find(m=>m>=month)||sourceBills[0]||month;
  const converting=originalSeries&&f.type==='expense'&&f.card&&['single','recurring'].includes(f.cardMode);
  const changeMode=mode=>setF(old=>{
    if(originalSeries&&old.cardMode==='installment'&&mode!=='installment'){
      const card=s.cards.find(c=>c.id===old.card),chargeMonth=shift(correctionMonth,card&&card.due<=card.close?-1:0);
      const date=day(chargeMonth,Math.min(Number(r.date?.slice(8)||1),Number(card?.close||25)));
      return {...old,cardMode:mode,amount:installmentValue(r,correctionMonth,shift),first:correctionMonth,date,parts:1,status:'pending',recurrenceEnd:''};
    }
    if(originalSeries&&old.cardMode!=='installment'&&mode==='installment')return {...old,cardMode:mode,amount:r.amount,first:r.first,date:r.date,parts:Number(r.parts)||1,status:r.status};
    return {...old,cardMode:mode,parts:mode==='installment'?Math.max(2,Number(old.parts)||2):1};
  });
  const set = (k, v) => setF(x => ({ ...x, [k]: v }));
  const text = (k, l, req = false) => (
    <Input label={l} value={f[k]} required={req} onChange={x => set(k, x)} />
  );
  const num = (k, l, min = 0, max = 100000000, step = 'any') => (
    <Input
      label={l}
      type="number"
      min={min}
      max={max}
      step={step}
      required
      value={f[k]}
      onChange={x => set(k, Number(x))}
    />
  );
  const cash = (k, l, negative = false) => (
    <Field label={l}>
      <MoneyInput label={l} value={f[k]} allowNegative={negative} required onChange={x => set(k,x)}/>
    </Field>
  );
  const select = (k, l, opts) => (
    <Select
      label={l}
      value={String(f[k] ?? '')}
      options={opts}
      onChange={x => set(k, x)}
    />
  );
  const date = (k, l, type = 'date') => (
    <Input label={l} type={type} value={f[k]} onChange={x=>{
      if(k==='date'&&coll==='entries'&&f.type==='expense'&&f.card&&x&&!r.id)setF(old=>({...old,date:x,first:billForDate(x,s.cards.find(c=>c.id===old.card),shift)}));
      else set(k,x);
    }} required={coll==='entries'&&k!=='recurrenceEnd'}/>
  );
  const members = [
      opt('shared', 'Compartilhado'),
      ...s.config.names.map((n, i) => opt(String(i), n)),
    ],
    cards = [opt('', 'Sem cartão'), ...s.cards.map(x => opt(x.id, x.name))],
    accounts = [
      opt('', 'Não especificada'),
      ...s.accounts.map(x => opt(x.id, x.name)),
    ],
    inv = [opt('', 'Selecione'), ...s.investments.map(x => opt(x.id, x.name))];
  const onSubmit = e => {
    e.preventDefault();
    setLocal('');
    if (
      coll !== 'config' &&
      coll !== 'budget' &&
      !String(f.name || '').trim()
    ) {
      setLocal('Informe uma descrição.');
      return;
    }
    if (
      coll === 'entries' &&
      ((f.type === 'yield' ? f.amount === 0 : f.amount <= 0) || !f.date)
    ) {
      setLocal('Informe valor válido e data.');
      return;
    }
    if (
      coll === 'entries' &&
      ['invest', 'withdraw', 'yield'].includes(f.type) &&
      !f.investment
    ) {
      setLocal('Selecione o investimento.');
      return;
    }
    if (coll === 'entries' && f.type === 'payment' && (!f.card||!/^\d{4}-(0[1-9]|1[0-2])$/.test(f.billMonth||''))) {
      setLocal('Selecione o cartão e o mês de referência da fatura.');
      return;
    }
    if (
      coll === 'entries' &&
      f.type === 'transfer' &&
      (!f.account || !f.destination || f.account === f.destination)
    ) {
      setLocal('Selecione duas contas diferentes.');
      return;
    }
    if (creditPurchase && binding.error) {
      setLocal(binding.error);
      return;
    }
    if(coll==='entries'&&f.expenseScope==='future'&&(f.type!=='expense'||creditPurchase||s.closed.some(m=>m>=(r.recurringOccurrenceId||r.id).slice(-7)))){
      setLocal('Para alterar a série, mantenha a despesa em conta e confira os meses encerrados.');return
    }
    if(coll==='entries'&&f.type==='income'&&f.status==='paid'&&(f.date>today()||!f.account)){
      setLocal('Para confirmar, informe a conta e uma data até hoje.');return;
    }
    let row = { ...f };
    if(coll==='fixed'&&row.resumeOn&&(!row.pauseFrom||row.resumeOn<=row.pauseFrom)){setLocal('Informe uma retomada posterior ao início da suspensão.');return}
    if (coll==='fixed' && row.card && row.card!==r.card) {
      if (binding.error) { setLocal(binding.error); return; }
      row.account = binding.account.id;
      row.method = 'Cartão de crédito';
    } else if (coll==='fixed' && !row.card && r.card) {
      delete row.account;
      delete row.method;
    }
    if (creditPurchase) {
      row.account = binding.account.id;
      row.status = 'pending';
      if(row.cardMode==='recurring') row.posted = row.date<=today();
      else if (row.creditForecast && r.status==='paid') row.posted = true;
    }
    if(coll==='fixed'&&row.card){row.billingSchedule=row.billingSchedule||(r.id?'legacy':'charge');if(row.endDate){row.end=row.endDate.slice(0,7);}if(row.startDate&&row.startDate.slice(0,7)!==row.start)delete row.startDate;if(row.firstBill&&r.start!==row.start)delete row.firstBill;if(!row.start||!Number.isInteger(Number(row.due))||row.due<1||row.due>31||row.end&&row.end<row.start){setLocal('Revise as datas da recorrência.');return;}}
    if(coll==='fixed'||(coll==='entries'&&row.type==='expense'))row.person=['0','1'].includes(String(row.person))?String(row.person):'shared';
    if (coll === 'entries') {
      if (row.type !== 'expense' && row.type !== 'payment') row.card = '';
      if(row.type!=='payment')delete row.billMonth;
      if(row.type==='expense'&&row.card){
        if(!row.first){setLocal('Informe o mês da fatura.');return;}
        if(row.cardMode==='installment'){
          const lastExisting=r.originalParts>1&&Number(r.parts)===1;
          if(!Number.isInteger(Number(row.parts))||row.parts<(lastExisting?1:2)||row.parts>120){setLocal('Informe entre 2 e 120 parcelas para uma compra parcelada.');return;}
          row.parts=Number(row.parts);
          if(!r.originalParts||r.cardMode==='single'||Number(r.originalParts||r.parts||1)<=1){row.originalParts=row.parts;row.paidBefore=0;delete row.installmentActuals;}
          else if(row.parts!==r.parts){row.originalParts=Number(row.paidBefore||0)+row.parts;delete row.installmentActuals;}
        }else{
          if(converting){
            const affected=sourceBills.filter(m=>m>=correctionMonth);
            if(affected.some(m=>s.closed.includes(m))){setLocal('Reabra em Relatórios os meses afetados pela correção. Os meses anteriores serão preservados.');return;}
            if(row.first<correctionMonth){setLocal('A nova cobrança não pode entrar em uma fatura anterior ao início da correção.');return;}
            if(!confirm('Substituir as '+affected.length+' parcela(s) de '+monthLabel(correctionMonth)+' em diante por '+(row.cardMode==='recurring'?'uma cobrança recorrente de ':'uma compra à vista de ')+money(row.amount)+'? As parcelas anteriores e o histórico original serão mantidos.'))return;
            row.conversionCut=correctionMonth;
          }
          row.parts=1;row.originalParts=1;row.paidBefore=0;delete row.installmentActuals;
        }
        if(row.cardMode==='recurring'&&!row.generated&&!row.recurringOccurrenceId&&(row.recurrenceEnd&&row.recurrenceEnd<row.date||![1,2,3,6,12].includes(Number(row.recurrenceFrequency))||monthDiff(row.date.slice(0,7),row.first)<0||monthDiff(row.date.slice(0,7),row.first)>2)){setLocal('Revise a frequência, a data de encerramento e a primeira fatura (mês da cobrança ou um dos dois seguintes).');return;}
      }
      if (row.type !== 'expense') {
        row.parts = 1;
        if(row.type!=='income')row.person = 'shared';
      }
      if (row.type === 'expense' && !row.card) {row.parts=1;row.originalParts=1;row.paidBefore=0;delete row.cardMode;delete row.installmentActuals;}
      if(row.type==='expense'&&row.card&&!row.generated&&!row.first){setLocal('Informe o vencimento da primeira fatura.');return;}
    }
    if(coll==='category'&&!/^#[0-9a-f]{6}$/i.test(row.color)){setLocal('Informe um código HEX válido.');return;}
    if(coll==='incomeSources'&&(!row.start||row.amount<=0||Number(row.due)<1||Number(row.due)>31)){setLocal('Informe valor, início e dia válidos.');return;}
    if(coll==='entries'&&row.type==='expense'&&row.card&&row.cardMode==='installment'&&Number(row.parts)>1){
      const old=s.entries.find(x=>x.id===row.id);
      const changed=!old||old.amount!==row.amount||old.parts!==row.parts||old.first!==row.first||old.card!==row.card;
      if(changed){
        const result=purchasePreview(s,row);
        if(result.some(x=>!x.income)){setLocal('Configure as rendas recorrentes antes de parcelar.');return;}
        if(result.some(x=>x.total>x.limit)){
          if(s.config.installmentMode!=='warn'){setLocal('Compra bloqueada: o limite de parcelas será ultrapassado.');return;}
          if(!confirm('A compra ultrapassa o limite. Deseja confirmar mesmo assim?'))return;
          row.limitConfirmed=true;
        }else row.limitConfirmed=false;
      }
    }
    delete row.editBill;
    submit(row);
  };
  return (
    <div
      className="overlay"
      onClick={e => {
        if (e.target === e.currentTarget && !busy) close();
      }}
    >
      <form className="dialog" onSubmit={onSubmit}>
        <div className="sectionhead">
          <h2>
            {r.id ? 'Editar' : 'Configurar'}{' '}
            {
              {
                entries: 'lançamento',
                cards: 'cartão',
                fixed: 'gasto fixo',
                investments: 'investimento',
                goals: 'meta',
                accounts: 'conta',
                budget: 'orçamento',
                category: 'categoria',
                config: 'casal',
                incomeSources:'renda recorrente',
              }[coll]
            }
          </h2>
          <button type="button" className="smallbtn" onClick={close}>
            <X size={20} />
          </button>
        </div>
        {(local || error) && <div className="alert">{local || error}</div>}
        <div className="formgrid">
          {coll === 'config' ? (
            <>
              <Input
                label="Nome do casal"
                value={f.name}
                required
                onChange={x => set('name', x)}
              />
              {[0, 1].map(i => (
                <React.Fragment key={i}>
                  <Input
                    label={'Nome do integrante ' + (i + 1)}
                    value={f.names[i]}
                    required
                    onChange={x =>
                      set(
                        'names',
                        f.names.map((n, j) => (i === j ? x : n))
                      )
                    }
                  />
                </React.Fragment>
              ))}
              {cash('initial', 'Saldo inicial do casal (R$)', true)}
              {cash('target', 'Meta mensal de aportes (R$)')}
              {date('start', 'Mês inicial', 'month')}
              {num('installmentLimit','Limite de parcelamentos (% da renda)',0,100)}
              {select('installmentMode','Ao ultrapassar o limite',[opt('block','Bloquear compra'),opt('warn','Alertar e permitir após confirmação')])}
            </>
          ) : coll === 'entries' ? (
            <>
              {(r.generated||r.recurringOccurrenceId)&&r.type==='expense'&&!r.card&&
                <Select label="Aplicar previsão a" value={f.expenseScope||'single'} options={[opt('single','Somente este lançamento'),opt('future','Este lançamento e os seguintes')]} onChange={v=>set('expenseScope',v)}/>}
              {(
                <Select
                  label="Tipo de lançamento"
                  value={f.type}
                  options={Object.entries(kind).map(([k, l]) => opt(k, l))}
                  onChange={x => setF(old=>({...old,type:x,status:x==='income'?'pending':old.status,category:x==='income'?'Salário':x==='expense'?s.categories[0]:'',card:'',method:'PIX',account:'',parts:1,cardMode:'single',firstBillDay:undefined,posted:undefined,billMonth:x==='payment'?(old.billMonth||month):undefined}))}
                />
              )}{' '}
              {text('name', 'Descrição', true)}
              {converting&&<div className="notice" style={{gridColumn:'1/-1'}}>Corrigir a partir de {monthLabel(correctionMonth)}. O valor sugerido é o de uma parcela ({money(installmentValue(r,correctionMonth,shift))}), não o total da série. Os meses anteriores e os registros de importação permanecem preservados. Para assinaturas contínuas, escolha Cobrança recorrente.</div>}
              {cash('amount', f.type==='expense'&&f.card?(f.cardMode==='recurring'?'Valor por cobrança (R$)':'Valor total da compra (R$)'):'Valor (R$)', f.type === 'yield')}
              {date('date',f.type==='payment'?'Data do pagamento':f.type==='expense'&&f.card?(f.cardMode==='recurring'?'Data da primeira cobrança':'Data da compra / cobrança'):'Data do lançamento')}
              {f.type==='payment'&&date('billMonth','Mês de referência da fatura','month')}
              {f.type==='payment'&&<label className="field" style={{gridColumn:'1/-1',display:'flex',alignItems:'center',gap:8,flexDirection:'row'}}><input type="checkbox" checked={!!f.creditAdvance} onChange={e=>set('creditAdvance',e.target.checked)}/> Antecipação confirmada: aplicar eventual excedente às próximas faturas</label>}
              {(
                <>
                  {f.type === 'expense' || f.type === 'income' ? (
                    <>
                      {select(
                        'category',
                        'Categoria',
                        f.type === 'income' ? incomeCats : s.categories
                      )}
                      {select(
                        'person',
                        f.type === 'income'
                          ? 'Integrante'
                          : 'Classificação da despesa',
                        f.type==='income'?members:[opt('shared','Compartilhada'),...s.config.names.map((n,i)=>opt(String(i),'Individual · '+n))]
                      )}
                      <Select label="Forma de pagamento" value={f.method} options={f.type==='income'?payMethods.filter(m=>m!=='Cartão de crédito'):payMethods} onChange={method=>setF(old=>({
                        ...old,method,card:'',parts:1,cardMode:'single',firstBillDay:undefined,posted:undefined,
                        account:creditPurchase?'':old.account,status:method==='Cartão de crédito'?'pending':old.status
                      }))}/>
                    </>
                  ) : null}
                  {(f.type === 'expense' && f.method==='Cartão de crédito') || f.type === 'payment' ? (
                    <Select
                      label="Cartão"
                      required
                      value={f.card}
                      options={[opt('', 'Selecione o cartão'),...cards.slice(1)]}
                      onChange={x => {
                        const card = s.cards.find(c => c.id === x);
                        const first=f.date?billForDate(f.date,card,shift):month;
                        setF({
                          ...f,
                          card: x,
                          account: cardBinding(s,x).account?.id || '',
                          firstBillDay: undefined,
                          first,
                        });
                      }}
                    />
                  ) : null}
                  {f.type==='expense'&&f.method==='Cartão de crédito'&&<>
                    <Select label="Modalidade da compra" value={f.cardMode} options={[opt('single','Compra à vista (1x)'),opt('installment','Compra parcelada'),opt('recurring',r.generated||r.recurringOccurrenceId?'Cobrança recorrente (esta ocorrência)':'Cobrança recorrente')]} onChange={changeMode}/>
                    {f.cardMode==='installment'&&num('parts',r.originalParts>1&&r.parts===1?'Parcelas restantes (última já contratada)':'Quantidade de parcelas',r.originalParts>1&&r.parts===1?1:2,120,'1')}
                    {f.cardMode==='recurring'&&!r.generated&&!r.recurringOccurrenceId&&<>{select('recurrenceFrequency','Frequência da cobrança',[opt('1','Mensal'),opt('2','Bimestral'),opt('3','Trimestral'),opt('6','Semestral'),opt('12','Anual')])}{date('recurrenceEnd','Data de encerramento (opcional)')}<p className="footnote">A série será cadastrada em Gastos fixos. Confirme a cobrança quando ocorrer; as futuras são apenas previsões.</p></>}
                    {date('first','Mês da primeira fatura','month')}
                    <label className="field">Dia de vencimento<input readOnly value={f.firstBillDay || binding.card?.due || '—'}/></label>
                    <label className="field">Conta bancária vinculada<input readOnly value={binding.account?.name || '—'}/></label>
                    <label className="field">Situação<input readOnly value={sameBill?statusLabel(originalCharge):'Em aberto'}/>
                      <small>Automática pela fatura{(sameBill||f.first)?' de '+monthLabel(sameBill?editMonth:f.first):''}.</small>
                    </label>
                    {(!s.cards.length || f.card && binding.error) && <p className="alert" style={{gridColumn:'1/-1'}}>{s.cards.length?binding.error:'Cadastre um cartão em Cartões de crédito e vincule uma conta bancária.'}</p>}
                    {f.cardMode==='recurring'&&<small>Inclusão automática na data da cobrança. Até lá, o valor fica previsto.</small>}
                    {f.cardMode==='installment'&&<><InstallmentPreview s={s} row={f}/><p className="footnote">Valor aproximado por parcela: {money(Math.floor(f.amount/Math.max(1,f.parts)))}</p></>}
                    {f.cardMode==='single'&&<p className="footnote">Valor integral na fatura escolhida, sem parcelas futuras e fora da regra de 10%.</p>}
                  </>}
                  {f.type==='payment'&&select('method','Forma de pagamento',payMethods.filter(x=>x!=='Cartão de crédito'))}
                  {!creditPurchase && select('account', 'Conta de origem/destino', accounts)}
                  {!creditPurchase && select('status','Situação',[
                    opt('pending','Pendente'),opt('paid',statusLabel({type:f.type,status:'paid'}))
                  ])}
                  {f.type === 'transfer' &&
                    select('destination', 'Conta de destino', accounts)}
                  {['invest', 'withdraw', 'yield'].includes(f.type) &&
                    select('investment', 'Investimento', inv)}
                  {text('notes', 'Observações')}
                </>
              )}
            </>
          ) : coll === 'cards' ? (
            <>
              {text('name', 'Nome do cartão', true)}
              {text('bank', 'Instituição')}
              {select('account','Conta bancária vinculada',accounts)}
              {!s.accounts.length&&<small>Cadastre uma conta em Configurações para vinculá-la ao cartão.</small>}
              {cash('limit', 'Limite (R$)')}
              {num('close', 'Dia de fechamento', 1, 31, '1')}
              {num('due', 'Dia de vencimento', 1, 31, '1')}
              {select('holder', 'Titular', members)}
              <Input
                label="Cor do cartão"
                type="color"
                value={f.color}
                onChange={x => set('color', x)}
              />
            </>
          ) : coll === 'fixed' ? (
            <>
              {text('name', 'Nome', true)}
              {cash('amount', 'Valor previsto (R$)')}
              {select('category', 'Categoria', s.categories)}
              {select('person','Classificação da despesa',[opt('shared','Compartilhada'),...s.config.names.map((n,i)=>opt(String(i),'Individual · '+n))])}
              {num('due', f.card?'Dia da cobrança no cartão':'Dia do vencimento', 1, 31, '1')}
              {select('frequency', 'Recorrência', [
                opt('1', 'Mensal'),
                opt('2', 'Bimestral'),
                opt('3', 'Trimestral'),
                opt('6', 'Semestral'),
                opt('12', 'Anual'),
              ])}
              {date('start', 'Início', 'month')}
              {date('end', 'Mês de encerramento (opcional)', 'month')}
              {date('pauseFrom','Suspender a partir de')}
              {date('resumeOn','Retomar em (opcional)')}
              <small>Deixe a retomada em branco para suspender por tempo indeterminado. Alterações preservam cobranças já realizadas.</small>
              {select('card', 'Cartão associado', cards)}
              {f.card&&<small className="footnote">{binding.error || 'Conta vinculada · '+binding.account.name}</small>}
              {f.card&&date('endDate','Data final exata (opcional)')}
              {f.card&&<Select label="Competência da fatura" value={f.billingSchedule|| (r.id?'legacy':'charge')} options={[opt('charge','Pela data da cobrança e fechamento'),opt('legacy','Mesmo mês (cadastro antigo)')]} onChange={v=>set('billingSchedule',v)}/>}
              {f.card&&<p className="footnote">O limite é comprometido automaticamente na data da cobrança.</p>}
            </>
          ) : coll === 'investments' ? (
            <>
              {text('name', 'Nome', true)}
              {select('kind', 'Tipo', [
                'Reserva de emergência',
                'Tesouro Direto',
                'CDB',
                'LCI e LCA',
                'Poupança',
                'Fundos',
                'Fundos imobiliários',
                'Ações',
                'Outros',
              ])}
              {text('bank', 'Instituição financeira')}
              {cash('initial', 'Saldo inicial (R$)')}
              {num('rate', 'Taxa mensal estimada (%)', -100, 1000)}
              {date('start', 'Mês inicial', 'month')}
              {cash('planned', 'Aporte mensal planejado (R$)')}
            </>
          ) : coll === 'goals' ? (
            <>
              {text('name', 'Nome da meta', true)}
              {cash('target', 'Valor desejado (R$)')}
              {cash('value', 'Valor acumulado manual (R$)')}
              {date('deadline', 'Prazo', 'month')}
              {select('investment', 'Investimento vinculado', inv)}
            </>
          ) : coll === 'accounts' ? (
            <>
              {text('name', 'Nome da conta', true)}
              {text('bank', 'Instituição')}
              {cash('initial', 'Saldo inicial (R$)', true)}
              {select('holder', 'Titular', members)}
            </>
          ) : coll === 'budget' ? (
            <>{cash('amount', 'Limite mensal (R$)')}</>
          ) : coll==='incomeSources'?(<>{text('name','Fonte de renda',true)}{cash('amount','Valor mensal (R$)')}{select('person','Integrante',members)}{select('category','Categoria',incomeCats)}{num('due','Dia de recebimento',1,31,'1')}{select('account','Conta de destino',accounts)}{date('start','Válida a partir de','month')}{date('end','Término opcional','month')}</>):(
            <>{incomeCats.includes(r.old)?<Category name={r.old}/>:text('name','Nome da categoria',true)}<ColorPicker value={f.color} onChange={x=>set('color',x)}/></>
          )}
        </div>
        <div className="actions">
          <Btn onClick={close}>Cancelar</Btn>
          <Btn primary disabled={busy || !!(creditPurchase && binding.error)} type="submit">
            {busy ? 'Salvando…' : 'Salvar'}
          </Btn>
        </div>
      </form>
    </div>
  );
}
export default AppMain;
