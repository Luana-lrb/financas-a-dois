
import React,{useState} from 'react';
import {Plus,Pencil,Trash2,X,CalendarDays,AlertTriangle,Check} from 'lucide-react';
import {money,today,monthLabel,id,shift,monthRows} from './finance';
import {MoneyInput} from './MoneyInput';
import {Category} from './improvements';
import {editReceipt,incomeEffective,incomeSchedule,incomeChange,incomeKey,incomeRecurring,incomeReviewRows,incomeReviewApply,incomeLink} from './incomeSources';
import {installmentsByMonth,limitInfo} from './limits';
const frequencies={1:'Mensal',2:'Bimestral',3:'Trimestral',6:'Semestral',12:'Anual'};
const statuses={active:'Ativa',suspended:'Suspensa',ended:'Encerrada'};
const categories=['Salário','Bolsa acadêmica','Estágio','Décimo terceiro','Férias','Bonificação','Trabalho extra','Freelance','Reembolso','Presentes recebidos','Outras receitas'];
const dateLabel=d=>d?d.split('-').reverse().join('/'):'Sem término';
function Input({label,children}){return <label className="field"><span>{label}</span>{children}</label>}
export function IncomeSettings({s,month,onMonth,busy,onSave,onConfig,onReview}){
 const [request,setRequest]=useState(null),[showAll,setShowAll]=useState(false);
 const sources=s.incomeSources||[],totals=[0,0,0];
 const rows=sources.map(x=>({x,q:incomeEffective(x,month),scheduled:incomeSchedule(x,month)}));
 for(const r of rows)totals[['0','1'].includes(String(r.q.person))?Number(r.q.person):2]+=r.scheduled?.amount||0;
 const commitment=installmentsByMonth(s),critical=Object.keys(commitment).filter(m=>m>=month&&commitment[m]>0&&commitment[m]>limitInfo(s,m,commitment).limit).sort();
 return <section className="panel income-settings"><div className="sectionhead"><div><h2>Rendas do casal</h2><small className="muted">Fontes de renda · {monthLabel(month)}</small></div><button className="btn primary" disabled={busy} onClick={()=>setRequest({person:'0'})}><Plus size={16}/> Adicionar renda</button></div>
 <div className="income-month"><label className="field">Consultar mês<input type="month" value={month} onChange={e=>e.target.value&&onMonth(e.target.value)}/></label><div><small>Renda recorrente configurada</small><strong>{money(totals.reduce((n,x)=>n+x,0))}</strong></div></div>
 <div className="income-groups">{[...s.config.names,'Compartilhadas'].map((name,i)=>{
 const list=rows.filter(r=>i===2?!['0','1'].includes(String(r.q.person)):String(r.q.person)===String(i));
 const visible=showAll?list:list.filter(r=>r.q.status!=='ended'&&(!r.q.endDate||r.q.endDate>=month+'-01'));
 if(i===2&&!list.length)return null;
 return <div className="income-group" key={i}><div className="income-group-head"><b>{name}</b><strong>{money(totals[i])}</strong></div>{visible.map(({x,q,scheduled})=><article className="income-row" key={x.id}><div><b>{q.name}</b><small><Category name={q.category}/> · {frequencies[q.frequency]||'Mensal'} · dia {q.due}</small><small>{q.status!=='active'?statuses[q.status]:q.endDate&&q.endDate<month+'-01'?'Encerrada':q.startDate>month+'-31'?'Início '+dateLabel(q.startDate):'Ativa'}{q.endDate?' · Até '+dateLabel(q.endDate):''}</small>{q.endDate&&q.endDate>=month+'-01'&&q.endDate<shift(month,2)+'-01'&&q.status==='active'&&<small className="income-ending">Próxima do encerramento</small>}</div><div className="income-row-value"><strong>{money(q.amount)}</strong><small>{scheduled?'Neste mês':'Sem previsão no mês'}</small><div className="cc-actions"><button className="cc-icon" aria-label={'Editar '+q.name} disabled={busy} onClick={()=>setRequest({source:x})}><Pencil size={15}/></button><button className="cc-icon danger" aria-label={'Encerrar '+q.name} disabled={busy} onClick={()=>setRequest({source:x,remove:true})}><Trash2 size={15}/></button></div></div></article>)}{!visible.length&&<p className="dash-empty">Nenhuma fonte ativa neste período.</p>}<button className="dash-link" disabled={busy} onClick={()=>setRequest({person:i===2?'shared':String(i)})}><Plus size={14}/> Adicionar fonte</button></div>})}</div>
 <div className="actions"><button className="btn" onClick={()=>setShowAll(v=>!v)}>{showAll?'Ocultar encerradas':'Ver fontes encerradas'}</button><button className="btn" onClick={onConfig}>Configurar limite de parcelas</button><button className="btn" onClick={onReview}>Revisar receitas ({incomeReviewRows(s,month).length})</button></div>
 {critical.length>0&&<details className="income-alert"><summary><AlertTriangle size={15}/> {critical.length} mês(es) acima do limite de parcelas</summary>{critical.map(m=><div className="line" key={m}><span>{monthLabel(m)}</span><b>{money(-limitInfo(s,m,commitment).remaining)} acima</b></div>)}<small>Obrigações existentes preservadas.</small></details>}
 {request&&<IncomeEditor key={request.source?.id||request.person} {...{s,month,busy,onSave,request}} onClose={()=>setRequest(null)}/>}
 </section>;
}
function IncomeEditor({s,month,busy,onSave,request,onClose}){
 const source=request.source,remove=request.remove;
 const [effective,setEffective]=useState(month),[scope,setScope]=useState('future'),[draft,setDraft]=useState(()=>source?incomeEffective(source,month):{name:'',person:request.person,category:'Salário',amount:0,account:'',frequency:1,due:5,start:month,startDate:month+'-01',end:'',endDate:'',valueKind:'fixed',status:'active'}),[error,setError]=useState(''),[saving,setSaving]=useState(false);
 const set=(k,v)=>setDraft(d=>({...d,[k]:v}));
 async function submit(e){e.preventDefault();if(busy||saving)return;setError('');
 try{
  if(!effective||!draft.name.trim()||!Number.isSafeInteger(draft.amount)||draft.amount<=0||draft.amount>1000000000000||!Number.isInteger(Number(draft.due))||draft.due<1||draft.due>31||!draft.startDate||draft.endDate&&draft.endDate<draft.startDate)throw Error('Revise o nome, valor e datas.');
  const fields={name:draft.name.trim(),person:String(draft.person),category:draft.category,amount:draft.amount,account:draft.account||'',frequency:Number(draft.frequency)||1,due:Number(draft.due),start:draft.startDate.slice(0,7),startDate:draft.startDate,end:draft.endDate?.slice(0,7)||'',endDate:draft.endDate||'',valueKind:draft.valueKind||'fixed',status:draft.status||'active'};
  let next;
  if(source){
    const previous=incomeEffective(source,effective),patch=remove?{status:'ended'}:Object.fromEntries(Object.entries(fields).filter(([k,v])=>v!==(previous[k]??(k==='account'||k==='end'||k==='endDate'?'':''))));
    if(!remove&&fields.frequency!==Number(previous.frequency||1))patch.anchor=effective;
    if(!Object.keys(patch).length)throw Error('Nenhuma alteração informada.');
    if(scope==='single'&&!remove&&['frequency','start','startDate','end','endDate','status'].some(k=>k in patch))throw Error('Para alterar frequência, vigência ou situação, escolha este mês e os seguintes.');
    next=incomeChange(s,source.id,effective,remove?'future':scope,patch);
  }else{
    if(s.closed.some(m=>incomeSchedule(fields,m)))throw Error('A fonte geraria recebimento em mês encerrado.');
    next={...s,incomeSources:[...(s.incomeSources||[]),{...fields,id:id()}]};
  }
  setSaving(true);if(await onSave(next))onClose();else setError('Não foi possível salvar. Confira o aviso da aplicação.');
 }catch(err){setError(err.message)}finally{setSaving(false)}}
 return <div className="overlay scope-overlay"><form className="dialog income-editor" onSubmit={submit}><div className="sectionhead"><h2>{remove?'Encerrar fonte':source?'Editar fonte de renda':'Nova fonte de renda'}</h2><button type="button" className="smallbtn" aria-label="Fechar" onClick={onClose} disabled={saving}><X size={20}/></button></div>
 {source&&<><Input label="Mês da alteração"><input type="month" required value={effective} onChange={e=>{if(e.target.value){setEffective(e.target.value);setDraft(incomeEffective(source,e.target.value))}}}/></Input>{!remove&&<div className="scope-options">{[['single','Somente o recebimento deste mês'],['future','Este mês e os seguintes']].map(([k,n])=><label className={'scope-option '+(scope===k?'selected':'')} key={k}><input type="radio" name="income-scope" checked={scope===k} onChange={()=>setScope(k)}/><b>{n}</b></label>)}</div>}</>}
 {remove?<p>Encerrar {draft.name} a partir de {monthLabel(effective)}? Recebimentos confirmados e histórico anterior serão mantidos.</p>:<div className="formgrid income-fields">
 <Input label="Nome da fonte"><input required maxLength={200} value={draft.name} onChange={e=>set('name',e.target.value)}/></Input>
 <Input label="Integrante"><select value={draft.person} onChange={e=>set('person',e.target.value)}>{s.config.names.map((n,i)=><option value={String(i)} key={i}>{n}</option>)}<option value="shared">Compartilhada</option></select></Input>
 <Input label="Categoria"><select value={draft.category} onChange={e=>set('category',e.target.value)}>{[...new Set([...categories,draft.category])].filter(Boolean).map(c=><option key={c}>{c}</option>)}</select></Input>
 <Input label="Valor previsto por recebimento"><MoneyInput value={draft.amount} onChange={v=>set('amount',v)}/></Input>
 <Input label="Conta de destino"><select value={draft.account||''} onChange={e=>set('account',e.target.value)}><option value="">Selecionar ao receber</option>{s.accounts.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></Input>
 <Input label="Valor"><select value={draft.valueKind||'fixed'} onChange={e=>set('valueKind',e.target.value)}><option value="fixed">Fixo</option><option value="variable">Variável</option></select></Input>
 <Input label="Frequência"><select disabled={source&&scope==='single'} value={draft.frequency||1} onChange={e=>set('frequency',Number(e.target.value))}>{Object.entries(frequencies).map(([k,n])=><option key={k} value={k}>{n}</option>)}</select></Input>
 <Input label="Dia de recebimento"><input type="number" required min="1" max="31" value={draft.due} onChange={e=>set('due',Number(e.target.value))}/></Input>
 <Input label="Data de início"><input type="date" required disabled={source&&scope==='single'} value={draft.startDate||draft.start+'-01'} onChange={e=>set('startDate',e.target.value)}/></Input>
 <Input label="Data de encerramento (opcional)"><input type="date" disabled={source&&scope==='single'} value={draft.endDate||''} onChange={e=>set('endDate',e.target.value)}/></Input>
 <Input label="Situação"><select disabled={source&&scope==='single'} value={draft.status||'active'} onChange={e=>set('status',e.target.value)}>{Object.entries(statuses).map(([k,n])=><option key={k} value={k}>{n}</option>)}</select></Input>
 </div>}
 {source&&!remove&&<p className="footnote">Recebimentos já confirmados mantêm o valor, a data e a conta reais. Para corrigir um recebimento confirmado, use Lançamentos.</p>}{error&&<div className="alert">{error}</div>}<div className="cc-main-actions"><button type="button" className="btn" disabled={saving} onClick={onClose}>Cancelar</button><button className={'btn '+(remove?'danger':'primary')} disabled={busy||saving}>{saving?'Salvando…':remove?'Confirmar encerramento':'Confirmar'}</button></div></form></div>;
}
export function IncomeReceipt({s,row,busy,onClose,onSave}){
 const [name,setName]=useState(row.name),[category,setCategory]=useState(row.category||'Outras receitas'),[person,setPerson]=useState(String(row.person??'shared')),[amount,setAmount]=useState(row.amount),[date,setDate]=useState(row.status==='paid'?row.date:today()),[account,setAccount]=useState(row.account||''),[error,setError]=useState(''),[saving,setSaving]=useState(false);

 const [plannedAmount,setPlan]=useState(row.forecastAmount??row.plannedAmount??row.amount)
 const [plannedDate,setDue]=useState(row.plannedDate||row.date)
 const [notes,setNotes]=useState(row.notes||''),[scope,setScope]=useState('single')
 const [status,setStatus]=useState(row.confirmNow||row.status==='paid'?'paid':'pending')
 async function submit(e){
   e.preventDefault()
   if(saving||busy)return
   setSaving(true)
   try{
     const next=editReceipt(s,row,{name,category,person,amount,date,account,plannedAmount,plannedDate,status,scope,notes},today())
     if(await onSave(next))onClose()
     else setError('Não foi possível salvar. Confira se os dados foram atualizados.')
   }catch(err){setError(err.message)}finally{setSaving(false)}
 }
 return <div className="overlay scope-overlay"><form className="dialog income-editor" onSubmit={submit}>
   <div className="sectionhead"><h2>{row.confirmNow?'Confirmar recebimento':'Editar receita'}</h2><button type="button" className="smallbtn" aria-label="Fechar" onClick={onClose}><X size={20}/></button></div>
   {row.incomeOccurrence&&<small>Competência de origem · {monthLabel(row.ref)}</small>}
   <div className="formgrid">
   <Input label="Descrição"><input required maxLength={200} value={name} onChange={e=>setName(e.target.value)}/></Input><Input label="Categoria"><select value={category} onChange={e=>setCategory(e.target.value)}>{[...new Set([...categories,category])].map(c=><option key={c}>{c}</option>)}</select></Input><Input label="Responsável"><select value={person} onChange={e=>setPerson(e.target.value)}>{s.config.names.map((n,i)=><option key={i} value={String(i)}>{n}</option>)}<option value="shared">Casal</option></select></Input>
   <Input label="Valor previsto"><MoneyInput value={plannedAmount} onChange={setPlan}/></Input>
   <Input label="Data prevista"><input type="date" required value={plannedDate} onChange={e=>setDue(e.target.value)}/></Input>
   <Input label="Situação"><select value={status} onChange={e=>setStatus(e.target.value)}><option value="pending">Pendente</option><option value="paid">Recebido</option></select></Input>
   <Input label="Conta de destino"><select required={status==="paid"} value={account} onChange={e=>setAccount(e.target.value)}><option value="">Selecione</option>{s.accounts.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></Input>
   {status==='paid'&&<>
     <Input label="Valor efetivamente recebido"><MoneyInput value={amount} onChange={setAmount}/></Input>
     <Input label="Data efetiva"><input type="date" required max={today()} value={date} onChange={e=>setDate(e.target.value)}/></Input>
   </>}
   <Input label="Observações"><input maxLength={2000} value={notes} onChange={e=>setNotes(e.target.value)}/></Input>
   {row.incomeOccurrence&&<Input label="Aplicar previsão a"><select value={scope} onChange={e=>setScope(e.target.value)}><option value="single">Somente este lançamento</option><option value="future">Este lançamento e os seguintes</option></select></Input>}
   </div>
   {scope==='future'&&<small>O dia e os dados previstos serão usados nas próximas ocorrências. A confirmação vale apenas para este lançamento.</small>}
   {status==='pending'&&row.status==='paid'&&<p className="notice">Salvar como pendente desfaz o recebimento e mantém a previsão.</p>}
   {error&&<div className="alert" role="alert">{error}</div>}
   <div className="cc-main-actions"><button type="button" className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" disabled={busy||saving}>{saving?'Salvando…':'Salvar'}</button></div>
 </form></div>
}

export function IncomeReview({s,month,busy,onSave,onClose}){
 const [selected,setSelected]=useState({}),[action,setAction]=useState(null),[error,setError]=useState(''),[saving,setSaving]=useState(false);
 const rows=incomeReviewRows(s,month),sources=(s.incomeSources||[]).filter(x=>incomeSchedule(x,month));
 const configured=incomeRecurring(s,month);
 const forecast=monthRows(s,month).filter(x=>x.type==='income').reduce((n,x)=>n+Number(x.forecastAmount??x.amount),0);
 const choose=(r,kind)=>{const source=selected[r.entry.id]||r.link?.source.id||r.auto?.source.id||(r.candidates.length===1?r.candidates[0].source.id:'');setError('');setAction({r,kind,source})};
 async function confirmAction(){if(!action||saving||busy)return;setSaving(true);setError('');try{const next=incomeReviewApply(s,action.r.entry.id,month,action.kind,action.source);if(await onSave(next))setAction(null);else setError('Não foi possível salvar. Confira o aviso da aplicação.');}catch(e){setError(e.message)}finally{setSaving(false)}}
 return <div className="overlay scope-overlay"><section className="dialog income-editor income-review" role="dialog" aria-modal="true" aria-label="Revisar receitas"><div className="sectionhead"><h2>Revisar receitas</h2><button className="smallbtn" onClick={onClose} aria-label="Fechar" disabled={saving}><X size={20}/></button></div><small className="muted">{monthLabel(month)}</small><div className="dash-pair"><div><small>Fontes vigentes</small><b>{money(configured)}</b></div><div><small>Total previsto</small><b>{money(forecast)}</b></div></div>
 <p className="footnote">Compare os registros com os recebimentos reais. Previsões pendentes com correspondência exata usam a fonte atual, sem somar a previsão antiga. Registros ambíguos permanecem no total até revisão. Recebimentos confirmados não são excluídos automaticamente.</p>
 {rows.length===0&&<p className="dash-empty">Nenhum registro sem vínculo ou desatualizado encontrado neste mês.</p>}
 {rows.map(r=>{const e=r.entry,source=selected[e.id]||r.link?.source.id||r.auto?.source.id||(r.candidates.length===1?r.candidates[0].source.id:'');return <article className="income-review-row" key={e.id}><div className="line"><b>{e.name}</b><strong>{money(e.amount)}</strong></div><small>{dateLabel(e.date)} · {e.status==='paid'?'Recebida':'Pendente'} · {e.category} · {s.config.names[Number(e.person)]||'Casal'}</small>
 {e.incomeDuplicateOf?<><small>Duplicidade confirmada · registro preservado, fora dos cálculos</small><button className="btn" disabled={busy||saving} onClick={()=>choose(r,'restore')}>Restaurar</button></>:<>
 {r.auto&&<small>Vínculo sugerido · valor atual da fonte: {money(r.q?.amount)}</small>}{r.pendingMatch&&!r.auto&&<small>Previsão repetida em revisão: a fonte já representa este recebimento no planejamento. O registro original foi mantido.</small>}{r.link&&r.stale&&<small>Previsão sincronizada: {money(r.q?.amount)}</small>}
 <label className="field">Fonte correspondente<select value={source} onChange={ev=>setSelected(p=>({...p,[e.id]:ev.target.value}))}><option value="">Selecione</option>{sources.map(x=><option key={x.id} value={x.id}>{incomeEffective(x,month).name} · {s.config.names[Number(incomeEffective(x,month).person)]||'Casal'} · {money(incomeSchedule(x,month).amount)}</option>)}</select></label>
 {source&&(()=>{const target=s.incomeSources.find(x=>x.id===source),key=target&&incomeKey(target,month),linked=s.entries.find(x=>x.id!==e.id&&x.recurringOccurrenceId===key&&!x.incomeDuplicateOf),o=s.overrides[key];return linked?<small>Registro já vinculado: {linked.name} · {money(linked.amount)} · {linked.status==='paid'?'Recebido':'Pendente'}</small>:o?.status==='paid'&&!o.hidden?<small>Recebimento já confirmado na fonte: {money(o.amount)} · {dateLabel(o.date)}</small>:null;})()}<div className="actions"><button className="btn primary" disabled={!source||busy||saving} onClick={()=>choose(r,'link')}>Vincular</button>{!e.recurringOccurrenceId&&<button className="btn" disabled={busy||saving} onClick={()=>choose(r,'extra')}>Manter avulsa</button>}<button className="btn danger" disabled={!source||busy||saving} onClick={()=>choose(r,'duplicate')}>Marcar duplicidade</button></div></>}
 </article>})}
 {action&&<div className="income-review-confirm"><b>{action.kind==='duplicate'?'Confirmar duplicidade':action.kind==='restore'?'Restaurar receita':action.kind==='extra'?'Manter como receita avulsa':'Confirmar vínculo'}</b><p>{action.r.entry.name} · {money(action.r.entry.amount)}. {action.kind==='duplicate'?'O registro será preservado, mas deixará de compor receitas e saldos. Confirme apenas se não houve um segundo recebimento real.':action.kind==='link'?'A previsão será vinculada à fonte; valores já recebidos serão preservados.':'Esta decisão altera a classificação da receita.'}</p><div className="cc-main-actions"><button className="btn" disabled={saving} onClick={()=>{setAction(null);setError('')}}>Cancelar</button><button className="btn primary" disabled={busy||saving} onClick={confirmAction}>Confirmar</button></div></div>}
 {error&&<div className="alert">{error}</div>}
 </section></div>;
}
