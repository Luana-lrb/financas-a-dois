
import {parseCSV,normalize,parseAmount,parseDate,suggestCategory} from './nubank.js';
const months=['JAN','FEV','MAR','ABR','MAI','JUN','JUL','AGO','SET','OUT','NOV','DEZ'];
const pad=n=>String(n).padStart(2,'0');
export const validMonth=m=>/^\d{4}-(0[1-9]|1[0-2])$/.test(m||'');
export function installments(name){
  const m=name.match(/(?:\s*[-–—:]?\s*parcela\s+|\s*[-–—]\s*|\s+)(\d{1,3})\s*(?:\/|de)\s*(\d{1,3})\s*$/i);
  if(!m||+m[1]<1||+m[2]<+m[1]||+m[2]>120)return {name,part:1,total:1};
  return {name:name.slice(0,m.index).trim(),part:+m[1],total:+m[2]};
}
export function classify(title,amount,card){
  const n=normalize(title);
  if(card)return amount<0?(/\bpagamento\b|\bpayment\b/.test(n)?'payment':'refund'):'expense';
  if(/estorno|reembolso|devolucao/.test(n))return amount>0?'refund':'review';
  if(/valor adicionado|dinheiro adicionado/.test(n))return 'review';
  if(/rende facil|aplicacao|resgate/.test(n))return amount<0?'invest':'withdraw';
  if(/pagamento.*(cartao|fatura)|pgto.*(cartao|fatura)|pagto.*(cartao|fatura)/.test(n))return 'payment';
  if(/compra no debito|nupay|pagamento de boleto/.test(n)&&amount<0)return 'expense';
  if(/transferencia|pix/.test(n))return 'review';
  return amount>0?'income':'expense';
}
const balanceLine=n=>/^saldo|^s a l d o$/.test(normalize(n));
const row=(date,title,signed,card,bankId='')=>({...(card?installments(title):{name:title,total:1,part:1}),date,title,signed,amount:Math.abs(signed||0),kind:classify(title,signed,card),bankId,invalid:!date||signed==null||signed===0||!title});
function finalize(doc){
  const counts=new Map();
  doc.rows=doc.rows.map((r,i)=>{
    const base=JSON.stringify([r.date,normalize(r.title),r.signed,r.bankId||'']);
    const ordinal=(counts.get(base)||0)+1;counts.set(base,ordinal);
    return {...r,originalDate:r.date,ordinal,key:base+'#'+ordinal,index:i};
  });
  return doc;
}
export function parseBankCSV(text,filename,mapping){
  let table,head,idx;
  for(const sep of [',',';','\t']){
    const t=parseCSV(text,sep),h=(t[0]||[]).map(normalize);
    const find=names=>h.findIndex(x=>names.includes(x));
    const k=mapping?{date:+mapping.date,title:+mapping.title,amount:+mapping.amount,details:-1,id:-1}:{date:find(['date','data','data movimentacao']),title:find(['title','titulo','descricao','description','lancamento','historico']),amount:find(['amount','valor','value']),details:find(['detalhes']),id:find(['identificador','id','transaction id','id da transacao','n documento','numero do documento','no documento'])};
    if(k.date>=0&&k.title>=0&&k.amount>=0&&t[0].length>Math.max(k.date,k.title,k.amount)){table=t;head=h;idx=k;break;}
  }
  if(!table)throw Error('Colunas não reconhecidas. Informe os índices de Data, Descrição e Valor (começando em 0).');
  const card=idx.id<0&&head.includes('title')&&head.includes('amount')&&!mapping;
  const bb=head.includes('lancamento')&&head.includes('detalhes');
  const rows=[],totals={};let opening=null,closing=null;
  for(const l of table.slice(1)){
    const title=l[idx.title]||'',signed=parseAmount(l[idx.amount]||'');
    if(!card&&/^total de (entradas|saidas)/.test(normalize(title))){
      if(!l[idx.date]?.trim()&&signed!=null)totals[normalize(title).includes('entradas')?'incoming':'outgoing']=Math.abs(signed)
      continue
    }
    if(!card&&balanceLine(title)){if(/anterior|inicial/.test(normalize(title)))opening=signed;else closing=signed;continue;}
    const desc=[title,l[idx.details]].filter(Boolean).join(' • ');
    const bankId=(l[idx.id]||'').trim()
    const transactionId=['identificador','id','transaction id','id da transacao'].includes(head[idx.id])?bankId:''
    rows.push({...row(parseDate(l[idx.date]||''),desc,signed,card,bankId),transactionId});
  }
  const ref=filename.match(/(20\d{2}-\d{2})-\d{2}/)?.[1]||filename.match(/(?:^|\D)(0[1-9]|1[0-2])(20\d{2})(?:\D|$)/)?.slice(1).reverse().join('-')||rows.findLast(r=>r.date)?.date.slice(0,7)||'';
  return finalize({bank:card?'Nubank':bb?'Banco do Brasil':'CSV genérico',card,month:ref,rows,opening,closing,...totals});
}
const moneyPattern='[−–-]?\\s*R\\$\\s*[\\d.]+,\\d{2}';
const moneyEnd=new RegExp('('+moneyPattern+')\\s*$');
const datePt=(d,mon,y)=>y+'-'+pad(months.indexOf(mon)+1)+'-'+d;
export function statementTotals(rows){
  const result={incoming:0,outgoing:0,credits:0,debits:0}
  for(const r of rows){
    if(r.invalid)continue
    if(r.signed>0){result.credits++;result.incoming+=r.signed}
    else{result.debits++;result.outgoing-=r.signed}
  }
  return result
}

function parseNuAccount(pages){
  const rows=[],groups=[]
  const end=/([+\-−–]?\s*(?:R\$\s*)?[\d.]+,\d{2})$/
  const cents=m=>parseAmount(m[1].replace(/[–−]/g,'-').replace('+',''))
  const doc={bank:'Nubank',card:false,rows}
  let date='',group,started=false
  for(const page of pages){
    const lines=page.split('\n').map(l=>l.trim().replace(/\s+/g,' '))
    const header=lines.findIndex(l=>/valores? em r\$/i.test(l))
    for(let line of lines.slice(header+1)){
      if(/^(tem alguma|tem duvida|duvidas|extrato gerado|ouvidoria|outras informacoes|as movimentacoes|nao ha movimentacoes)/.test(normalize(line)))break
      if(!started){
        if(normalize(line)==='movimentacoes'){started=true;continue}
        const match=line.match(end)
        if(!match)continue
        const key={'saldo inicial':'opening','saldo final':'closing','saldo final do periodo':'closing','rendimento liquido':'yieldAmount','total de entradas':'incoming','total de saidas':'outgoing'}[normalize(line.slice(0,match.index))]
        if(key)doc[key]=key==='outgoing'?Math.abs(cents(match)):cents(match)
        continue
      }
      const day=line.match(/^(\d{2}) ([A-Z]{3}) (\d{4})\b/i)
      if(day){
        date=parseDate(datePt(day[1],day[2].toUpperCase(),day[3]))
        group=null
        line=line.slice(day[0].length).trim()
      }
      if(!date||!line||/^(saldo |movimentacoes|rendimento liquido|cpf |pagina )/.test(normalize(line)))continue
      const match=line.match(end)
      const total=normalize(line).match(/^total de (entradas|saidas)\b/)
      if(total){
        if(!match)throw Error('Subtotal ilegível no extrato. Confira o PDF original.')
        group={date,sign:total[1]==='entradas'?1:-1,total:Math.abs(cents(match)),sum:0}
        groups.push(group)
      }else if(group&&match&&match.index>0){
        const value=Math.abs(cents(match))
        group.sum+=value
        rows.push(row(date,line.slice(0,match.index).trim(),group.sign*value,false))
      }else if(group&&rows.length&&!match&&!/^(agencia|conta|cpf|cnpj|\d)/.test(normalize(line))){
        const last=rows.at(-1)
        last.title+=' '+line
      }
    }
  }
  if(!rows.length)throw Error('Não encontrei movimentações agrupadas no extrato Nubank.')
  for(const r of rows){
    r.title=r.title.split(/\s+(?:[•●]{2,}|Agência:|Conta:|CPF:|CNPJ:)/i)[0].trim().slice(0,250)
    r.name=r.title
    r.kind=classify(r.title,r.signed,false)
  }
  doc.month=rows.at(-1).date.slice(0,7)
  doc.mismatches=groups.filter(g=>g.sum!==g.total).map(g=>g.date)
  return finalize(doc)
}

export function parsePdfPages(pages){
  const text=pages.join('\n');
  if(!/Extrato de Poupan[çc]a/i.test(text)&&/movimenta[çc][õo]es/im.test(text)&&/total de entradas/i.test(text)&&/saldo inicial/i.test(text))return parseNuAccount(pages);
  if(/Extrato de Poupan[çc]a/i.test(text)){
    const rows=[];let opening=null,closing=null;
    const lines=text.split('\n').map(x=>x.trim()).filter(Boolean);
    const start=lines.findIndex(x=>/^Lan[çc]amentos$/i.test(x)),end=lines.findIndex(x=>/^Saldos por data-base/i.test(x));
    for(const l of lines.slice(0,start)){
      if(/^Saldo em /i.test(l))opening=parseAmount(l.match(moneyEnd)?.[1]||'');
      if(/^Saldo Atual/i.test(l))closing=parseAmount(l.match(moneyEnd)?.[1]||'');
    }
    for(let i=start+1;i<(end<0?lines.length:end);i++){
      const m=lines[i].match(/^(\d{2}\/\d{2}\/\d{4})\s+(.+)$/);
      if(m&&moneyEnd.test(m[2]))rows.push(row(parseDate(m[1]),lines[++i]||'',parseAmount(m[2].match(moneyEnd)[1]),false));
    }
    if(!rows.length)throw Error('Não foi possível extrair as movimentações da poupança.');
    return finalize({bank:'Banco do Brasil • Poupança',card:false,month:rows.at(-1).date.slice(0,7),rows,opening,closing,holder:lines[1]});
  }
  const due=text.match(/Data de vencimento:\s*(\d{2})\s+([A-Z]{3})\s+(\d{4})/i);
  if(!due)throw Error('PDF não reconhecido ou sem texto selecionável. Use o PDF original do banco.');
  const dueDate=datePt(due[1],due[2].toUpperCase(),due[3]),month=dueDate.slice(0,7);
  const summaryPage=pages.find(p=>/RESUMO DA FATURA ATUAL/i.test(p))||'';
  const get=label=>{
    const l=summaryPage.split('\n').find(x=>normalize(x.trim()).startsWith(normalize(label)));
    return l?parseAmount(l.match(moneyEnd)?.[1]||''):null;
  };
  const issued=text.match(/EMISS[ÃA]O E ENVIO\s+(\d{2})\s+([A-Z]{3})\s+(\d{4})/i);
  const issue=issued?datePt(issued[1],issued[2].toUpperCase(),issued[3]):'';
  const limitLine=pages[0].split('\n').find(x=>/Limite total do cartão/i.test(x));
  const limit=parseAmount(limitLine?.match(moneyEnd)?.[1]||'');
  const usedLine=summaryPage.split('\n').find(x=>/^Limite total\s/i.test(x.trim()));
  const used=parseAmount(usedLine?.match(new RegExp(moneyPattern))?.[0]||'');
  const nextClose=summaryPage.match(/Fechamento da próxima fatura\s+(\d{2})\s+([A-Z]{3})\s+(\d{4})/i);
  const summary={previous:get('Fatura anterior'),pays:Math.abs(get('Pagamento recebido')||0),purchases:get('Total de compras de todos os cartões'),iof:get('IOF de compras internacionais'),other:get('Outros lançamentos'),official:get('Total a pagar'),next:get('Saldo em aberto da próxima fatura'),future:get('Saldo em aberto total'),limit,used,issue,due:dueDate,nextClose:nextClose?datePt(nextClose[1],nextClose[2].toUpperCase(),nextClose[3]):''};
  const rows=[];
  for(const page of pages.filter(x=>/^TRANSAÇÕES\b/im.test(x))){
    for(const l of page.split('\n')){
      const m=l.trim().match(/^(\d{2})\s+(JAN|FEV|MAR|ABR|MAI|JUN|JUL|AGO|SET|OUT|NOV|DEZ)\s+(.+)$/);
      if(!m)continue;
      const am=m[3].match(moneyEnd);if(!am)continue;
      const desc=m[3].slice(0,am.index).replace(/^[•●·]+\s*\d{4}\s+/,'').trim();
      const year=Number(due[3])-(months.indexOf(m[2])+1>Number(month.slice(5))?1:0);
      rows.push(row(datePt(m[1],m[2],year),desc,parseAmount(am[1]),true));
    }
  }
  if(!rows.length)throw Error('Nenhuma transação localizada nas páginas de movimentações do PDF.');
  // Suggested allocation of statement payments: settle the preceding bill first,
  // then apply subsequent payments to the bill being issued. User can override.
  let previousLeft=Math.max(0,summary.previous||0);
  for(const r of rows.filter(x=>x.kind==='payment').sort((a,b)=>a.date.localeCompare(b.date))){
    r.paymentMonth=previousLeft>0&&r.amount<=previousLeft?null:month;
    r.splitReview=previousLeft>0&&r.amount>previousLeft;
    previousLeft=Math.max(0,previousLeft-r.amount);
  }
  return finalize({bank:'Nubank',card:true,month,summary,rows});
}
export const officialCalc=q=>q.previous+q.purchases+q.iof+q.other-q.pays;
export function reconciliation(doc){
  const valid=doc.rows.filter(r=>!r.invalid),net=valid.reduce((n,r)=>n+r.signed,0);
  if(doc.summary){const q=doc.summary;return {calculated:officialCalc(q),official:q.official,delta:officialCalc(q)-q.official,linesDelta:q.previous+net-q.official,net};}
  if(doc.opening!=null&&doc.closing!=null)return {calculated:doc.opening+(doc.yieldAmount||0)+net,official:doc.closing,delta:doc.opening+(doc.yieldAmount||0)+net-doc.closing,net};
  return {net};
}
export async function readDocument(file,mapping){
  if(file.size>10*1024*1024)throw Error('Arquivo acima de 10 MB.');
  const bytes=await file.arrayBuffer();
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(x=>x.toString(16).padStart(2,'0')).join('');
  let doc;
  if(/\.pdf$/i.test(file.name)){
    const {extractPages}=await import('./pdfReader');
    doc=parsePdfPages(await extractPages(bytes));
  }else{
    let text;
    try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{text=new TextDecoder('windows-1252').decode(bytes);}
    doc=parseBankCSV(text,file.name,mapping);
  }
  if(doc.rows.length>500)throw Error('Limite de 500 registros por arquivo.');
  return {...doc,hash,filename:file.name};
}
export function categoryFor(s,r){
  const n=normalize(r.name);
  const old=s.entries.find(x=>x.category&&s.categories.includes(x.category)&&normalize(x.name)===n);
  return old?.category||suggestCategory(r.name,s.categories);
}
