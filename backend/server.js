import {createClient} from '@supabase/supabase-js';
import {norm,emailOk,empty,validState,migrateJoint,validatePurchases} from './rules.js';
const response=(res,status,value)=>res.status(status).json(value);
const fail=(res,status,error)=>response(res,status,{error});
const view=(f,email)=>({state:migrateJoint(structuredClone(f.state)),revision:f.revision,partnerEmail:f.partner_email,owner:f.owner_email===email});
function admin(){const url=process.env.SUPABASE_URL||process.env.VITE_SUPABASE_URL;const key=process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY;if(!url||!key)throw Error('Missing server configuration');return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});}
async function family(db,email){const m=await db.from('fd_memberships').select('family_id').eq('email',email).maybeSingle();if(m.error)throw m.error;if(!m.data)return null;const f=await db.from('fd_families').select('*').eq('id',m.data.family_id).maybeSingle();if(f.error)throw f.error;return f.data&&(f.data.owner_email===email||f.data.partner_email===email)?f.data:null;}
async function update(db,f,patch){const r=await db.from('fd_families').update({...patch,revision:f.revision+1}).eq('id',f.id).eq('revision',f.revision).select('*').maybeSingle();if(r.error)throw r.error;return r.data;}
function body(req){return typeof req.body==='string'?JSON.parse(req.body):req.body||{};}
export function route(kind){return async(req,res)=>{
 res.setHeader('Cache-Control','private, no-store');res.setHeader('X-Content-Type-Options','nosniff');
 try{
  const token=String(req.headers.authorization||'').match(/^Bearer (\S+)$/i)?.[1];if(!token)return fail(res,401,'Entre na sua conta.');
  const db=admin();const auth=await db.auth.getUser(token);const u=auth.data?.user;const email=norm(u?.email||'');if(auth.error||!u||!u.email_confirmed_at||!emailOk(email))return fail(res,401,'Conta não autorizada ou sessão expirada.');
  let f=await family(db,email);
  if(kind==='family'&&req.method==='GET')return response(res,200,f?view(f,email):null);
  if(kind==='family'&&req.method==='POST'){
    if(f)return response(res,200,view(f,email));
    const s=empty();s.config.names=[u.user_metadata?.full_name||u.user_metadata?.name||email.split('@')[0],'Parceiro(a)'];s.profiles=[{userId:u.id},null];
    const r=await db.rpc('fd_create_family',{p_id:u.id,p_email:email,p_state:s});if(r.error){f=await family(db,email);if(!f)throw r.error;}else f=await family(db,email);
    if(!f)return fail(res,409,'Não foi possível criar a família.');return response(res,200,view(f,email));
  }
  if(!f)return fail(res,403,'Acesso não autorizado.');
  if(kind==='family'&&req.method==='PUT'){
    const b=body(req);if(!validState(b.state)||!Number.isInteger(b.revision))return fail(res,400,'Dados inválidos ou limite de armazenamento atingido.');if(b.revision!==f.revision)return fail(res,409,'Outra pessoa alterou os dados. Atualize antes de salvar novamente.');
    const next=migrateJoint(b.state);const violation=validatePurchases(migrateJoint(structuredClone(f.state)),next);if(violation)return fail(res,400,violation);
    const saved=await update(db,f,{state:next});return saved?response(res,200,view(saved,email)):fail(res,409,'Alteração simultânea. Atualize a página.');
  }
  if(kind==='partner'&&req.method==='POST'){
    if(f.owner_email!==email)return fail(res,403,'Somente o criador pode autorizar o segundo integrante.');const partner=norm(body(req).email||'');if(!emailOk(partner)||partner===email)return fail(res,400,'Informe outro e-mail válido.');if(f.partner_email===partner)return response(res,200,view(f,email));if(f.partner_email)return fail(res,409,'Já existe um parceiro autorizado.');
    const r=await db.rpc('fd_add_partner',{p_id:f.id,p_owner_email:email,p_partner_email:partner,p_revision:f.revision});if(r.error?.code==='23505')return fail(res,409,'Este e-mail já pertence a um grupo.');if(r.error)throw r.error;if(!r.data)return fail(res,409,'Alteração simultânea. Atualize a página.');return response(res,200,view(await family(db,email),email));
  }
  if(kind==='restore'&&req.method==='POST'){
    if(f.owner_email!==email)return fail(res,403,'Somente o titular pode restaurar.');const b=body(req);if(b.revision!==f.revision)return fail(res,409,'Atualize a página.');
    if(f.restored||f.revision!==0||f.partner_email||['entries','cards','fixed','accounts','investments','goals','incomeSources'].some(k=>f.state[k]?.length))return fail(res,409,'Importação permitida somente em família nova, sem alterações ou parceiro autorizado.');
    if(!validState(b.state))return fail(res,400,'Backup inválido ou incompatível.');const next=migrateJoint(b.state);next.profiles=[{userId:u.id},null];
    const saved=await update(db,f,{state:next,restored:true});return saved?response(res,200,view(saved,email)):fail(res,409,'Alteração simultânea.');
  }
  return fail(res,405,'Método não permitido.');
 }catch(e){console.error('FD server error:',e?.code||e?.name||'unknown');return fail(res,500,'Não foi possível concluir a operação. Verifique a configuração ou tente novamente.');}
};}
