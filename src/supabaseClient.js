import {createClient} from '@supabase/supabase-js';
const url=import.meta.env.VITE_SUPABASE_URL;
const key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const client=url&&key?createClient(url,key):null;
function configured(){if(!client)throw Error('Configure VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY.');return client;}
export const auth={
 async getUser(){const c=configured();const {data,error}=await c.auth.getSession();if(error)throw error;if(!data.session)return null;const r=await c.auth.getUser();if(r.error)throw r.error;const u=r.data.user;return {userId:u.id,email:u.email,name:u.user_metadata?.full_name||u.user_metadata?.name||''};},
 async signIn(email,password){const {error}=await configured().auth.signInWithPassword({email:email.trim(),password});if(error)throw Error('E-mail ou senha inválidos, ou conta ainda não autorizada.');},
 async signOut(){const {error}=await configured().auth.signOut({scope:'local'});if(error)throw error;},
};
async function call(method,path,body){const {data,error}=await configured().auth.getSession();if(error||!data.session)throw Error('Sessão expirada. Entre novamente.');const response=await fetch(path,{method,headers:{Authorization:'Bearer '+data.session.access_token,'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)}),cache:'no-store'});const result=await response.json().catch(()=>({error:'Resposta inválida do servidor.'}));if(!response.ok)throw Object.assign(Error(result.error||'Não foi possível concluir a operação.'),{response:{data:result,status:response.status}});return {data:result};}
export const api={get:p=>call('GET',p),post:(p,b)=>call('POST',p,b),put:(p,b)=>call('PUT',p,b)};
