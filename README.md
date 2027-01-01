# Energy SOC Academy

Plataforma web em português brasileiro para formação de analistas SOC. A Fase 4 integra a interface ao Firebase de forma explícita, mantendo a demonstração local como modo separado.

## Requisitos

- Node.js 22.13+ ou 24+
- npm
- Firebase CLI `16.0.1` e JDK 25+ somente para executar os Emulators. Nenhuma ferramenta de infraestrutura é instalada pelo projeto.

## Executar

```bash
npm install
npm run dev
```

Abra a URL local apresentada pelo Vite. **Entrar com Firebase** aceita usuário ou e-mail e senha; o cadastro é exclusivo do administrador. Novos alunos usam username@energy-soc-academy.invalid e recebem perfil Firestore ativo automaticamente. **Demonstração local** continua separada, com alternância entre personas fictícias, `localStorage` e rótulo persistente. Falha de Auth/Firestore nunca troca silenciosamente para armazenamento local. Monaco Editor e workers são carregados localmente ao abrir os logs.

Para experimentar o fluxo:

1. No modo aluno, abra o Laboratório e selecione a atividade fictícia Sophos XDR. Leia e pesquise nos logs, inicie a atividade, responda e salve um rascunho ou envie para correção.
2. No modo instrutor, crie/edite atividades (logs são opcionais e perguntas podem coexistir com ou sem evidência), libere-as e corrija tentativas identificadas por perfil/UID. No portal Firebase, o menu **Alunos** cria a conta Auth do aluno e o perfil Firestore automaticamente; o acesso administrativo é preservado.
3. Volte ao modo aluno para consultar pontuação, comentários individuais e feedback geral. Se o instrutor solicitar revisão, inicie uma nova tentativa no histórico.

As alterações ficam no `localStorage` deste navegador e permanecem após recarregar a página. O botão **Restaurar demonstração** pede confirmação e repõe o conteúdo fictício inicial, descartando alterações locais.

## Verificações

```bash
npm run typecheck
npm test
npm run build
```

`npm test` executa a suíte unitária local. A validação de Rules e integração Auth + Firestore é exclusiva do GitHub Actions e usa somente Emulators e dados/IDs fictícios `demo-*`; nenhum teste local nem serviço Firebase remoto é necessário para esse fluxo. A integração cobre login, atividade, envio, avaliação por questão, revisão vinculada e histórico.

## Fase 4: Firebase

- Login Firebase Auth e-mail/senha, restauração da sessão persistente, logout e perfil/role ativo vêm do Auth/Firestore; não há signup. Erros de configuração, rede ou permissão são mostrados sem fallback.
- O modo Firebase carrega módulos, versões publicadas, logs, perguntas, tentativas próprias/aluno ou fila do admin e avaliações. Admin pode criar módulos/atividades, arquivar e aplicar soft delete via `deletedAt`; conteúdo excluído some das listagens e não aceita novas submissões, mas snapshots e histórico existentes são preservados.
- Módulos podem ter até 20 recursos (vídeos, arquivos e links). O admin adiciona recursos pelo formulário do módulo, por URL ou enviando o arquivo (Firebase Storage, máx. 20 MB); vídeos do YouTube/Vimeo e arquivos de vídeo, PDF ou imagem abrem dentro da plataforma, e os demais links abrem em nova aba. O tipo é detectado pela URL ou pelo nome do arquivo e validado no repositório e nas Security Rules.
- O navegador do aluno recebe pontos máximos públicos, nunca critérios ou gabaritos. Critérios ficam em `answerKeys`; notas e comentários por questão ficam em documentos separados, limitados pelos pontos privados nas Rules.
- O aluno vê apenas módulos/versões atuais publicados; uma versão histórica fica acessível somente ao aluno que tem submissão própria vinculada a ela. As Rules validam esse vínculo por um marcador imutável de acesso por versão.
- Avaliação e solicitação de revisão podem ser editadas ou excluídas pelo admin a qualquer momento; excluir devolve a tentativa à fila (`submitted`). Revisão cria tentativa vinculada a submissão avaliada com revisão solicitada e preserva respostas e avaliações antigas.
- A página **Trilha** mostra, para cada aluno, cursos externos e módulos da plataforma atribuídos pelo admin. O aluno envia o certificado por link ou arquivo (Storage) e o admin marca como concluído; a trilha também pode ser vista consolidada ou filtrada por aluno.
- Configure localmente somente quando autorizado: copie `.env.example` para `.env.local` e preencha as quatro variáveis `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`. A API key Web é configuração pública, não credencial privilegiada; não a inclua no Git. Não adicione valores reais durante esta implementação.
- Antes da implantação futura, configure as mesmas quatro variáveis em GitHub **Settings → Secrets and variables → Actions → Variables** (não Secrets), crie manualmente Auth e perfis no Firebase Console, incluindo admin autorizado ativo e módulos iniciais. Nenhum banco/Rules foi alterado ou publicado e nenhum deploy foi feito nesta fase.

### Testes do Emulator

`tests/security/firestore.rules.test.ts` substitui o UID admin em memória por `demo-admin-emulator`; `tests/integration/firebase-flow.test.ts` usa Auth e Firestore Emulator. As suítes falham se o Emulator estiver ausente e os relatórios falham com qualquer teste ignorado/pendente.

### GitHub Actions

`.github/workflows/firebase-validation.yml` roda em push nas branches Fase 4 e Fase 5 ou por `workflow_dispatch`: typecheck, unit tests, Security Rules no Firestore Emulator, integração Auth + Firestore Emulator (credenciais fictícias e somente `demo-energy-soc-academy`), verificações de zero skips, build Firebase de produção e checagem de assets/Monaco sob `/ENERGY-SOC-ACADEMY/`. Usa Node 24, Temurin JDK 25 e Firebase CLI `16.0.1`, sem secrets nem login Firebase. Se Actions Variables ainda não estiverem configuradas, a validação usa valores fictícios não publicáveis. Push nunca publica. O deploy Pages só é elegível em disparo manual na branch Fase 5 com `publish=true`, após validação e com as quatro variáveis reais; por padrão `publish=false`. A Rules nunca é publicada pelo workflow.

### Fase 5: preparação do GitHub Pages

- Builds de produção iniciam diretamente no portal Firebase; a demonstração local continua como entrada exclusiva de desenvolvimento. O bundle é verificado para confirmar que não leva fixtures/gabaritos da demo nem o UID administrativo.
- Configure as quatro `VITE_FIREBASE_*` em **Settings → Secrets and variables → Actions → Variables** e proteja o environment `github-pages` seguindo [`docs/publicacao-fase-5.md`](docs/publicacao-fase-5.md). Não use Secrets para configuração pública do Firebase Web e nunca inclua senha ou chave de servidor.
- O guia contém o perfil administrativo esperado e orienta copiar integralmente [`firestore.rules`](firestore.rules) ao Firebase Console. Nenhum valor remoto foi configurado, nenhuma Rules foi publicada e nenhuma conta/dado remoto foi alterado.
- Antes da publicação, selecione GitHub Actions em Pages, adicione `pierrohudson.github.io` aos domínios autorizados do Firebase Auth e valide com contas fictícias de administrador e aluno. Permanecer no plano Spark; nenhum deploy é iniciado sem disparo manual e aprovação.

## Limites de segurança do modo local

Este modo serve apenas para testar interface e aprendizagem. Alternar entre os perfis de demonstração não é autenticação nem autorização. Qualquer pessoa com acesso ao navegador pode inspecionar ou modificar dados do `localStorage`; não armazene informação real ou sensível. As validações do aplicativo preservam a resposta enviada e as avaliações no fluxo normal, mas não substituem autorização e RLS no backend.

Logs iniciais, IPs, domínios, usuários e respostas são fictícios. `.env.local` é ignorado e não é criado/populado pelo projeto. A configuração Emulator é opt-in e exige project ID `demo-*` e endpoints loopback. A interface Firebase só usa a configuração futura que o responsável fornecer; este worktree não acessa projeto remoto, não publica Rules e não faz deploy. Supabase não está configurado.
