
import React,{useState} from 'react';
import {ChevronRight,ChevronDown} from 'lucide-react';
import {cardCredit,money,today,monthLabel} from './finance';
import {MoneyInput} from './MoneyInput';

const clone=x=>JSON.parse(JSON.stringify(x||{}));
export function CreditAudit({state:s,card,credit,busy,onSave,onEditPayment}){
  const [expanded,setExpanded]=useState(false);
  const [showHistory,setShowHistory]=useState(false);
  const [editing,setEditing]=useState(false);
  const [date,setDate]=useState(card.creditReview?.reference?.date||today());
  const [actual,setActual]=useState(card.creditReview?.reference?.available??0);
  const [limit,setLimit]=useState(card.creditReview?.reference?.limit??card.limit);
  const [error,setError]=useState('');
  const [settleMonth,setSettleMonth]=useState('');
  const [settleDate,setSettleDate]=useState(today());
  const [saving,setSaving]=useState(false);
  const review=card.creditReview||{};
  const ref=review.reference;
  const historical=ref?cardCredit(s,card.id,ref.date):null;
  const difference=historical?ref.available-(ref.limit-historical.used):null;
  const rows=credit.items.filter(x=>x.remaining>0);
  const inactive=credit.items.filter(x=>!x.remaining);
  const itemByKey=new Map(credit.items.map(x=>[x.key,x]));
  const persist=async change=>{
    if(saving||busy)return false;
    setError('');setSaving(true);
    const next=clone(review);change(next);
    try{const ok=await onSave(next);if(!ok)setError('Não foi possível salvar. Atualize e tente novamente.');return ok;}finally{setSaving(false);}
  };
  const saveReference=async()=>{
    if(!date||date>today()||!Number.isSafeInteger(actual)||!Number.isSafeInteger(limit)||limit<0){setError('Informe data até hoje e valores válidos.');return;}
    if(await persist(n=>{n.reference={date,available:actual,limit};}))setEditing(false);
  };
  const link=async (from,to)=>{
    const x=itemByKey.get(from),y=itemByKey.get(to);
    if(!x||(!y&&to!=='aggregate'))return;
    if(!confirm('Confirmar que '+x.name+' já está representado por '+(y?.name||'compras detalhadas desta fatura')+'? O registro original permanece no histórico. Esta parcela deixará de comprometer o limite.'))return;
    await persist(n=>{n.duplicates={...(n.duplicates||{}),[from]:to};});
  };
  const restore=key=>persist(n=>{n.duplicates={...(n.duplicates||{})};delete n.duplicates[key];});
  const settle=async()=>{
    if(!settleMonth||!settleDate||settleDate>today()){setError('Selecione uma fatura e a data em que verificou sua quitação.');return;}
    if(!confirm('Confirma que o banco informa saldo zero desta fatura em '+settleDate+'? Não será criado pagamento nem alterado o extrato.'))return;
    await persist(n=>{n.settled={...(n.settled||{}),[settleMonth]:{date:settleDate}};});
  };
  const disable=busy||saving;
  return <>
    <div className="line credit-used-line"><button className="credit-toggle" type="button" onClick={()=>setExpanded(v=>!v)} aria-expanded={expanded} aria-label={expanded?'Recolher limite utilizado':'Expandir limite utilizado'}>{expanded?<ChevronDown size={17}/>:<ChevronRight size={17}/>} Limite utilizado</button><b>{money(credit.used)}</b></div>
    {expanded&&<section className="credit-audit">
      <h3>Composição do limite utilizado</h3>
      <p className="footnote">Posição em {credit.asOf.split('-').reverse().join('/')}. Cada parcela entra uma vez. A distribuição de pagamentos entre compras é estimada por ordem de fatura e data; o banco não identifica a compra individual quitada.</p>
      <div className="tablewrap"><table><thead><tr><th>Compra / origem</th><th>Fatura</th><th>Valor</th><th>Reduções</th><th>Restante</th></tr></thead><tbody>
      {rows.map(x=><tr key={x.key}><td><b>{x.name}</b><small className="credit-note">{x.origin}{x.total>1?' · '+x.part+'/'+x.total:''}{x.fee?' · Encargo':''}</small>{x.reductions.map((r,i)=><small key={i} className="credit-note">{r.label}: {money(r.amount)}</small>)}</td><td data-label="Fatura">{x.month}</td><td data-label="Valor">{money(x.amount)}</td><td data-label="Reduções">{money(x.amount-x.remaining)}</td><td data-label="Restante"><b>{money(x.remaining)}</b></td></tr>)}
      {!rows.length&&<tr><td colSpan={5}>Nenhum compromisso em aberto identificado.</td></tr>}
      </tbody></table></div>
      <div className="credit-total"><b>Total utilizado calculado</b><strong>{money(credit.used)}</strong></div>
      {credit.snapshot&&<p className="footnote">A fatura oficial de {monthLabel(credit.snapshot.month)}, emitida em {credit.snapshot.summary.issue}, substitui o saldo histórico já incorporado. As compras abrangidas pelo resumo permanecem no histórico abaixo. O saldo futuro é calculado pelos registros, não somado novamente ao saldo futuro oficial.</p>}
      <button className="btn" type="button" onClick={()=>setShowHistory(v=>!v)}>{showHistory?'Ocultar':'Ver'} itens quitados, créditos e excluídos ({inactive.length})</button>
      {showHistory&&<div className="tablewrap credit-history"><table><thead><tr><th>Registro</th><th>Fatura</th><th>Valor original</th><th>Motivo</th></tr></thead><tbody>{inactive.map(x=><tr key={x.key}><td>{x.name}<small className="credit-note">{x.origin}{x.total>1?' · '+x.part+'/'+x.total:''}</small></td><td data-label="Fatura">{x.month}</td><td data-label="Valor original">{money(x.amount)}</td><td data-label="Motivo">{x.excluded||x.reductions.map(r=>r.label+' · '+money(r.amount)).join('; ')}{review.duplicates?.[x.key]&&<button type="button" className="btn" disabled={disable} onClick={()=>restore(x.key)}>Restaurar no cálculo</button>}</td></tr>)}</tbody></table></div>}
      <h3>Pagamentos registrados</h3>
      <div className="tablewrap"><table><thead><tr><th>Pagamento</th><th>Referência</th><th>Valor</th><th>Aplicado</th><th>Conferência</th></tr></thead><tbody>{credit.payments.map(p=><tr key={p.id}><td>{p.name}<small className="credit-note">{p.date}</small></td><td data-label="Referência">{p.month}</td><td data-label="Valor">{money(p.amount)}</td><td data-label="Aplicado">{money(p.applied)}</td><td data-label="Conferência">{p.reason||'Aplicado'}{p.unmatched>0&&<small className="credit-note">Sem correspondência: {money(p.unmatched)}</small>}<button type="button" className="btn" disabled={disable} onClick={()=>onEditPayment(p.id)}>Editar</button></td></tr>)}{!credit.payments.length&&<tr><td colSpan={5}>Nenhum pagamento cadastrado até a data.</td></tr>}</tbody></table></div>
      {!!credit.notices.length&&<><h3>Origem de possíveis diferenças</h3>{credit.notices.map((n,i)=><div className="credit-warning" key={i}><b>{n.name}{n.month?' · '+n.month:''} · {money(n.amount)}</b><small>{n.text}</small></div>)}</>}
      {!!credit.candidates.length&&<><h3>Possíveis duplicidades</h3><p className="footnote">Valores próximos não provam duplicidade. Confirme somente quando reconhecer a mesma obrigação. Nenhum registro será apagado; a revisão atua no limite de crédito.</p>{credit.candidates.map((p,i)=><div key={p.a+'-'+p.b+'-'+i} className="credit-warning"><b>{p.nameA} · {money(p.amountA)}</b><small>{p.nameB}{p.amountB!=null?' · '+money(p.amountB):''} · {p.month} · {p.reason}</small><div className="actions"><button className="btn" type="button" disabled={disable} onClick={()=>link(p.a,p.b)}>Excluir primeira do limite</button>{p.b!=='aggregate'&&<button className="btn" type="button" disabled={disable} onClick={()=>link(p.b,p.a)}>Excluir segunda do limite</button>}</div></div>)}</>}
      <h3>Confirmar fatura quitada no banco</h3>
      <p className="footnote">Use somente quando a fatura correspondente estiver efetivamente zerada no banco e faltar o registro do pagamento. Não cria receita, despesa nem pagamento; afeta apenas a dívida de crédito. A confirmação pode ser desfeita.</p>
      <div className="formgrid"><label className="field">Fatura<select value={settleMonth} onChange={e=>setSettleMonth(e.target.value)}><option value="">Selecione</option>{credit.bills.filter(b=>b.unpaid>0).map(b=><option key={b.month} value={b.month}>{monthLabel(b.month)} · {money(b.unpaid)}</option>)}</select></label><label className="field">Data da conferência<input type="date" value={settleDate} max={today()} onChange={e=>setSettleDate(e.target.value)}/></label></div>
      <button type="button" className="btn" disabled={disable||!settleMonth} onClick={settle}>Confirmar quitação</button>
      {Object.entries(review.settled||{}).map(([m,v])=><div className="line" key={m}><span>{m} · confirmada em {v.date}</span><button className="btn" disabled={disable} onClick={()=>persist(n=>{n.settled={...n.settled};delete n.settled[m];})}>Desfazer</button></div>)}
    </section>}
    <section className="credit-reference">
      <div className="sectionhead"><b>Conciliação com o banco</b><button type="button" className="btn" disabled={disable} onClick={()=>setEditing(v=>!v)}>{editing?'Fechar':ref?'Editar referência':'Informar limite real'}</button></div>
      {ref&&<><div className="line"><span>Disponível real em {ref.date.split('-').reverse().join('/')}</span><b>{money(ref.available)}</b></div><div className="line"><span>Calculado para a mesma data</span><b>{money(ref.limit-historical.used)}</b></div><div className="line"><span>Diferença (banco − sistema)</span><b className={difference?'red':'green'}>{money(difference)}</b></div><small className="credit-note">{difference>0?'O sistema registra mais dívida que o banco.':difference<0?'O banco registra mais dívida que o sistema.':'Valores coincidem na data de referência.'} {difference?'Confira as origens na composição do limite; a diferença não identifica por si só um lançamento específico.':''} O limite total informado na referência foi {money(ref.limit)}.</small></>}
      {!ref&&!editing&&<p className="footnote">Registre o valor do aplicativo bancário para comparar na mesma data, sem modificar o cálculo.</p>}
      {editing&&<div className="formgrid"><label className="field">Data de referência<input type="date" max={today()} value={date} onChange={e=>setDate(e.target.value)}/></label><label className="field">Limite total nessa data<MoneyInput value={limit} onChange={setLimit}/></label><label className="field">Limite disponível real<MoneyInput value={actual} allowNegative onChange={setActual}/></label><div className="actions" style={{alignSelf:'end'}}><button type="button" className="btn primary" disabled={disable} onClick={saveReference}>Salvar referência</button>{ref&&<button type="button" className="btn" disabled={disable} onClick={async()=>{if(confirm('Remover a referência bancária?')&&await persist(n=>{delete n.reference;}))setEditing(false);}}>Remover</button>}</div></div>}
      {error&&<div className="alert">{error}</div>}
    </section>
  </>;
}
