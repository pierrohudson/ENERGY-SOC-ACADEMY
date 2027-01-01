# Segurança

## Demonstração local — sem dados reais

- O modo local não tem autenticação, autorização confiável, RLS nem separação segura entre aluno e instrutor.
- O seletor de persona serve exclusivamente para testar os dois fluxos na mesma instalação.
- `localStorage` pode ser lido ou alterado pelo usuário do navegador; dados e histórico não são invioláveis.
- Não armazenar logs corporativos, dados de clientes, credenciais, tokens ou dados pessoais.
- Os exemplos de Sophos XDR, nomes de usuário, equipamento, URL e IP são fictícios. Os endereços de rede e domínios de exemplo são reservados para documentação.

## Proteções implementadas no fluxo demonstrativo

- Respostas só são editáveis enquanto a tentativa é um rascunho; envio cria um estado bloqueado.
- Cada tentativa mantém um snapshot dos logs, perguntas, critérios e versão da atividade.
- Uma correção registrada não pode ser substituída pelo fluxo da aplicação; revisão solicita uma nova tentativa vinculada à original.
- Logs são exibidos como texto React escapado, nunca por HTML injetado. A importação JSON valida a sintaxe, e o conteúdo decodificado é preservado sem reformatar.
- Falhas de leitura ou gravação local são apresentadas ao usuário; dados inválidos não são silenciosamente substituídos.
- Não há chave privilegiada, integração externa ou funcionalidade de IA.

Essas proteções evitam alterações acidentais via interface, não adulteração deliberada por DevTools ou edição do armazenamento.

## Integração Firebase da Fase 4

- A opção Firebase é explícita; o portal usa Auth e-mail/senha, sessão persistente, logout e perfil Firestore ativo para obter o role. Não há cadastro público, PIN, autenticação customizada, Cloud Functions ou Admin SDK no frontend. O cadastro de alunos é exclusivo do admin e cria conta via Firebase Auth secundário, usando `username@energy-soc-academy.invalid`; credenciais nunca são gravadas no Firestore.
- A persona/role Firebase não é selecionável na UI. Firestore Rules, não o frontend, decidem acesso. O UID admin `TiWLittc21VFqIHYUp2Qjm7juwz2` precisa ter perfil `admin` ativo provisionado; testes o substituem por `demo-admin-emulator` em memória. O Auth secundário só provisiona a conta; o perfil student é criado pelo Auth principal ainda autenticado como admin. Se a criação do perfil falhar após criar Auth, a conta órfã precisa ser reconciliada manualmente pelo UID exibido; repetir o cadastro falha como duplicidade. A UI não promove roles nem exclui perfis.
- Alunos leem módulos e versões atuais publicados, além de versões históricas vinculadas às próprias submissões por marcadores imutáveis validados pelas Rules; não leem versões ocultas de outros alunos nem `answerKeys`. Critérios e máximos privados ficam na chave da versão. Pontos máximos de cada pergunta são públicos para exibição.
- Recursos de módulo (`resources`) são URLs http(s) validadas no repositório e nas Rules (máx. 20 por módulo, título ≤ 120, URL ≤ 2.048, `kind` em `video`/`file`/`link`); arquivos enviados pelo admin vão para o Firebase Storage (`modules/{moduleId}/resources/…`, máx. 20 MB, somente admin ativo grava e qualquer usuário autenticado lê, conforme `storage.rules`); não há credenciais embutidas. Vídeos embutidos usam `youtube-nocookie`/`player.vimeo.com` e links externos abrem em nova aba com `rel="noreferrer"`.
- Tentativas submetidas são imutáveis; avaliações podem ser editadas ou excluídas pelo admin (Rules permitem update/delete de `evaluation/final` e `answers` quando a submissão está `reviewed`/`revision_requested`, e retorno a `submitted` ao excluir). A revisão do admin cria avaliação e estado `revision_requested` atomicamente. Uma nova tentativa exige referência a uma tentativa avaliada com revisão solicitada; a tentativa original, suas respostas e avaliação permanecem.
- Notas/comentários por questão são editáveis pelo admin após a correção, limitados pelo máximo no `answerKeys` privado. A UI deriva a média e resumo; Rules não conseguem iterar para provar que o total agregado corresponde à soma das notas, nem tipar conteúdo em todos os valores dinâmicos de `answers`. Não usar esses controles como validação semântica ou trilha de auditoria.
- Trilha: somente o admin cria `trailItems` e atribuições (`students/{uid}/trail/{trailItemId}`); o aluno só lê a própria atribuição e pode enviar certificado (status `submitted`, com `submittedAt` e sem revisão), preservando os campos do snapshot. Somente o admin marca/desmarca a conclusão (`completed`/`pending`, com `reviewedAt`/`reviewedBy`) e remove a atribuição. Certificados por arquivo vão para o Storage sob `students/{uid}/trail/{trailItemId}/…`.
- O modo local permanece isolado e pode ser inspecionado/alterado pelo usuário do navegador; erros Firebase nunca ativam `localStorage` como fallback.

### Limites da validação e auditoria

- A validação solicitada roda somente no GitHub Actions: unit tests, Rules no Firestore Emulator e integração Auth + Firestore Emulator. A CLI está fixada em `16.0.1`; Node 24 e JDK 25 são configurados pelo workflow. Relatórios falham caso existam testes skipped/todo.
- O workflow usa somente projeto e dados fictícios `demo-energy-soc-academy`, IDs `demo-*`, configuração Firebase Web fake e endpoints loopback. Não precisa de secrets, login Firebase nem acesso remoto; ambos os Emulators são obrigatórios para as respectivas suítes.
- A leitura de submissões administrativas usa as subcoleções em caminhos cobertos pelas Rules; não usar consulta collection-group sem uma regra correspondente revisada e testada. O teste Emulator cobre admin ativo em banco novo e comprova que a consulta collection-group segue negada.
- A UI valida resposta completa e texto localmente; Rules restringem as chaves às perguntas publicadas e o admin não pode criar nota individual acima do limite privado. Rules não provam que respostas sejam strings não vazias nem que soma/score agregado corresponda exatamente às respostas individuais.
- A área admin lista perfis `student` e permite criar/editar somente esses perfis por UID informado, com Rules no backend; ela não cria contas Firebase Auth nem pode substituir perfil admin. O UID precisa corresponder a uma conta Auth criada manualmente pelo responsável.
- Logs podem ser vazios; perguntas e critérios/evidências podem ser combinados conforme necessário. Perguntas abertas e de múltipla escolha/opções são publicadas no snapshot, mas critérios permanecem na chave privada. Os campos paralelos de tipo/opções são opcionais ao ler versões antigas; as Rules aceitam a forma legada ou a nova estrutura.
- Sem Cloud Functions/Admin SDK, os registros criados por clientes não formam auditoria inviolável. Eventos client-side podem ser falsificados/omitidos pelo próprio cliente; administradores podem alterar dados que as Rules autorizam. Para evidência auditável ou checagens server-side mais fortes seria necessário outro escopo aprovado.
- Este worktree não acessa ou altera o projeto remoto, não publica Rules, não configura Actions Variables, não faz deploy Pages e não habilita Blaze. Firebase.json configura apenas os Emulators; os testes e o uso de Auth/Firestore em ambiente futuro devem permanecer no Spark.

## Arquivamento de conteúdo

- Somente admin ativo pode marcar módulos e atividades como arquivados. O arquivo é reversível, mantém documentos e snapshots e oculta itens de novos acessos; tentativas próprias preservam acesso ao snapshot histórico autorizado.
- Exclusão definitiva permanece negada nas Rules. Firestore Rules não conseguem enumerar recursivamente subcoleções para provar que não há versões, answer keys, submissões ou avaliações dependentes. Exclusão de módulo também não é oferecida se há atividades vinculadas.

## Antes de produção

- O build de produção abre somente o portal Firebase; a demonstração local é carregada em desenvolvimento. A validação do bundle rejeita fixtures, critérios privados, UID administrativo e credenciais de teste.
- Configurar as quatro `VITE_FIREBASE_*` como Actions Variables, nunca valores privilegiados; provisionar Auth users, admin e módulos manualmente no Console conforme `docs/publicacao-fase-5.md`. Builds com placeholders são apenas smoke checks e não são publicáveis.
- Adicionar `pierrohudson.github.io` à lista de domínios autorizados do Firebase Auth. A URL do Pages usa o caminho `/ENERGY-SOC-ACADEMY/`, mas o domínio autorizado é somente o hostname.
- Revisar Rules e fluxo no Emulator antes de qualquer publicação/deploy explícitos. Push e `workflow_dispatch` com `publish=false` não implantam. O job protegido de Pages exige pedido manual, branch Fase 5, validação aprovada e variáveis Firebase não-placeholder; configure required reviewers e branch restrictions no environment `github-pages`. O workflow nunca publica Rules nem muda o Firebase remoto. Permanecer no Spark; não habilitar Blaze.
- Planejar auditoria confiável, política de retenção e validação de dados fora do cliente, se e quando aprovadas.
