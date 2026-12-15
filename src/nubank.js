
export function parseCSV(text, delimiter) {
  const rows=[];let row=[],field='',quoted=false;
  text=text.replace(/^\uFEFF/,'');
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(c==='"'){
      if(quoted&&text[i+1]==='"'){field+='"';i++;}
      else if(quoted||field==='')quoted=!quoted;
      else field+=c;
    }else if(c===delimiter&&!quoted){row.push(field);field='';}
    else if((c==='\n'||c==='\r')&&!quoted){
      if(c==='\r'&&text[i+1]==='\n')i++;
      row.push(field);if(row.some(v=>v.trim()))rows.push(row);
      row=[];field='';
    }else field+=c;
  }
  if(quoted)throw Error('CSV com aspas não fechadas.');
  row.push(field);if(row.some(v=>v.trim()))rows.push(row);
  return rows;
}
export const normalize=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
export function parseAmount(value){
  let s=String(value).replace(/R\$|\s/g,'').replace(/−/g,'-');
  if(s.includes(',')){
    if(!/^-?(?:\d+|\d{1,3}(?:\.\d{3})+),\d{1,2}$/.test(s))return null;
    s=s.replace(/\./g,'').replace(',','.');
  }
  if(!/^-?\d+(?:\.\d{1,2})?$/.test(s))return null;
  const n=Math.round(Number(s)*100);
  return Number.isSafeInteger(n)&&Math.abs(n)<=100000000000?n:null;
}
export function parseDate(value){
  const s=value.trim();
  let iso=s;
  const br=s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if(br)iso=br[3]+'-'+br[2]+'-'+br[1];
  if(!/^\d{4}-\d{2}-\d{2}$/.test(iso))return '';
  const d=new Date(iso+'T12:00:00Z');
  return !isNaN(d.getTime())&&d.toISOString().slice(0,10)===iso?iso:'';
}
export function parseNubank(text){
  let table,columns;
  for(const sep of [',',';','\t']){
    const attempt=parseCSV(text,sep),header=(attempt[0]||[]).map(normalize);
    const date=header.findIndex(x=>['date','data'].includes(x));
    const title=header.findIndex(x=>['title','titulo','descricao','description'].includes(x));
    const amount=header.findIndex(x=>['amount','valor','value'].includes(x));
    if(date>=0&&title>=0&&amount>=0){table=attempt;columns={date,title,amount};break;}
  }
  if(!table)throw Error('Formato não reconhecido. Use o CSV da fatura do cartão Nubank com as colunas date, title e amount.');
  if(table.length>501)throw Error('Importe até 500 linhas por vez.');
  const counts=new Map(),rows=[];
  for(let i=1;i<table.length;i++){
    const line=table[i],date=parseDate(line[columns.date]||''),title=(line[columns.title]||'').trim(),amount=parseAmount(line[columns.amount]||'');
    if(line.length!==(table[0]||[]).length||!date||!title||amount===null||amount===0){
      rows.push({key:'invalid-'+i,title:title||'Linha '+(i+1),date:date||'',amount:amount||0,invalid:true,reason:'Linha inválida ou valor zero',part:1,totalParts:1});continue;
    }
    const match=title.match(/\s*[-–—:]?\s*parcela\s+(\d+)\s*(?:\/|de)\s*(\d+)\s*$/i);
    const validParts=match&&Number(match[1])>=1&&Number(match[2])<=120&&Number(match[1])<=Number(match[2]);
    const part=validParts?Number(match[1]):1,totalParts=validParts?Number(match[2]):1;
    const name=validParts?title.slice(0,match.index).trim().replace(/[-–—:]$/,'').trim():title;
    const payment=amount<0&&/\b(pagamento|payment)\b/.test(normalize(title));
    const rawKey=JSON.stringify([date,title,amount]);
    const ordinal=(counts.get(rawKey)||0)+1;counts.set(rawKey,ordinal);
    rows.push({key:rawKey+'#'+ordinal,title,name,date,amount:Math.abs(amount),kind:amount>0?'expense':payment?'payment':'unsupported',part,totalParts,invalid:!!match&&!validParts,reason:match&&!validParts?'Parcelamento inválido':amount<0&&!payment?'Crédito/estorno: conferir e registrar separadamente':'',ordinal});
  }
  if(!rows.length)throw Error('O CSV está vazio.');
  return rows;
}
export function suggestCategory(name,categories){
  const n=normalize(name);
  const rules=[
    [/spotify|netflix|prime video|youtube|deezer|assinatura|disney/, 'Assinaturas'],
    [/uber|99app|posto|gasolina|combustivel|estacionamento|pedagio/, 'Transporte'],
    [/ifood|restaurante|pizzaria|hamburg|lanchonete|cafe|delivery/, 'Restaurantes e delivery'],
    [/supermercado|mercado|hortifruti|atacado|padaria/, 'Alimentação'],
    [/farmacia|drogaria|hospital|clinica|dentista/, 'Saúde'],
    [/escola|curso|faculdade|livraria|auto escola|c f c/, 'Educação'],
    [/depilacao|salao|barbearia|cosmetico/, 'Beleza e cuidados pessoais'],
    [/roupa|renner|riachuelo|vestuario|calcado/, 'Roupas e acessórios'],
    [/internet|telefonia|vivo|claro|tim/, 'Tecnologia'],
  ];
  return rules.find(([re,cat])=>re.test(n)&&categories.includes(cat))?.[1]||(categories.includes('Outras despesas')?'Outras despesas':categories[0]||'Outras despesas');
}
export const importKey=(cardId,billMonth,row)=>JSON.stringify([cardId,billMonth,row.key]);
