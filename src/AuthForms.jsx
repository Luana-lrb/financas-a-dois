import React, {useEffect, useId, useRef, useState} from 'react'
import {Eye, EyeOff, ShieldCheck} from 'lucide-react'
import {auth, afterReset} from './supabaseClient.js'
import {expired, invalidLink} from './authFlow.js'
import {Mark} from './improvements.jsx'

function useRequest() {
  const lock = useRef(false)
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  function submit(task) {
    return async e => {
      e.preventDefault()
      if (lock.current) return
      lock.current = true
      setBusy(true)
      setError('')
      try { await task() }
      catch (err) { setError(err.message) }
      finally { lock.current = false; setBusy(false) }
    }
  }
  return {busy,error,setError,submit}
}

function Secret({label,value,onChange,current=false}) {
  const [visible,show] = useState(false)
  const id = useId()
  const Icon = visible ? EyeOff : Eye
  return <div className="field">
    <label htmlFor={id}>{label}</label>
    <div className="fd-secret">
      <input id={id} required type={visible?'text':'password'} autoComplete={current?'current-password':'new-password'}
        autoCapitalize="none" spellCheck={false} value={value} onChange={e=>onChange(e.target.value)}/>
      <button className="fd-eye" type="button" aria-label={(visible?'Ocultar ':'Mostrar ')+label.toLowerCase()}
        onClick={()=>show(!visible)}><Icon size={19}/></button>
    </div>
  </div>
}

export function LoginForm({load,clear}) {
  const [email,setEmail] = useState('')
  const [password,setPassword] = useState('')
  const [forgot,setForgot] = useState(false)
  const [notice,setNotice] = useState(afterReset?'Senha atualizada. Entre com a nova senha.':'')
  const {busy,error,setError,submit} = useRequest()
  function toggle() {
    clear(); setError(''); setNotice(''); setPassword(''); setForgot(!forgot)
  }
  return <form className="fd-auth" aria-busy={busy} onSubmit={submit(async()=>{
    clear(); setNotice('')
    if (forgot) return setNotice(await auth.sendLink(email))
    await auth.signIn(email,password)
    setPassword('')
    await load()
  })}>
    {forgot && <h2>Recuperar senha</h2>}
    {notice && <div className="fd-notice" role="status">{notice}</div>}
    {error && <div className="alert" role="alert">{error}</div>}
    {!(notice && forgot) && <fieldset disabled={busy}>
      <label className="field">E-mail<input type="email" required autoComplete="username" autoCapitalize="none"
        value={email} onChange={e=>setEmail(e.target.value.trim())}/></label>
      {!forgot && <Secret label="Senha" current value={password} onChange={setPassword}/>}
      <button type="submit" className="btn primary">{forgot?(busy?'Enviando…':'Enviar link de recuperação'):(busy?'Entrando…':'Entrar')}</button>
    </fieldset>}
    <button type="button" className="fd-link" disabled={busy} onClick={toggle}>{forgot?'Voltar ao login':'Esqueci minha senha'}</button>
  </form>
}

function PasswordForm({user,onSave,onCancel}) {
  const [current,setCurrent] = useState('')
  const [password,setPassword] = useState('')
  const [confirmation,setConfirmation] = useState('')
  const {busy,error,submit} = useRequest()
  const long = Array.from(password).length >= 8 && !!password.trim()
  const match = password && password === confirmation
  return <form className="fd-auth" aria-busy={busy} onSubmit={submit(()=>onSave(password,confirmation,current))}>
    <fieldset disabled={busy}>
      {user && <Secret current label="Senha atual" value={current} onChange={setCurrent}/>}
      <Secret label="Nova senha" value={password} onChange={setPassword}/>
      <Secret label="Confirmar nova senha" value={confirmation} onChange={setConfirmation}/>
      <div className="fd-rules" aria-live="polite">
        {long?'✓':'○'} Pelo menos 8 caracteres, sem usar apenas espaços.<br/>
        {match?'✓ As senhas coincidem.':'○ Repita a mesma senha nos dois campos.'}
      </div>
      {error && <div role="alert" className="alert">{error}</div>}
      <div className="fd-actions">
        <button className="btn" type="button" onClick={onCancel}>Cancelar</button>
        <button className="btn primary" type="submit">{busy?'Salvando…':'Salvar nova senha'}</button>
      </div>
    </fieldset>
  </form>
}

export function AccountSecurity({user}) {
  const [open,setOpen] = useState(false)
  const [done,setDone] = useState(false)
  return <section className="panel fd-account">
    <div className="fd-account-row">
      <div><h2><ShieldCheck size={19}/> Minha conta e segurança</h2><span>{user.email}</span></div>
      {!open && <button type="button" className="btn" onClick={()=>{setDone(false);setOpen(true)}}>Alterar senha</button>}
    </div>
    {open && <PasswordForm user={user} onCancel={()=>setOpen(false)} onSave={async(password,confirmation,current)=>{
      await auth.change(user,current,password,confirmation)
      setOpen(false); setDone(true)
    }}/>}
    {done && <div role="status" className="fd-notice">Senha alterada. Se a sessão expirar, entre novamente com a nova senha.</div>}
  </section>
}

export function ResetPage({flow}) {
  const [email,setEmail] = useState('')
  const [error,setError] = useState('')
  const [leaving,setLeaving] = useState(false)
  useEffect(()=>{
    flow.ready.then(result=>result.error ? setError(result.error) : setEmail(result.email))
  },[flow])
  async function cancel() {
    setLeaving(true)
    await flow.close()
    location.replace('/')
  }
  return <main className="login"><section className="loginCard">
    <Mark size={64}/><h1>Redefinir senha</h1>
    {leaving ? <p>Encerrando sessão…</p> : error ? <>
      <div className="alert" role="alert">{error}</div>
      <button className="btn" onClick={cancel}>Voltar ao login</button>
    </> : email ? <>
      <p className="fd-address">{email}</p>
      <PasswordForm onCancel={cancel} onSave={async(password,confirmation)=>{
        try {
          await flow.reset(password,confirmation)
          location.replace('/?password=updated')
        } catch (e) {
          if ([expired,invalidLink].includes(e.message)) setError(invalidLink)
          else throw e
        }
      }}/>
    </> : <p role="status">Validando link de recuperação…</p>}
  </section></main>
}
