import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {accountMethods, authMessage, familyError, expired, invalidLink, sent} from '../src/authFlow.js'
import {recoveryFlow} from '../src/recovery.js'
import {readFileSync} from 'node:fs'

const user = {id:'partner',email:'partner@example.invalid'}
const account = {userId:user.id,email:user.email}
const ok = data => ({data,error:null})
const fail = code => ({error:{code,message:'privado'}})
const secret = randomUUID()

test('login limpa apenas o e-mail e mantém espaços na senha', async()=>{
  let payload
  const methods = accountMethods({signInWithPassword:input=>{payload=input;return ok({user})}})
  await methods.signIn(' '+user.email+' ', ' '+secret+' ')
  assert.equal(payload.email,user.email)
  assert.ok(payload.password===' '+secret+' ')
})

test('recuperação usa URL de produção e resposta neutra para contas desconhecidas', async()=>{
  const origin='https://financas-a2-kl.vercel.app'
  for (const result of [ok({}),fail('user_not_found'),fail('email_address_not_authorized'),fail('user_banned')]) {
    const methods=accountMethods({resetPasswordForEmail(email,options){
      assert.equal(email,user.email)
      assert.equal(options.redirectTo,origin+'/reset-password')
      return result
    }})
    assert.equal(await methods.sendLink(' '+user.email,origin),sent)
  }
  for (const [error,expected] of [[{status:429},/tentativas/],[{status:500},/enviar/]]) {
    await assert.rejects(accountMethods({resetPasswordForEmail:()=>({error})}).sendLink(user.email,origin),expected)
  }
})

test('mensagens distinguem falhas de autenticação, rede e vínculo sem expor o erro bruto',()=>{
  for (const [code,expected] of Object.entries({
    user_banned:/bloqueado/,email_not_confirmed:/confirmado/,invalid_credentials:/incorretos/,
    session_expired:/expirada/,weak_password:/fraca/,otp_expired:/Link/,over_request_rate_limit:/tentativas/
  })) assert.match(authMessage({code}),expected)
  assert.match(authMessage(new TypeError('privado')),/conexão/)
  assert.match(authMessage({status:400},'login'),/incorretos/)
  assert.match(authMessage({status:400},'current'),/atual incorreta/)
  assert.doesNotMatch(authMessage({message:'privado'}),/privado/)
  assert.equal(familyError(401),expired)
  assert.match(familyError(403),/família/)
  assert.match(familyError(500),/consultar/)
})

test('alteração reautentica apenas o integrante ativo e não envia dados familiares',async()=>{
  const calls=[]
  const client={getUser:()=>ok({user})}
  const temp={
    signInWithPassword(input){
      calls.push('reauth')
      assert.equal(input.email,user.email)
      return ok({user,session:{user}})
    },
    updateUser(input){
      calls.push('update')
      assert.deepEqual(Object.keys(input).sort(),['current_password','password'])
      assert.ok(input.password===secret)
      return ok({user})
    },
    async signOut({scope}){calls.push(scope)}
  }
  const methods = accountMethods(client,()=>temp)
  const current=randomUUID()
  await methods.change(account,current,secret,secret)
  assert.deepEqual(calls,['reauth','update','local'])
  calls.length=0
  await assert.rejects(methods.change(account,current,secret,''),/coincidem/)
  await assert.rejects(methods.change(account,current,'',''),/8 caracteres/)
  await assert.rejects(methods.change({...account,userId:'owner'},current,secret,secret),/expirada/)
  temp.signInWithPassword=()=>fail('invalid_credentials')
  await assert.rejects(methods.change(account,current,secret,secret),/atual incorreta/)
  temp.signInWithPassword=()=>ok({user:{id:'owner'},session:{user}})
  await assert.rejects(methods.change(account,current,secret,secret),/expirada/)
  assert.deepEqual(calls,['local'])
})

function fixture() {
  const map = new Map()
  const storage={setItem:(k,v)=>map.set(k,v),getItem:k=>map.get(k),removeItem:k=>map.delete(k)}
  const calls=[]
  let emit
  const client={
    onAuthStateChange(cb){emit=cb},
    initialize(){emit('PASSWORD_RECOVERY',{user});return ok({})},
    verifyOtp(){return this.initialize()},
    getUser(){calls.push('verify');return ok({user})},
    updateUser(){calls.push('update');return ok({user})},
    signOut({scope}){calls.push(scope);return ok({})}
  }
  const open=(hash='')=>recoveryFlow(()=>client,storage,new URL('https://example.invalid/reset-password'+hash),()=>{})
  return {client,calls,open,map,storage}
}

test('PASSWORD_RECOVERY sobrevive ao refresh e encerra a sessão local após salvar',async()=>{
  const {open,calls,map}=fixture()
  assert.equal(await open('#type=recovery&access_token=simulado').ready,user.email)
  const flow=open()
  assert.equal(await flow.ready,user.email)
  await flow.reset(secret,secret)
  assert.deepEqual(calls,['verify','verify','verify','update','local'])
  assert.equal(map.size,0)
  await assert.rejects(open().ready,{message:invalidLink})
})

test('acesso direto, links expirados, sessão comum ou identidade trocada não permitem atualização',async()=>{
  const {open,calls,client}=fixture()
  await assert.rejects(open().ready,{message:invalidLink})
  const flow=open('#token_hash=simulado')
  await flow.ready
  client.getUser=()=>ok({user:{id:'owner'}})
  await assert.rejects(flow.reset(secret,secret),{message:invalidLink})
  await assert.rejects(open('#error_code=otp_expired').ready,{message:invalidLink})
  client.verifyOtp=()=>fail('otp_expired')
  await assert.rejects(open('#token_hash=usado').ready,{message:invalidLink})
  assert.ok(!calls.includes('update'))
})

test('rewrite de recuperação é específico e não captura a API',()=>{
  const config=JSON.parse(readFileSync(new URL('../vercel.json',import.meta.url)))
  assert.deepEqual(config.rewrites,[{source:'/reset-password',destination:'/index.html'}])
})

test('SDK do Supabase valida o código e troca a senha sem acessar a API financeira', async()=>{
  const {createClient}=await import('@supabase/supabase-js')
  const {storage}=fixture()
  const calls=[]
  const api = async (url,options)=>{
    const path = new URL(url).pathname
    calls.push(options.method+' '+path)
    if (path==='/auth/v1/verify') {
      assert.equal(JSON.parse(options.body).type,'recovery')
      return Response.json({access_token:randomUUID(),refresh_token:randomUUID(),expires_in:3600,token_type:'bearer',user})
    }
    if (path==='/auth/v1/user') return Response.json(user)
    if (path==='/auth/v1/logout') return new Response(null,{status:204})
    throw Error('Requisição inesperada')
  }
  const make = auth=>createClient('https://example.invalid','teste',{auth,global:{fetch:api}}).auth
  const flow = recoveryFlow(make,storage,new URL('https://example.invalid/reset-password#token_hash=teste'),()=>{})
  assert.equal(await flow.ready,user.email)
  await flow.reset(secret,secret)
  assert.deepEqual(calls,['POST /auth/v1/verify','GET /auth/v1/user','GET /auth/v1/user','PUT /auth/v1/user','POST /auth/v1/logout'])
})
