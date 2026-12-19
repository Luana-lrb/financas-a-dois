# Finanças a Dois

Estas instruções valem para todo o repositório. Leia o README para entender a migração. Os passos de criação do banco e restauração inicial são exclusivos de ambientes novos.

## Fluxo de trabalho

- Confira `git status -sb` e a branch atual. Preserve o trabalho existente. Crie uma branch `codex/<descricao>` para cada alteração.
- Antes de editar, acompanhe o dado desde a entrada até a persistência e os relatórios. Avalie os efeitos nos dois integrantes, meses anteriores e futuros, orçamento, cartões, conciliação, investimentos, metas e backups.
- A responsável autoriza permanentemente a publicação automática das melhorias solicitadas neste projeto, incluindo interface, funcionalidades, correções e refatorações rotineiras. Não peça nova confirmação para essas alterações.
- Revise o diff e os arquivos novos, execute os testes disponíveis e valide a compilação. Nunca publique com erros de compilação ou falhas conhecidas nos testes. Confira a base remota antes de integrar e nunca force o push.
- Solicite autorização prévia para exclusão de dados, migrações destrutivas, mudanças sensíveis de segurança, custos adicionais ou operações irreversíveis. Preserve os dados no Supabase e o acesso compartilhado do casal.

## GitHub e cotas da Vercel

- Antes de decidir sobre uma publicação, consulte o consumo, os limites, os alertas e a renovação das cotas pelo painel ou pela CLI da Vercel, quando disponíveis. Se não houver acesso, informe que o consumo é desconhecido. Nunca contrate serviços pagos, aceite cobranças adicionais ou altere o plano sem autorização explícita.
- Preserve o histórico com commits descritivos no GitHub. Agrupe pequenas mudanças relacionadas em uma única publicação. Reserve ajustes isolados de documentação para a próxima atualização da aplicação.
- Quando o consumo estiver próximo do limite, acumule as melhorias em `codex/desenvolvimento`. Confira os commits pendentes nessa branch antes de iniciar outra tarefa. Integre ali as branches locais de trabalho sem enviar cada uma separadamente.
- Antes de enviar à branch de desenvolvimento, confirme no commit de destino que `git.deploymentEnabled` em `vercel.json` desativa o deploy para o nome exato da branch. Confira também regras sobrepostas, automações do GitHub e configurações do projeto acessíveis. Branches de desenvolvimento podem gerar prévias. Se não puder garantir a supressão, preserve os commits localmente até poder enviá-los sem disparar prévias. Verifique o resultado após o envio.
- Assim que houver um conjunto consistente de melhorias e cota disponível, atualize a base remota, revise e teste o conjunto integrado e faça uma única atualização da branch de produção configurada na Vercel (atualmente `main`). Acompanhe o deploy automático até a conclusão quando houver acesso. Evite disparar uma segunda implantação manual.
- Priorize correções críticas. Quando necessário, publique a correção validada diretamente a partir da base de produção, sem aguardar o lote nem incluir trabalho pendente. Depois sincronize a branch de desenvolvimento.
- Ao final de cada tarefa, informe as validações, o envio ao GitHub (branch e commit), o estado da Vercel (prévia ou produção, quando aplicável) e o que ficou reservado para a próxima atualização.

## Arquitetura e interface

- React e Vite iniciam em `src/main.tsx`, passam por `App.tsx` e chegam a `AppMain.jsx`. Confira as telas consumidoras, especialmente `Dashboard.jsx`, `BudgetTable.jsx`, `BankBalances.jsx` e `CardsPage.jsx`, antes de mudar dados derivados.
- Preserve a identidade visual, a logo e o ícone FD de `public/resources/`, a paleta e as cores personalizadas. Reutilize `src/index.css`, `src/ui.css`, `MoneyInput.jsx` e os componentes existentes.
- Priorize uma interface compacta, moderna e intuitiva em português brasileiro. Verifique no celular e no desktop se valores em reais, tabelas, diálogos e ações ficam legíveis e acessíveis, inclusive com teclado virtual.

## Invariantes financeiros

- Toda a renda pertence ao casal. A identificação de quem recebeu ou gastou serve para classificação. Não crie mesadas, cotas ou saldos pessoais de renda.
- Calcule e persista dinheiro em centavos inteiros seguros. Converta reais apenas nas fronteiras de entrada e apresentação. Ao dividir uma compra, atribua o resto à última parcela e confira a soma.
- Em `src/incomeSources.js` e `src/finance.js`, diferencie previsão por competência de recebimento confirmado pela data efetiva até hoje. Confirme a ocorrência existente sem somar previsão e recebimento como duas receitas.
- Em `metrics`, `free` usa receitas recebidas e `projectedFree` usa receitas previstas. Ambos descontam despesas do mês e aportes e somam resgates. Mostre o saldo bancário separadamente, conforme os saldos das contas. O acumulado de `balance` inclui projeções anteriores e não comprova dinheiro em conta.
- Preserve o limite mensal padrão de **10% da renda recorrente**. Respeite o percentual e o modo já salvos. Confira cada mês afetado em `src/limits.js` e `backend/rules.js`, inclusive com renda zero. Arredonde o limite para baixo em centavos. Exclua compras à vista e cobranças recorrentes do total parcelado. Na edição, substitua a compra anterior no cálculo.
- Confira `cardSchedule.js`, `cardLedger.js` e `cardPurchases.js` ao alterar faturas. Conte a despesa uma única vez por parcela. O pagamento baixa a fatura sem gerar outra despesa. Preserve o cartão, o mês da fatura, pagamentos parciais e créditos.
- Ao importar ou conciliar, verifique IDs, vínculos e ocorrências antes de inserir receitas, despesas, parcelas ou pagamentos. Repetir uma importação ou migração deve manter os totais. Encaminhe ambiguidades para revisão. Preserve lançamentos confirmados, exceções por mês e o escopo escolhido para correções.

## Persistência e segurança

- O cliente usa Supabase Auth em `src/supabaseClient.js`. As Vercel Functions em `api/` delegam a `backend/server.js`. Valide o token, e-mail confirmado, vínculo familiar e permissões no servidor. Preserve respostas privadas sem cache.
- Mantenha a validação do estado e das compras no servidor. A gravação do estado familiar depende de `revision`. Em conflito HTTP 409, preserve as edições pendentes e solicite atualização e reconciliação antes de reenviar. Nunca sobrescreva outra revisão às cegas.
- Preserve RLS e as restrições de `supabase/schema.sql` para `fd_families`, `fd_memberships` e funções transacionais. Restrinja chaves secretas e `service_role` ao servidor. Apenas URL e chave publicável do Supabase podem ir ao cliente.
- Nunca envie credenciais, tokens, arquivos de ambiente reais, extratos ou backups financeiros ao GitHub, logs ou artefatos de teste. Confira manualmente os arquivos mesmo com `.gitignore`. Use dados fictícios e mantenha backups reais fora do repositório.
- Preserve dados existentes e compatibilidade com estados antigos. Teste migrações idempotentes com comparação de IDs, contagens e totais por mês. A restauração inicial exige titular, família vazia e revisão zero. Não execute operações destrutivas no banco sem autorização explícita. Antes de qualquer uma, prepare backup protegido e plano de recuperação.

## Verificação antes de concluir

1. Use Node.js 22.x e instale dependências com `npm install`. Execute `npm test` e `npm run build` para toda alteração. A compilação Vite gera `dist/`.
2. O teste automatizado executa `tests/*.test.mjs`. Acrescente regressões para comportamentos alterados. Confira também os cenários de `tests/tests.json`, que ficam fora desse comando.
3. Para mudanças visuais, use `npm run dev`. Para API e autenticação, use `npx vercel dev` com Supabase de teste isolado. Verifique sessão inválida, isolamento entre famílias, acesso do parceiro, gravações concorrentes e recusa de segunda restauração quando aplicável. Nunca teste com dados de produção.
4. Confira `git diff --check` e `git status -sb`. Informe os resultados, impactos e verificações pendentes. Se testes ou compilação falharem, investigue e registre o impedimento antes de declarar a alteração concluída.
