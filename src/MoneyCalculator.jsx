
import React,{useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {Calculator,Delete,X,Check} from 'lucide-react';
export function calculateMoney(expression){
  const input=String(expression).replace(/\s|R\$/g,'').replace(/×/g,'*').replace(/÷/g,'/').replace(/−/g,'-');
  if(!input||input.length>250)return null;
  const tokens=input.match(/[\d.,]+|[+\-*/()]/g)||[];
  if(tokens.join('')!==input||tokens.length>120)return null;
  let i=0;
  function atom(){
    const t=tokens[i++];
    if(t==='+'||t==='-'){const v=atom();return t==='-'?-v:v;}
    if(t==='('){const v=expr();if(tokens[i++]!==')')throw Error();return v;}
    if(!t||!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$|^\d+\.\d{1,2}$|^,\d{1,2}$/.test(t))throw Error();
    let n=t.includes(',')?Number(t.replace(/\./g,'').replace(',','.')):/^\d{1,3}(?:\.\d{3})+$/.test(t)?Number(t.replace(/\./g,'')):Number(t);
    if(!Number.isFinite(n)||Math.abs(n)>1e9)throw Error();
    return n;
  }
  function term(){let v=atom();while(tokens[i]==='*'||tokens[i]==='/'){const op=tokens[i++],b=atom();if(op==='/'&&b===0)throw Error();v=op==='*'?v*b:v/b;}return v;}
  function expr(){let v=term();while(tokens[i]==='+'||tokens[i]==='-'){const op=tokens[i++],b=term();v=op==='+'?v+b:v-b;}return v;}
  try{const v=expr();if(i!==tokens.length||!Number.isFinite(v))return null;const cents=Math.sign(v)*Math.round((Math.abs(v)+Number.EPSILON)*100);return Number.isSafeInteger(cents)&&Math.abs(cents)<=100000000000?cents:null;}catch{return null;}
}
const moneyFmt=n=>(n/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
export function MoneyCalculator({value,allowNegative,label,onApply,onClose,dark}){
  const [expression,setExpression]=useState(()=>value?String(value/100).replace('.',','):'');
  const inputRef=useRef(null);
  const [problem,setProblem]=useState('');
  const result=calculateMoney(expression);
  const valid=result!==null&&(allowNegative||result>=0);
  useEffect(()=>{inputRef.current?.focus();inputRef.current?.select();},[]);
  const insert=key=>{
    setProblem('');
    if(key==='AC'){setExpression('');return;}
    if(key==='⌫'){setExpression(x=>x.slice(0,-1));return;}
    if(key==='='){if(valid)setExpression(String(result/100).replace('.',','));else setProblem('Confira a operação.');return;}
    setExpression(x=>(x+key).slice(0,250));
  };
  const apply=()=>{if(!valid){setProblem(result!==null?'Este campo não aceita valores negativos.':'Confira a operação.');return;}onApply(result);};
  return createPortal(<div className={'money-calc-overlay '+(dark?'dark-calc':'')} onMouseDown={e=>{e.stopPropagation();if(e.target===e.currentTarget)onClose();}} onClick={e=>{e.stopPropagation();}} onKeyDown={e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();onClose();}if(e.key==='Enter'){e.preventDefault();apply();}}}>
    <section className="money-calc" role="dialog" aria-modal="true" aria-label="Calculadora de valores">
      <div className="money-calc-heading"><span className="money-calc-icon"><Calculator size={19}/></span><div><h2>Calculadora</h2><small>{label||'Valor em reais'}</small></div><button type="button" aria-label="Fechar calculadora" onClick={onClose}><X size={20}/></button></div>
      <label className="money-calc-expression">Digite ou monte a conta
        <input ref={inputRef} type="text" inputMode="text" autoComplete="off" spellCheck={false} value={expression} maxLength={250} placeholder="Ex.: 150 + 35,90 + 20" onChange={e=>{setExpression(e.target.value);setProblem('');}}/>
      </label>
      <div className="money-calc-result"><span>Resultado</span><strong>{valid?moneyFmt(result):'—'}</strong></div>
      {problem&&<div className="money-calc-error" role="alert">{problem}</div>}
      {!problem&&result!==null&&!valid&&<div className="money-calc-error">Este campo não aceita valores negativos.</div>}
      <div className="money-calc-keys">
        {['AC','(',')','⌫','7','8','9','÷','4','5','6','×','1','2','3','−','0',',','=','+'].map(key=><button key={key} type="button" className={['÷','×','−','+','='].includes(key)?'operator':key==='AC'?'clear':''} aria-label={key==='⌫'?'Apagar último caractere':key==='AC'?'Limpar cálculo':undefined} onClick={()=>insert(key)}>{key==='⌫'?<Delete size={19}/>:key}</button>)}
      </div>
      <p className="money-calc-hint">O resultado é arredondado para centavos. Enter aplica o valor; Esc cancela.</p>
      <div className="money-calc-actions"><button type="button" onClick={onClose}>Cancelar</button><button className="apply" type="button" disabled={!valid} onClick={apply}><Check size={17}/> Usar resultado</button></div>
    </section>
  </div>,document.body);
}
