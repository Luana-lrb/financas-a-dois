
import React,{useState} from 'react';
import {X,AlertTriangle,CalendarDays} from 'lucide-react';
import {money,monthLabel,cardBinding,statusLabel} from './finance';
import {MoneyInput} from './MoneyInput';
import {personKey} from './cardPurchases.js';
import {resolveScoped,scopedPlan,scopedPatch,scopeLimitWarnings} from './scopedPurchase';
export function ScopeDialog({s,request,busy,error,onClose,onSave,onAdvanced}){
 const target=resolveScoped(s,request.row,request.month);
 const selected=target?.selected;
 const binding=cardBinding(s,selected?.card);
 const [scope,setScope]=useState(request.initialScope||'single'),[draft,setDraft]=useState({name:selected?.name||'',amount:selected?.amount||0,category:selected?.category||'',notes:selected?.notes||'',person:personKey(selected||{})}),[verified,setVerified]=useState(false),[warn,setWarn]=useState(false),[saving,setSaving]=useState(false),[local,setLocal]=useState('');
 const edit=request.action==='edit',multi=!!(target?.installment||target?.series);
 const actualScope=multi?scope:'single';
 const plan=target?scopedPlan(s,target,actualScope):null;
 const original={name:selected?.name||'',amount:selected?.amount||0,category:selected?.category||'',notes:selected?.notes||'',person:personKey(selected||{})};
 const patch=Object.fromEntries(Object.entries(draft).filter(([k,v])=>v!==original[k]));
 const valid=!!target&&(!edit||draft.name.trim()&&draft.name.length<=200&&Number.isSafeInteger(draft.amount)&&draft.amount>0&&draft.amount<=1000000000000&&draft.category&&Object.keys(patch).length>0);
 const next=valid&&plan?.rows.length&&!plan.closed.length?scopedPatch(s,target,actualScope,request.action,patch,plan):null;
 const warnings=edit&&target?.installment&&next?scopeLimitWarnings(s,next,plan):[];
 const warningAllowed=s.config.installmentMode==='warn';
 const mustVerify=!!plan?.protectedRows.length;
 const disabled=busy||saving||!next||mustVerify&&!verified||warnings.length&&(!warningAllowed||!warn);
 const set=(k,v)=>{setDraft(x=>({...x,[k]:v}));setVerified(false);setWarn(false)};
 async function save(){if(disabled)return;setSaving(true);setLocal('');try{if(warnings.length&&warn){const x=next.entries.find(x=>x.id===target.original.id);if(x)x.limitConfirmed=true;}const ok=await onSave(next);if(!ok)setLocal('Não foi possível salvar. Confira o aviso da aplicação.');}finally{setSaving(false);}}
 return <div className="overlay scope-overlay" onClick={e=>{if(e.target===e.currentTarget&&!saving)onClose()}}><section className="dialog scope-dialog" role="dialog" aria-modal="true" aria-label={edit?'Editar cobrança':'Excluir cobrança'}>
 <div className="sectionhead"><div><h2>{edit?'Editar':'Excluir'} {target?.installment?'parcela':target?.recurring?'cobrança recorrente':'compra'}</h2><small className="muted">{selected?.name} · {monthLabel(request.month)}</small></div><button className="smallbtn" aria-label="Cancelar" onClick={onClose} disabled={saving}><X size={20}/></button></div>
 {!target?<div className="alert">Cobrança não encontrada. Atualize a página.</div>:<>
 <p className="footnote">{binding.card?.name} · {binding.account?.name || binding.error} · {statusLabel(selected)}</p>
 {edit&&<div className="formgrid scope-fields"><label className="field">Observações<input maxLength={2000} value={draft.notes} onChange={e=>set('notes',e.target.value)}/></label><label className="field">Descrição<input value={draft.name} maxLength={200} onChange={e=>set('name',e.target.value)}/></label><label className="field">Valor da cobrança<MoneyInput value={draft.amount} onChange={v=>set('amount',v)}/></label><label className="field">Categoria<select value={draft.category} onChange={e=>set('category',e.target.value)}>{[...new Set([draft.category,...s.categories])].map(c=><option key={c} value={c}>{c||'Selecione'}</option>)}</select></label><label className="field">Classificação<select value={draft.person} onChange={e=>set('person',e.target.value)}><option value="shared">Compartilhada</option>{s.config.names.map((n,i)=><option key={i} value={String(i)}>Individual · {n}</option>)}</select></label></div>}
 <h3>Aplicar alteração a</h3>
 <div className="scope-options">{[['single','Somente este lançamento','Preserva as demais cobranças.'],...(multi?[['future','Este lançamento e os seguintes','Preserva todas as cobranças anteriores.']]:[])].map(([k,n,sub])=><label key={k} className={'scope-option '+(actualScope===k?'selected':'')}><input type="radio" name="scope" checked={actualScope===k} onChange={()=>{setScope(k);setVerified(false);setWarn(false)}}/><span><b>{n}</b><small>{sub}</small></span></label>)}</div>
 <div className="scope-impact"><CalendarDays size={18}/><div><small>{plan.indefinite?'Recorrência sem término definido':plan.rows.length+' cobrança(s) afetada(s)'}</small><strong>{plan.indefinite?(edit&&patch.amount!==undefined?money(draft.amount)+' por cobrança':money(selected.amount)+' por cobrança'):money(plan.total)}</strong>{!plan.indefinite&&edit&&patch.amount!==undefined&&<small>Novo total: {money(plan.rows.length*draft.amount)}</small>}{plan.indefinite&&<small>{plan.rows.length} cobrança(s) identificada(s) até o horizonte de conferência. Total futuro indeterminado.</small>}</div></div>
 {plan.closed.length>0&&<div className="alert">Há mês encerrado no alcance selecionado. Reabra em Relatórios para alterar.</div>}
 {mustVerify&&<label className="scope-warning"><AlertTriangle size={17}/><span><b>{plan.protectedRows.length} cobrança(s) com pagamento, confirmação ou conciliação.</b><small>Pagamentos e documentos bancários serão preservados. A alteração pode gerar diferença de conciliação.</small><span className="scope-check"><input type="checkbox" checked={verified} onChange={e=>setVerified(e.target.checked)}/> Confirmo que revisei essas cobranças.</span></span></label>}
 {warnings.length>0&&<div className="alert">Comprometimento acima do limite ou renda não configurada: {warnings.map(monthLabel).join(', ')}.{warningAllowed&&<label className="scope-check"><input type="checkbox" checked={warn} onChange={e=>setWarn(e.target.checked)}/> Confirmo a exceção permitida nas configurações.</label>}</div>}
 {!edit&&<p className="footnote">Esta ação corrige o cadastro, não cancela a cobrança no banco.</p>}
 {edit&&onAdvanced&&<details className="dash-more"><summary>Outros dados do cadastro</summary><p className="footnote">Para corrigir a modalidade, cartão, data ou quantidade de parcelas, abra o cadastro original. Esta edição por alcance altera apenas descrição, valor, categoria, observações e classificação.</p><button className="btn" disabled={busy||saving} onClick={()=>onAdvanced(target.original,request.month)}>Abrir cadastro original</button></details>}
 </>}
 {(local||error)&&<div className="alert">{local||error}</div>}
 <div className="cc-main-actions"><button className="btn" onClick={onClose} disabled={saving}>Cancelar</button><button className={'btn '+(edit?'primary':'danger')} onClick={save} disabled={!!disabled}>{saving?'Salvando…':'Confirmar'}</button></div>
 </section></div>;
}
