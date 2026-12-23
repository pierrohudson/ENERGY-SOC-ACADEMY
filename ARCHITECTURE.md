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

## Fase 3: fundação Firebase sem integração da interface

- `src/data/firebase/firebaseClient.ts`: inicialização preguiçosa do SDK com variáveis de ambiente; sem valores de projeto no repositório.
- `src/data/firebase/authRepository.ts`: login nativo por e-mail/senha, persistência `browserLocalPersistence`, observação de sessão restaurada, leitura do perfil ativo e logout. Não exporta cadastro de usuários.
- `firestore.rules`: autorização no Firestore; somente o UID `TiWLittc21VFqIHYUp2Qjm7juwz2` com perfil `admin` ativo tem poderes administrativos. Os testes substituem esse valor por um UID fictício em memória.
- `firebase.json`: configuração local mínima do Firestore Emulator para testar as Rules; não seleciona projeto nem configura endpoints remotos.
- `tests/security/firestore.rules.test.ts`: casos para autorização e isolamento, conteúdo publicado, submissões, tentativas de alteração e avaliações únicas.

### Modelo Firestore

- `profiles/{uid}`: `displayName`, `role` (`admin` ou `student`), `active`, `createdAt` e `updatedAt`. O documento administrativo é criado manualmente no Console; o administrador pode criar e desativar perfis de aluno, mas não promover perfis pela aplicação.
- `modules/{moduleId}`: metadados e visibilidade do módulo.
- `activities/{activityId}`: metadados e ponteiro para `currentVersion`.
- `activities/{activityId}/versions/{versionId}`: snapshot publicado, imutável, com logs e arrays paralelos `questionIds`/`questionPrompts`; critérios e pontuação ficam fora desse documento.
- `activities/{activityId}/answerKeys/{versionId}`: critérios privados; leitura e criação somente pelo administrador, sem update/delete.
- `students/{uid}/submissions/{activityId}__{attemptNumber}`: rascunho ou envio. O caminho determinístico impede colisões de tentativas com o mesmo identificador; o aluno só acessa seu próprio ramo.
- `students/{uid}/submissions/{submissionId}/evaluation/final`: avaliação única e imutável para a tentativa, legível pelo aluno dono e pelo administrador.

A publicação de uma nova versão é feita criando um documento novo e imutável em `versions`, depois atualizando `currentVersion` no documento da atividade. Enquanto módulo e atividade estiverem publicados, alunos podem ler qualquer snapshot publicado; novos rascunhos só podem usar `currentVersion`, mas um rascunho já iniciado pode ser enviado com seu snapshot anterior. Os critérios nunca são incluídos nos documentos da versão pública.

`src/data/firebase/firestoreModel.ts` define os tipos dos documentos e `submissionDocumentId` aplica a mesma forma determinística validada pelas Rules.

As Rules validam UID/identidade, perfil ativo, formato e campos permitidos, IDs determinísticos, referência à versão publicada, chaves de resposta pertencentes às perguntas publicadas, transição rascunho→enviado e criação única da avaliação. Como Rules não oferecem iteração geral sobre valores de um mapa com chaves dinâmicas, a validação de chaves/completude não prova que cada valor em `answers` seja uma string ou tenha conteúdo apropriado; isso permanece uma validação do cliente, não um controle forte do servidor.

## Limites e evolução

O seletor aluno/instrutor alterna apenas a visualização de demonstração. A camada Firebase não foi ligada à UI, não possui configuração de projeto remoto e não foi implantada. Não há Cloud Functions, Admin SDK no frontend ou autenticação personalizada.

Eventos e histórico produzidos por clientes não constituem trilha de auditoria inviolável. Um administrador autorizado pode alterar perfis, conteúdo e avaliações permitidos pelas Rules; não há serviço privilegiado append-only que prove autoria ou ordem dos atos. Firebase Auth e Security Rules não substituem retenção/auditoria confiável. Esta fase não configura nem acessa Supabase.
