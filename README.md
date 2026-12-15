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
