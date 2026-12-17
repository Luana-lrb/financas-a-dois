
// Display-only palette; saved custom category colors remain untouched.
export const brandColors={navy:'#2C3B4D',paper:'#EEE9DF',oatmeal:'#C9C1B1',action:'#FFB162',clay:'#A35139',deep:'#1B2632',neutral:'#8B8490'};
const legacyPalette={"Casa e moradia":"#39735C","Alimentação":"#8A9A5B","Restaurantes e delivery":"#D18465","Transporte":"#527D8C","Roupas e acessórios":"#BC8498","Saúde":"#C96B6B","Educação":"#9383B5","Lazer e entretenimento":"#C6A15B","Beleza e cuidados pessoais":"#D4A0A7","Viagens":"#62A6A0","Presentes e doações":"#D9A066","Tecnologia":"#7489AC","Assinaturas":"#87788F","Salário":"#39735C","Décimo terceiro":"#54866D","Férias":"#8A9A5B","Bonificação":"#C6A15B","Trabalho extra":"#527D8C","Freelance":"#9383B5","Reembolso":"#62A6A0","Presentes recebidos":"#D9A066","Outras receitas":"#9CA3AF"};
export const palette={"Casa e moradia":"#2C3B4D","Alimentação":"#B58A4B","Restaurantes e delivery":"#A35139","Transporte":"#47678B","Roupas e acessórios":"#B67E89","Saúde":"#C37770","Educação":"#81749B","Lazer e entretenimento":"#E4A357","Beleza e cuidados pessoais":"#D2A8A4","Viagens":"#6C91AF","Presentes e doações":"#C78D60","Tecnologia":"#7583A8","Assinaturas":"#8D819B","Salário":"#2C3B4D","Décimo terceiro":"#56799B","Férias":"#C7A36F","Bonificação":"#FFB162","Trabalho extra":"#A35139","Freelance":"#81749B","Reembolso":"#7B9BAE","Presentes recebidos":"#D2A8A4","Outras receitas":"#8B8490"};
export const displayCardColor=c=>!c||['#54866d','#527d8c','#39735c','#173d32'].includes(String(c).toLowerCase())?brandColors.navy:c;
export const categoryColor=(s,name)=>{
 const custom=s?.categoryColors?.[name];
 // Previously persisted factory colors follow the new brand; other user colors remain custom.
 return custom&&String(custom).toLowerCase()!==String(legacyPalette[name]||'').toLowerCase()?custom:palette[name]||brandColors.neutral;
};
export function monthOffset(m,n){
  const d=new Date(Number(m.slice(0,4)),Number(m.slice(5,7))-1+n,1);
  return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');
}
import {incomeRecurring} from './incomeSources.js';
export const recurringIncome=incomeRecurring;
export const isInstallment=x=>x.type==='expense'&&!!x.card&&x.cardMode!=='single'&&x.cardMode!=='recurring'&&Number(x.originalParts||x.parts||1)>1;
export function installmentsByMonth(s){
  const totals={};
  for(const x of s.entries||[]){
    if(!isInstallment(x))continue;
    const count=Number(x.parts||1);
    if(!Number.isInteger(count)||count<1||count>120)continue;
    const base=Math.floor(x.amount/count);
    for(let i=0;i<count;i++){
      const m=monthOffset(x.first||x.date.slice(0,7),i);
      if(x.excludedBillMonths?.includes(m))continue;
      totals[m]=(totals[m]||0)+(x.installmentEdits?.[m]?.amount??x.installmentActuals?.[m]??(i===count-1?x.amount-base*(count-1):base));
    }
  }
  return totals;
}
export function limitInfo(s,m,totals=installmentsByMonth(s)){
  const income=recurringIncome(s,m),percent=Number(s.config.installmentLimit??10),limit=Math.floor(income*percent/100),total=totals[m]||0;
  return {m,income,limit,total,remaining:limit-total,pct:income?total/income*100:0,usage:limit?total/limit*100:total?Infinity:0};
}
export function purchasePreview(s,row){
  if(!isInstallment(row)||!row.amount||!row.first)return [];
  const before={...s,entries:s.entries.filter(x=>x.id!==row.id)};
  const after={...before,entries:[...before.entries,row]};
  const old=installmentsByMonth(before),now=installmentsByMonth(after);
  return Array.from({length:Math.min(120,Number(row.parts)||1)},(_,i)=>{
    const m=monthOffset(row.first,i);
    return {...limitInfo(after,m,now),existing:old[m]||0,added:(now[m]||0)-(old[m]||0)};
  });
}
