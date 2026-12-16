import {AuthFailure, checked, invalidLink, validatePassword} from './authFlow.js'

const key = 'fd-recovery'
const marker = key + '-verified'
export function recoveryFlow(create, storage, url, clearUrl) {
  function clear() {
    for (const suffix of ['', '-user', '-code-verifier', '-verified']) storage.removeItem(key + suffix)
  }
  const fragment = new URLSearchParams(url.hash.slice(1))
  const fresh = !!(url.hash || url.search)
  if (fresh) clear()
  const token = fragment.get('token_hash')
  const implicit = fragment.get('type') === 'recovery' && !!fragment.get('access_token')
  const client = create({storageKey:key, storage, autoRefreshToken:false, detectSessionInUrl:implicit && !token})
  let proof
  // O callback só registra o evento. Chamadas assíncronas ao Auth ficam fora do lock do SDK.
  const event = new Promise(resolve => {
    client.onAuthStateChange((name,session) => {
      if (name === 'PASSWORD_RECOVERY') resolve(session?.user?.id)
    })
  })

  async function verify(id) {
    if (!id) throw Error(invalidLink)
    const {user} = await checked('link', () => client.getUser())
    if (user?.id !== id) throw Error(invalidLink)
    return user
  }
  async function start() {
    try {
      if (fresh) {
        if (token) {
          clearUrl()
          await checked('link', () => client.verifyOtp({token_hash:token,type:'recovery'}))
        } else if (implicit) {
          await checked('link', () => client.initialize())
        } else throw Error(invalidLink)
        let timer
        try {
          const id = await Promise.race([event,new Promise(resolve => { timer=setTimeout(resolve,5000) })])
          proof = {id,until:Date.now()+15*60*1000}
        } finally { clearTimeout(timer) }
      } else {
        proof = JSON.parse(storage.getItem(marker) || 'null')
      }
      if (!proof?.id || !(proof.until > Date.now())) throw Error(invalidLink)
      const user = await verify(proof.id)
      storage.setItem(marker,JSON.stringify(proof))
      return user.email
    } catch (error) {
      clear()
      proof = null
      throw error instanceof AuthFailure ? error : Error(invalidLink)
    } finally { if (fresh) clearUrl() }
  }
  async function close() {
    proof = null
    try { await client.signOut({scope:'local'}) } catch { /* Limpeza local mesmo sem rede. */ }
    finally { clear() }
  }
  const ready = start()
  return {ready, close, async reset(password,confirmation) {
    validatePassword(password,confirmation)
    if (!proof || proof.until <= Date.now() || !storage.getItem(marker)) throw Error(invalidLink)
    await verify(proof.id)
    await checked('update', () => client.updateUser({password}))
    await close()
  }}
}
