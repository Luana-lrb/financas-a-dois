# Finanças a Dois — migração para GitHub, Vercel e Supabase

Versão candidata à migração, baseada no ZIP exportado do AppDeploy. Mantém a interface e regras financeiras existentes e separa saldo sobre renda recebida de projeção sobre toda a renda prevista. Não contém dados reais, senhas ou chaves. A instalação das dependências e a validação em um Supabase/Vercel reais ainda precisam ser realizadas.

## 1. Preparar o GitHub

Crie um repositório **privado** chamado `financas-a-dois`, sem README inicial, e faça o primeiro push desta pasta (a pasta que contém `package.json`). No PowerShell:

```powershell
git init
git add .
git commit -m "Migração inicial do Finanças a Dois"
git branch -M main
git remote add origin https://github.com/Luana-lrb/financas-a-dois.git
git push -u origin main
```

Não envie o backup JSON, `.env.local`, senhas ou chaves secretas ao GitHub. O `.gitignore` evita arquivos típicos de backup e ambiente, mas revise `git status` antes de cada commit.

## 2. Configurar Supabase

1. Crie um projeto dedicado `financas-a-dois` no painel Supabase. Defina uma senha forte de banco, guardada em seu gerenciador de senhas. Selecione uma região próxima de vocês, se disponível no plano.
2. Abra SQL Editor, crie uma consulta e execute o conteúdo inteiro de `supabase/schema.sql` **uma vez** no projeto novo. O SQL cria duas tabelas, políticas de bloqueio do acesso direto e funções transacionais que só o servidor pode executar.
3. Em Authentication > Users, adicione manualmente as duas contas com os e-mails de uso e senhas individuais fortes; confirme os e-mails somente depois de conferir que pertencem a vocês. Desabilite novas inscrições públicas em Authentication > Sign In / Providers. Não crie uma segunda família com a conta do parceiro antes de autorizar seu e-mail no aplicativo.
4. Localize a URL do projeto, a chave publicável e a chave secreta do Supabase (em Project Settings > API Keys ou Connect). A chave secreta é somente para o servidor; nunca coloque em variáveis VITE_, no código ou na conversa. Se o painel oferecer apenas chaves antigas, use anon para a chave publicável e configure a chave service_role como SUPABASE_SERVICE_ROLE_KEY no servidor.

## 3. Configurar Vercel

1. New Project > Import Git Repository > selecione o repositório privado. Autorize a integração do GitHub para esse repositório quando solicitado.
2. Framework Vite, Root Directory na raiz, comando `npm run build`, output `dist`, Node.js 22.
3. Em Environment Variables configure (Production; para Preview prefira um projeto de teste separado):

| Variável | Valor |
|---|---|
| VITE_SUPABASE_URL | URL do projeto Supabase |
| VITE_SUPABASE_PUBLISHABLE_KEY | Chave publicável (ou anon) |
| SUPABASE_SECRET_KEY | Chave secreta (somente servidor) |

Se usar chave service_role antiga, use a variável SUPABASE_SERVICE_ROLE_KEY em vez de SUPABASE_SECRET_KEY. Nunca prefixe a chave secreta com VITE_.

4. Deploy. Verifique os logs de instalação e compilação. Não migre dados reais antes de validar login, gravação e permissões. O endereço será atribuído pela Vercel.

## 4. Validar antes de restaurar

`npm install`, `npm test` e `npm run build` em Node 22; use Vercel CLI (`npx vercel dev`) para executar também as funções API localmente, com variáveis locais de um projeto de teste. `npm run dev` executa somente a interface Vite. Testes automatizados incluídos cobrem cálculo de renda, migração e validação do estado; a compilação e os testes integrados exigem as dependências e a infraestrutura.

Teste preferencialmente em um projeto Supabase separado (ou com contas de teste administradas separadamente): login inválido, acesso sem sessão (401), usuário não membro não acessa outra família, registro simultâneo em duas sessões retorna 409 e não perde dados, adicionar parceiro e verificar que ele vê as mesmas informações, confirmar renda e verificar saldo, importar JSON fictício em família nova, e recusar segunda restauração. Não publique dados de teste no banco de produção.

## 5. Migrar os dados reais

Mantenha o site AppDeploy existente ativo. No dia da migração evitem novos lançamentos no site antigo até concluir a conferência. Baixe um backup JSON atualizado em Configurações > Preferências e backup > Baixar backup JSON. No novo site, entre como titular, crie a família nova e vá diretamente a Configurações > Preferências e backup > Selecionar backup para restaurar. Não salve configurações nem autorize o parceiro antes da restauração. O servidor aceita apenas uma restauração em família vazia, com revisão zero. A importação preserva o estado financeiro inteiro e substitui apenas os identificadores antigos de perfil; os e-mails autorizados são cadastrados de novo. Confira os registros e compare os totais com o site antigo. Se falhar, mantenha o AppDeploy como fonte oficial; não apague os dados antigos.

Em seguida autorize o e-mail do segundo integrante em Nosso casal. Ele entra com sua própria conta criada no Supabase. A interface e o banco usam os mesmos dados familiares; gravações são protegidas por revisão otimista. Utilize Atualizar para buscar alterações feitas na outra sessão. Não é uma sincronização em tempo real automática.

## 6. Futuras melhorias

Conecte o repositório ao Codex, trabalhe em uma branch, execute os testes e revise as mudanças. Ao mesclar na main, a integração GitHub/Vercel publica a versão. Use Preview com ambiente de teste para mudanças de risco. O plano gratuito tem limites de uso; acompanhe o painel. Mantenha backups JSON periódicos fora do repositório.

## 7. Acesso dos integrantes e recuperação de senha

### Verificar o segundo integrante sem alterar os dados

1. Confirme que a URL pública do Supabase na Vercel pertence ao mesmo projeto em que as duas contas aparecem em **Authentication → Users**. Verifique o endereço exato, confirmação do e-mail, eventual bloqueio e os horários das tentativas em **Authentication → Logs**. Consulte os códigos de erro sem copiar tokens, links, senhas ou dados pessoais para tickets.
2. A autorização em **Nosso casal** não cria credenciais. Cada pessoa usa seu e-mail e sua própria senha. Uma falha de credenciais acontece antes da consulta da família. Se necessário, use **Esqueci minha senha**. Não exclua, recrie ou troque o identificador de uma conta existente.
3. Se o login funcionar e o ambiente não aparecer, confira com o titular o endereço autorizado e use **Verificar convite novamente**. Um retorno vazio de `GET /api/family` indica que não foi encontrado vínculo para a sessão. Um 401 exige nova autenticação. Um 403 indica acesso negado. Uma falha de rede ou servidor não comprova ausência de vínculo. Não clique em **Criar minha família** para resolver o acesso de um parceiro. Não edite tabelas ou restaure backups para corrigir login.

### Configurar o Supabase antes da publicação

No projeto correto, abra **Authentication**. Confira os valores existentes antes de salvar.

1. Em **URL Configuration**, defina **Site URL** como `https://financas-a2-kl.vercel.app`. Adicione em **Redirect URLs** o endereço exato `https://financas-a2-kl.vercel.app/reset-password`. Preserve outras entradas legítimas. Evite curingas em produção. O cliente usa a origem atual acrescida de `/reset-password`. Para desenvolvimento, use outro projeto com `http://localhost:5173/reset-password` ou o endereço exato do servidor de teste. Não aponte previews para dados reais. Consulte [URLs de redirecionamento](https://supabase.com/docs/guides/auth/redirect-urls).
2. Em **Sign In / Providers**, habilite o provedor **Email** com senha. Mantenha **Allow new users to sign up** e **Allow anonymous sign-ins** desativados. Mantenha a confirmação de e-mail e as proteções já configuradas. Verifique a política de senha, o prazo de validade do código de e-mail e os limites de envio. A interface exige pelo menos oito caracteres, não aceita apenas espaços e pede confirmação idêntica. Configure no servidor pelo menos esse mínimo se disponível, sem reduzir exigências mais fortes. O servidor pode recusar senhas adicionais. Veja [segurança de senhas](https://supabase.com/docs/guides/auth/password-security).
3. Em **Emails → Templates → Reset Password**, confira se o botão abre a URL de confirmação e se o template não aponta para o site antigo. O padrão abaixo funciona com o fluxo implícito do cliente. O Supabase valida o link e redireciona à rota autorizada.

   ```html
   <h2>Redefinir senha do Finanças a Dois</h2>
   <p><a href="{{ .ConfirmationURL }}">Escolher nova senha</a></p>
   <p>Se você não solicitou a troca, ignore este e-mail.</p>
   ```

   Se um filtro de e-mail consumir o link antes de a pessoa abri-lo, uma alternativa para os pedidos feitos pelo app é usar `href="{{ .RedirectTo }}#token_hash={{ .TokenHash }}"`. A página valida esse código com `verifyOtp` do tipo `recovery`. Teste em ambiente separado, inclusive se houver envios pelo painel sem RedirectTo. Desative rastreamento de cliques no provedor. Nunca compartilhe o link ou o fragmento. Consulte [templates oficiais](https://supabase.com/docs/guides/auth/auth-email-templates).
4. Em **Rate Limits** e **Emails → SMTP Settings**, confira a entrega. O [SMTP padrão](https://supabase.com/docs/guides/auth/auth-smtp) é para testes e restringe os destinatários aos membros da equipe da organização Supabase. Estar em **Users** e no casal não basta. Os [limites documentados](https://supabase.com/docs/guides/auth/rate-limits) incluem dois e-mails por hora por projeto no serviço embutido e, por padrão, 60 segundos entre pedidos de recuperação do mesmo usuário. Confira os limites atuais no painel. A mensagem neutra da tela não comprova entrega.
5. Para enviar a destinatários fora da equipe, configure SMTP próprio. Não conceda permissões administrativas ao parceiro para contornar a restrição. Prefira um serviço existente ou uma cota gratuita que aceite os dois destinatários. Confira domínio, remetente verificado, limites e custos antes de ativar. Em **SMTP Settings**, habilite SMTP personalizado, informe remetente, nome, host, porta, usuário e senha fornecidos pelo serviço. Configure SPF e DKIM conforme as instruções dele. Guarde credenciais somente no painel do provedor e no Supabase. Não coloque segredos na Vercel com prefixo VITE_, no Git ou no navegador. Não contrate plano pago sem autorização.

### Validar com contas fictícias e projeto isolado

- Use Node 22, `npm test` e `npm run build`. Para testar as funções, use `npx vercel dev` ou Preview com variáveis de teste. Verifique os dois integrantes e registre apenas IDs fictícios, vínculo e revisão para comparar antes e depois.
- Teste Enter, olho, espaços no endereço, senha incorreta, envio repetido e a resposta neutra de recuperação. Abra o e-mail em uma aba com e sem sessão normal. A rota deve mostrar a conta recuperada, nunca o dashboard. Atualize a aba e confirme que a recuperação continua. O formulário usa uma sessão separada por aba, com prazo local de 15 minutos após validação. O prazo do link no e-mail é definido pelo Supabase.
- Confira link expirado, usado, acesso direto sem link, confirmação divergente e senha fraca. Após salvar, confira o retorno ao login, a recusa da senha antiga e a entrada com a nova. A sessão de recuperação deve ser encerrada. Verifique o [fluxo oficial de recuperação](https://supabase.com/docs/reference/javascript/auth-resetpasswordforemail).
- Em **Configurações → Minha conta e segurança**, teste cancelar, senha atual inválida e troca correta. A reautenticação usa um cliente temporário em memória. Confira o acesso do outro integrante e a mesma família, identificadores, revisão e totais. Não faça esses testes de alteração de senha nas contas reais.
