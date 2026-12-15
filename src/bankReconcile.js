export function bankPosition(s,a,asOf,{monthRows,shift,monthDiff}){
  const refs=(a.balanceReviews||[]).filter(r=>r.date<=asOf&&Number.isSafeInteger(r.amount)).sort((a,b)=>a.date.localeCompare(b.date)||String(a.at).localeCompare(String(b.at)));
  const ref=refs.at(-1);
  const baseline=a.balanceFrom||s.config?.setupReference&&s.config.setupReference+'-01'||s.config?.start&&s.config.start+'-01'||'';
  const first=baseline||asOf;
  const movements=[],seen=new Set(),fingerprints=new Set(),unassigned=[];
  function add(x){
    if(x.type==='income'&&x.incomeDuplicateOf)return;
    if(!x.date||x.date>asOf||x.status!=='paid'||!Number.isSafeInteger(x.amount)||seen.has(x.id))return;
    if(!['income','expense','payment','invest','withdraw','transfer'].includes(x.type)||x.type==='expense'&&x.card)return;
    seen.add(x.id);
    const keys=[x.importFingerprint,x.nubankImportKey,...(x.linkedImports||[])].filter(Boolean);
    if(keys.some(k=>fingerprints.has(k)))return;
    keys.forEach(k=>fingerprints.add(k));
    let delta=0;
    if(x.account===a.id){
      if(['income','withdraw'].includes(x.type))delta+=x.amount;
      else delta-=x.amount;
    }
    if(x.type==='transfer'&&x.destination===a.id)delta+=x.amount;
    if(delta)movements.push({id:x.id,name:x.name,date:x.date,delta,type:x.type,generated:x.generated});
  }
  for(const x of s.entries||[])add(x);
  // A confirmed income may have been received before its forecast competence.
  for(const [key,o] of Object.entries(s.overrides||{}))if(o.status==='paid'&&!o.hidden&&/^(salary-|income-)/.test(key)){const m=key.slice(-7);if(/^\d{4}-\d{2}$/.test(m))for(const x of monthRows(s,m))if(x.generated&&x.id===key)add(x);}
  const start=[first.slice(0,7),s.config?.start,...(s.fixed||[]).map(x=>x.start),...(s.incomeSources||[]).map(x=>x.start)].filter(x=>/^\d{4}-\d{2}$/.test(x||'')).sort()[0]||asOf.slice(0,7);
  for(let i=0;i<=Math.min(600,Math.max(0,monthDiff(start,asOf.slice(0,7))));i++){
    for(const x of monthRows(s,shift(start,i)))if(x.generated)add(x);
  }
  const original=(a.balanceFrom&&asOf<a.balanceFrom?0:(a.initial||0))+movements.filter(x=>!baseline||x.date>=baseline).reduce((n,x)=>n+x.delta,0);
  const later=movements.filter(x=>!ref||x.date>ref.date);
  const current=ref?ref.amount+later.reduce((n,x)=>n+x.delta,0):original;
  return {current,original,ref,movements:movements.sort((a,b)=>b.date.localeCompare(a.date)),later,baseline};
}
