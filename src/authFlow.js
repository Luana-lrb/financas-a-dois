export const expired = 'Sessão expirada. Entre novamente.'
export const invalidLink = 'Link inválido, expirado ou já utilizado. Solicite um novo link.'
export const sent = 'Se o e-mail estiver cadastrado, enviaremos um link de recuperação. Confira também o spam.'
const network = 'Falha de conexão. Confira sua internet e tente novamente.'
const limited = 'Muitas tentativas. Aguarde alguns minutos antes de tentar novamente.'
const credentials = 'E-mail ou senha incorretos. Confira os dados ou recupere sua senha.'

export function authMessage(error, action) {
  const { code, status, name } = error || {}
  if (status === 429 || code?.startsWith('over_')) return limited
  if (name === 'TypeError' || status === 0 || (name === 'AuthRetryableFetchError' && !status)) return network
  if (action === 'send') return 'Não foi possível enviar o link. Tente mais tarde ou peça a verificação do serviço de e-mail.'
  if (name === 'AuthRetryableFetchError' || status >= 500) return network
  if (action === 'link' || ['otp_expired','flow_state_expired','flow_state_not_found'].includes(code)) return invalidLink
  if (code === 'weak_password') return 'Senha fraca. Use uma senha mais longa com letras, números e símbolos.'
  if (code === 'same_password') return 'Escolha uma senha diferente da atual.'
  if (code === 'email_not_confirmed' || error?.message === 'Email not confirmed')
    return 'Verifique se o e-mail foi confirmado. Confira sua caixa de entrada ou fale com o responsável.'
  if (code === 'user_banned' || error?.message === 'User is banned')
    return 'Acesso bloqueado. Fale com o responsável pela conta.'
  // Algumas respostas antigas chegam ao SDK sem o código estruturado.
  if (['invalid_credentials','user_not_found','invalid_password','current_password_invalid'].includes(code)
    || (!code && status === 400 && ['login','current'].includes(action)))
    return action === 'current' ? 'Senha atual incorreta.' : credentials
  if (status === 401 || name === 'AuthSessionMissingError' || ['session_not_found','session_expired','bad_jwt','refresh_token_not_found','refresh_token_already_used','reauthentication_needed'].includes(code)) return expired
  return 'Não foi possível concluir a autenticação. Tente novamente mais tarde.'
}

export class AuthFailure extends Error {}

export async function checked(action, request) {
  try {
    const { data, error } = await request()
    if (error) throw error
    return data
  } catch (error) {
    if (action === 'send' && ['user_not_found','email_not_confirmed','user_banned','email_address_not_authorized'].includes(error.code)) return
    throw new AuthFailure(authMessage(error, action))
  }
}

export function validatePassword(password, confirmation) {
  if (Array.from(password).length < 8 || !password.trim()) throw Error('Use pelo menos 8 caracteres e não use apenas espaços.')
  if (password !== confirmation) throw Error('As senhas não coincidem.')
}

export function accountMethods(client, temporary) {
  return {
    signIn(email,password) {
      return checked('login', () => client.signInWithPassword({email:email.trim(),password}))
    },
    async sendLink(email,origin) {
      await checked('send', () => client.resetPasswordForEmail(email.trim(),{redirectTo:origin+'/reset-password'}))
      return sent
    },
    async change(user,current,password,confirmation) {
      validatePassword(password,confirmation)
      const {user:active} = await checked('session', () => client.getUser())
      if (!active?.id || active.id !== user.userId || active.email !== user.email) throw Error(expired)
      // A reautenticação não pode trocar a conta da aplicação nem publicar eventos em outras abas.
      const isolated = temporary()
      const verified = await checked('current', () => isolated.signInWithPassword({email:active.email,password:current}))
      try {
        if (verified.user?.id !== active.id || verified.session?.user?.id !== active.id) throw Error(expired)
        await checked('current', () => isolated.updateUser({password,current_password:current}))
      } finally {
        await isolated.signOut({scope:'local'}).catch(() => {})
      }
    }
  }
}

export function familyError(status) {
  if (status === 401) return expired
  if (status === 403) return 'Login confirmado, mas o acesso à família não foi autorizado. Confira o e-mail do convite com o titular.'
  return 'Login confirmado. Não foi possível consultar o ambiente do casal. Tente novamente.'
}
