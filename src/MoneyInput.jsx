
import React, { useState } from 'react';
import { Calculator } from 'lucide-react';
import { MoneyCalculator } from './MoneyCalculator';

const numberFormat = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
export function formatMoneyNumber(value) {
  return numberFormat.format((Number(value) || 0) / 100);
}
export function parseMoneyInput(text, allowNegative = false) {
  const raw = String(text).replace(/R\$|\s/g, '');
  if (raw === '' || (allowNegative && raw === '-')) return 0;
  if (!/^-?[0-9.,]+$/.test(raw) || (!allowNegative && raw.startsWith('-'))) return null;
  const negative = raw.startsWith('-');
  let digits = raw.replace(/^-/, '');
  let whole = '', fraction = '';
  if (digits.includes(',')) {
    if (!/^([0-9]+|[0-9]{1,3}(\.[0-9]{3})+)?(,[0-9]{0,2})$/.test(digits)) return null;
    const parts = digits.split(',');
    whole = parts[0].replace(/\./g, '');
    fraction = parts[1] || '';
  } else if (digits.includes('.')) {
    if (/^\d{1,3}(\.\d{3})+$/.test(digits)) {
      whole = digits.replace(/\./g, '');
    } else if (/^\d*\.\d{0,2}$/.test(digits)) {
      [whole, fraction] = digits.split('.');
    } else return null;
  } else whole = digits;
  const result = (Number(whole || 0) * 100 + Number((fraction || '').padEnd(2, '0'))) * (negative ? -1 : 1);
  if (!Number.isSafeInteger(result) || Math.abs(result) > 100000000000) return null;
  return result;
}

export function MoneyInput({ value = 0, onChange, allowNegative = false, required = false, label, ...props }) {
  const [draft, setDraft] = useState(null);
  const [invalid, setInvalid] = useState(false);
  const [calculator,setCalculator]=useState(false);
  const [dark,setDark]=useState(false);
  const formatted = formatMoneyNumber(value);
  const shown = draft === null ? formatted : draft;
  return (
    <div className={'money-control' + (invalid ? ' money-invalid' : '')}>
      <span className="money-prefix" aria-hidden="true">R$</span>
      <input
        {...props}
        type="text"
        inputMode={allowNegative ? 'text' : 'decimal'}
        autoComplete="off"
        aria-label={label}
        aria-invalid={invalid || undefined}
        required={required}
        placeholder={draft===null?'0,00':''}
        value={shown}
        onFocus={e => {
          setDraft(value ? formatted : '');
          setInvalid(false);
          if(value) e.currentTarget.select();
        }}
        onChange={e => {
          const next = e.target.value.replace(/R\$|\s/g, '').replace(/^(-?)0+(?=\d)/,'$1');
          const parsed = parseMoneyInput(next, allowNegative);
          if (parsed === null) {
            setInvalid(true);
            return;
          }
          setInvalid(false);
          setDraft(next);
          onChange(parsed);
        }}
        onBlur={() => { setDraft(null); setInvalid(false); }}
      />
      <button type="button" className="money-calc-trigger" aria-label={'Abrir calculadora'+(label?' — '+label:'')} title="Calcular valor" disabled={props.disabled||props.readOnly} onClick={e=>{e.preventDefault();e.stopPropagation();setDraft(null);setDark(!!e.currentTarget.closest('.shell.dark'));setCalculator(true);}}><Calculator size={18}/></button>
      {calculator&&<MoneyCalculator value={value} label={label} allowNegative={allowNegative} dark={dark} onClose={()=>setCalculator(false)} onApply={n=>{setDraft(null);setInvalid(false);onChange(n);setCalculator(false);}}/>}
    </div>
  );
}

/* Keep the raw editing value independent from the numeric parent state.
   Deleting all digits must not cause a controlled zero to reappear. */
export function NumberInput({value,onChange,...props}) {
  const [draft,setDraft]=useState(null);
  return <input
    {...props}
    type="number"
    value={draft===null?(value??''):draft}
    onFocus={()=>{setDraft(value===0||value==='0'?'':String(value??''));}}
    onChange={e=>{
      const next=e.target.value.replace(/^(-?)0+(?=\d)/,'$1');
      setDraft(next);
      onChange(next);
    }}
    onBlur={()=>setDraft(null)}
  />;
}
