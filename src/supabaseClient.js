import {createClient} from '@supabase/supabase-js'
import {accountMethods, checked, expired, invalidLink} from './authFlow.js'
import {recoveryFlow} from './recovery.js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
const callback = new URL(location.href)
const params = new URLSearchParams(callback.hash.slice(1))
export const resetting = /^\/reset-password\/?$/.test(callback.pathname) ||
  params.get('type') === 'recovery' || params.has('error_code') || callback.searchParams.has('error_code')
export const afterReset = callback.searchParams.get('password') === 'updated'
const make = options => createClient(url,key,{auth:{flowType:'implicit',...options}}).auth
const client = url && key && !resetting ? make({detectSessionInUrl:false}) : null
function configured() {
  if (!client) throw Error('Serviço de autenticação não configurado.')
  return client
}
export function startRecovery() {
  const clean = () => history.replaceState(null,'','/reset-password')
  let flow
  try {
    if (url && key) flow = recoveryFlow(make,sessionStorage,callback,clean)
  } catch { /* Armazenamento indisponível. */ }
  if (!flow) {
    clean()
    return {ready:Promise.resolve({error:invalidLink}),close:async()=>{}}
  }
  // O link pode ser rejeitado antes da primeira montagem do React.
  return {...flow,ready:flow.ready.then(email=>({email}),e=>({error:e.message}))}
}
const methods = accountMethods(client, () => make({
  storageKey:'fd-reauth',persistSession:false,autoRefreshToken:false,detectSessionInUrl:false
}))
export const auth = {
  async getUser() {
    const c = configured()
    const {session} = await checked('session', () => c.getSession())
    if (!session) return null
    const {user:u} = await checked('session', () => c.getUser())
    if (!u) throw Error(expired)
    return {userId:u.id,email:u.email,name:u.user_metadata?.full_name||u.user_metadata?.name||''}
  },
  signIn(email,password) { configured(); return methods.signIn(email,password) },
  sendLink(email) { configured(); return methods.sendLink(email,location.origin) },
  change:methods.change,
  signOut() { return checked('session', () => configured().signOut({scope:'local'})) }
}
async function call(method,path,body){const {data,error}=await configured().getSession();if(error||!data.session)throw Error('Sessão expirada. Entre novamente.');const response=await fetch(path,{method,headers:{Authorization:'Bearer '+data.session.access_token,'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)}),cache:'no-store'});const result=await response.json().catch(()=>({error:'Resposta inválida do servidor.'}));if(!response.ok)throw Object.assign(Error(result.error||'Não foi possível concluir a operação.'),{response:{data:result,status:response.status}});return {data:result};}
export const api={get:p=>call('GET',p),post:(p,b)=>call('POST',p,b),put:(p,b)=>call('PUT',p,b)};
