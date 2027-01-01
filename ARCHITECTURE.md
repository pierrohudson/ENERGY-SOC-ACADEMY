# Arquitetura

## Fase 2: demonstração local

SPA React + TypeScript + Vite. A fase adiciona um repositório local de demonstração em `src/data/demo/localAcademy.ts`, inicializado com conteúdo fictício e persistido no `localStorage`. Monaco Editor e seu worker JSON são carregados dinamicamente ao abrir a visualização; o editor está em modo somente leitura e o conteúdo do log não é executado nem tratado como HTML.

## Organização da Fase 2

- `src/app`: composição, navegação e seleção de persona demonstrativa.
- `src/features/lab`: telas de instrutor/aluno, edição de atividade, tentativas, correção e visualizador Monaco.
- `src/data/demo/seed.ts`: módulos, atividade Sophos XDR e perguntas estritamente fictícias.
- `src/data/demo/localAcademy.ts`: validação, transições de estado e persistência local.
- `src/data/repositories/academyRepository.ts`: contrato usado como referência para repositórios futuros.
- `src/lib/monaco.ts`: roteamento explícito dos workers do editor e linguagem JSON.
- `src/types`: entidades de domínio, snapshots de atividades/tentativas e avaliação.

## Fluxo e integridade da demonstração local

Editar uma atividade cria uma versão seguinte. Cada tentativa guarda um snapshot independente da versão de atividade, perguntas, critérios e logs originais. Rascunhos só podem ser editados enquanto estiverem em estado `draft`; o envio exige respostas preenchidas e bloqueia edição pelo fluxo normal. A avaliação é registrada uma vez por tentativa, com notas por pergunta, nota final de 0 a 10 e feedback. Solicitar revisão preserva a tentativa original e inicia outra, vinculada à anterior e com o mesmo snapshot.

Eventos locais registram criação/edição de atividades, rascunhos, envio, avaliação e solicitação de revisão. Eles ajudam a demonstrar histórico; não são trilha de auditoria inviolável.

## Fase 4: integração Firebase

- `src/features/auth/FirebasePortal.tsx`: tela explicitamente selecionada de login, sessão, perfil ativo, navegação, cadastro administrativo de alunos, desempenho individual/consolidado e dados Firebase. Cadastro cria conta por Auth secundário sem alterar a sessão principal; login aceita usuário ou e-mail.
- `src/data/firebase/firebaseClient.ts`: inicialização preguiçosa; conexão com Emulator é opt-in, exige project ID `demo-*` e endpoints loopback.
- `src/data/firebase/authRepository.ts`: e-mail/senha, persistência `browserLocalPersistence`, observação de sessão restaurada, leitura do perfil ativo e logout.
- `src/data/firebase/firebaseAcademyRepository.ts`: carga e gravação do domínio no Firestore, com conversão/validação de documentos, novas versões, rascunhos, envio, avaliação por questão e revisão.
- `src/data/repositories/academyRepository.ts`: contrato de leitura e operações consumido pela interface.
- `firestore.rules`: somente o UID `TiWLittc21VFqIHYUp2Qjm7juwz2` com perfil `admin` ativo tem poderes administrativos; testes substituem o UID em memória. Regras validam os metadados opcionais de arquivamento e continuam negando exclusão de módulos, atividades, versões e gabaritos.
- `firebase.json`: portas locais de Auth e Firestore Emulator; não seleciona nem configura projeto remoto.
- `tests/security/firestore.rules.test.ts` e `tests/integration/firebase-flow.test.ts`: isolamento, publicação, pontuação privada, revisão vinculada e fluxo Auth/Firestore com Emulator.

### Modelo Firestore

- `profiles/{uid}`: `displayName`, `role` (`admin` ou `student`), `active`, `createdAt` e `updatedAt`. O documento administrativo é criado manualmente no Console; o administrador cria conta Auth de aluno via app secundário e grava o perfil student usando a sessão principal; não promove perfis pela aplicação.
- `modules/{moduleId}`: metadados e visibilidade do módulo; `archived`/`archivedPublished` guardam arquivamento reversível e estado de publicação anterior; `deletedAt` faz soft delete administrativo sem apagar histórico. O campo opcional `resources` guarda até 20 recursos (`id`, `title`, `kind` de `video`/`file`/`link`, `url` http(s) e `description` opcional), validados no repositório e nas Rules; a UI embute YouTube/Vimeo, vídeos diretos, PDFs e imagens e abre demais links em nova aba. Arquivos enviados pelo admin ficam no Firebase Storage em `modules/{moduleId}/resources/{uuid}-{nome}` (máx. 20 MB, escrita só para admin ativo, leitura para autenticados — `storage.rules`) e o recurso guarda apenas a URL de download.
- `activities/{activityId}`: metadados, ponteiro para `currentVersion`, arquivamento reversível via `archived`/`archivedPublished` e soft delete irreversível via `deletedAt`. Arquivar/excluir não remove versões/submissões; Rules bloqueiam novas tentativas após exclusão e preservam acesso ao histórico vinculado.
- `activities/{activityId}/versions/{versionId}`: snapshot imutável, com logs e arrays paralelos `questionIds`, `questionPrompts` e `questionPoints`. Um rascunho de versão é legível só pelo admin.
- `activities/{activityId}/answerKeys/{versionId}`: critérios e limites privados por questão; leitura/criação somente pelo admin, sem update/delete.
- `students/{uid}/submissions/{activityId}__{attemptNumber}`: rascunho, envio ou estado de revisão. Tentativas usam caminho determinístico; `parentSubmissionId` é nulo na tentativa inicial e referencia a tentativa avaliada quando o instrutor pede revisão.
- `students/{uid}/activityAccess/{activityId}__{versionId}`: marcador imutável que vincula uma versão histórica à submissão própria que a autorizou. A versão atual exige também módulo e atividade publicados.
- `students/{uid}/submissions/{submissionId}/evaluation/final`: resumo único, editável/excluível pelo admin após a correção, legível pelo aluno dono e admin.
- `students/{uid}/submissions/{submissionId}/evaluation/final/answers/{questionId}`: nota e feedback individuais, editáveis/excluíveis pelo admin após a correção e limitados pelo máximo privado daquela pergunta.
- `trailItems/{trailItemId}`: item da trilha (`kind` `course` ou `module`, título, fornecedor, URL, `moduleId` opcional e posição); somente o admin lê e cria.
- `students/{uid}/trail/{trailItemId}`: atribuição do item à trilha do aluno, com snapshot dos campos do item, status `pending`/`submitted`/`completed`, certificado (`certificateUrl`/`certificateName`) e auditoria de revisão (`reviewedAt`/`reviewedBy`). O aluno envia o certificado; o admin marca/desmarca a conclusão e pode remover a atribuição. Certificados enviados por arquivo ficam no Storage em `students/{uid}/trail/{trailItemId}/{uuid}-{nome}`.
- `activities/{activityId}/versions/{versionId}` também pode registrar os tipos e opções públicas das perguntas em `questionTypes` (array paralelo) e `questionOptions` (mapa por ID de pergunta); versões legadas sem esses campos são lidas como perguntas abertas.

A publicação cria uma nova versão imutável e sua chave privada, depois atualiza `currentVersion`. Novos rascunhos exigem a versão atual e módulo/atividade publicados; tentativas antigas continuam vinculadas ao snapshot publicado que iniciaram, e somente o aluno dono de uma submissão pode ler sua versão histórica. O marcador de acesso não pode ser alterado/excluído e sua criação é validada contra submissão própria no Rules. Revisão cria uma nova tentativa somente a partir de submissão avaliada com revisão solicitada; a tentativa e avaliação anteriores não são sobrescritas. Pontos máximos são públicos para explicar a avaliação, mas critérios/gabaritos nunca são enviados ao aluno.

`src/data/firebase/firestoreModel.ts` define os tipos dos documentos e `submissionDocumentId` aplica a mesma forma determinística validada pelas Rules.

## Fase 5: preparo do Pages

- `src/main.tsx` seleciona o portal Firebase diretamente em builds de produção; a entrada demo continua dinâmica e disponível somente no modo de desenvolvimento. O bundle de produção não carrega o seed demo nem seus critérios.
- `src/features/lab/DemoActivityWorkspace.tsx` injeta o repositório fictício no componente compartilhado de laboratório. `ActivityWorkspace.tsx` depende apenas da interface `AcademyOperations`, sem importar o seed/repositório demo.
- `vite.config.ts` usa `/ENERGY-SOC-ACADEMY/` quando executado no GitHub Actions. `scripts/assert-pages-build.mjs` verifica referências de assets, workers Editor/JSON do Monaco, presença da tela Firebase e ausência de marcadores de fixtures, UID administrativo e credenciais de teste.
- `.github/workflows/firebase-validation.yml` executa typecheck, unit, Rules/integração via Emulator, relatórios sem testes pendentes/ignorados e build de produção. `VITE_FIREBASE_*` vêm de Actions Variables quando existem; placeholders só servem à validação não publicável.
- O job Pages requer `workflow_dispatch` com `publish=true`, branch Fase 5, todas as quatro variáveis não-placeholder e sucesso do job `validate`. Só então carrega o artefato e invoca Pages deploy no environment `github-pages`; aprovação de revisores e restrições de branch dependem da configuração do environment no repositório. Push e o valor padrão `publish=false` nunca publicam.
- Nenhum Rules deploy ou acesso ao Firebase remoto está automatizado. O procedimento de Actions Variables, Pages, proteção do environment, perfil admin, domínio autorizado e validação pós-publicação está em `docs/publicacao-fase-5.md`.
- A leitura admin de tentativas consulta os perfis de alunos e, por UID, cada subcoleção `students/{uid}/submissions`; não usa `collectionGroup`, que não é autorizado pelos matches de caminho atuais. Isso permite carregar um Firestore novo contendo somente o perfil admin sem flexibilizar Rules.
- O perfil admin lista e edita `profiles/{uid}` somente para `role == student`; o UID deve ser de conta Auth provisionada separadamente. A interface não cria contas nem substitui perfis admin. Alunos podem estar ativos ou desativados; as Rules continuam sendo a autoridade para acesso.
- Atividades aceitam de zero a 20 logs e perguntas abertas/de múltipla escolha com critérios privados opcionais. A chave privada ainda contém uma entrada por pergunta, mesmo quando sua lista de critérios está vazia; perguntas e opções públicas permanecem no snapshot versionado.
- Histórico e desempenho abrem o snapshot original da tentativa e mostram respostas, pontuação por pergunta, nota final e feedback. O admin recebe o nome do perfil por UID e pode navegar entre desempenho consolidado e histórico individual.

As Rules validam UID/identidade, perfil ativo, campos permitidos, IDs determinísticos, referência ao snapshot, transição rascunho→envio, avaliação única e nota individual até o máximo privado. Como Rules não oferecem iteração geral sobre mapas/listas dinâmicos, não provam que valores das respostas sejam textos não vazios nem que o resumo agregado corresponda matematicamente à soma das notas individuais; validações de conteúdo e cálculo agregado também são feitas no cliente autenticado. Não há servidor privilegiado nesta fase.

## Limites e evolução

A demonstração local e o portal Firebase são modos separados; falhas Firebase nunca carregam dados de `localStorage`. O modo de desenvolvimento abre a demo e builds de produção abrem diretamente o portal Firebase; configuração real e provisionamento no Console ainda dependem do responsável. Deploy e publicação de Rules não fazem parte deste worktree. Não há Cloud Functions, Admin SDK no frontend ou autenticação personalizada.

Eventos e histórico produzidos por clientes não constituem trilha de auditoria inviolável. Um administrador autorizado pode alterar perfis, conteúdo e avaliações permitidos pelas Rules; não há serviço privilegiado append-only que prove autoria ou ordem dos atos. Firebase Auth e Security Rules não substituem retenção/auditoria confiável. Esta fase não configura nem acessa Supabase.
