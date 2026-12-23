# Energy SOC Academy

Plataforma web em português para formação de analistas SOC. A interface continua na **Fase 2: laboratório de aprendizagem em modo de demonstração local**. A **Fase 3** acrescenta uma base Firebase isolada, sem conectar os fluxos da interface.

## Requisitos

- Node.js 22.13+ ou 24+
- npm
- Para os testes de Security Rules: Firebase CLI e Java compatível com o Firestore Emulator. Nenhuma ferramenta de infraestrutura é instalada pelo projeto.

## Executar

```bash
npm install
npm run dev
```

Abra a URL local apresentada pelo Vite. Na barra superior, use **Visualizar como** para alternar entre as telas demonstrativas de aluno e instrutor. O rótulo **Modo de demonstração local** permanece visível: não há autenticação, contas reais ou comunicação com serviços externos. Monaco Editor e o worker de JSON são carregados localmente sob demanda ao abrir os logs.

Para experimentar o fluxo:

1. No modo aluno, abra o Laboratório e selecione a atividade fictícia Sophos XDR. Leia e pesquise nos logs, inicie a atividade, responda e salve um rascunho ou envie para correção.
2. No modo instrutor, crie/edite atividades, adicione logs e perguntas com critérios, libere-as e corrija tentativas da fila.
3. Volte ao modo aluno para consultar pontuação, comentários individuais e feedback geral. Se o instrutor solicitar revisão, inicie uma nova tentativa no histórico.

As alterações ficam no `localStorage` deste navegador e permanecem após recarregar a página. O botão **Restaurar demonstração** pede confirmação e repõe o conteúdo fictício inicial, descartando alterações locais.

## Verificações

```bash
npm run typecheck
npm test
npm run build
```

Os testes incluem o ciclo instrutor → aluno → correção, recuperação do rascunho e da nota após remontar a aplicação, imutabilidade de tentativas avaliadas, snapshots de conteúdo e configuração do Monaco em modo somente leitura com busca.

## Fase 3: base Firebase ainda não conectada à interface

- Auth usa o provedor nativo de e-mail e senha, persistência local do Firebase Auth, observação de sessão restaurada e logout. A interface de demonstração não chama esse módulo.
- Não existe cadastro público no código. Contas Auth são provisionadas manualmente no Firebase Console; o acesso exige um documento `profiles/{uid}` ativo, previamente criado.
- `firestore.rules` contém autorização deny-by-default e já restringe administração ao UID autorizado `TiWLittc21VFqIHYUp2Qjm7juwz2`, que também precisa ter perfil `admin` ativo provisionado no Console. Nenhuma regra foi publicada nem projeto Firebase configurado por CLI.
- `.env.local` contém a configuração Web fornecida para desenvolvimento local e está ignorado pelo Git; `.env.example` permanece sem valores do ambiente. O SDK atual usa apenas API key, Auth domain, project ID e app ID; não usa `storageBucket` nem `messagingSenderId`.
- O modelo e as regras estão descritos em [ARCHITECTURE.md](ARCHITECTURE.md) e [SECURITY.md](SECURITY.md). A demonstração local permanece independente e não usa Auth ou Firestore.

### Testes do Emulator

Os testes ficam em `tests/security/firestore.rules.test.ts`; um teste local separado confirma que o UID administrativo está configurado nas Rules e que o marcador foi removido. Para os testes de Rules, o arquivo é carregado no Emulator após substituir em memória o UID real por `fake-admin-emulator`, para que nenhum teste dependa da conta de produção.

Pré-requisitos verificados neste Windows: Node.js `v24.21.0` e npm `12.2.0`; Firebase CLI e Java estão ausentes. O Firestore Emulator requer Node.js 22+ e JDK 25+; Firebase CLI mínimo 8.14.0. Docker também não está instalado, mas não é requisito do Emulator. Não instalei nenhuma ferramenta de infraestrutura.

Depois de disponibilizar manualmente esses pré-requisitos, abra PowerShell na raiz deste worktree, confirme `node --version`, `npm --version`, `firebase --version` e `java -version`, e rode:

```bash
firebase emulators:exec --project demo-energy-soc-academy --only firestore "npm run test:security"
```

O projeto `demo-energy-soc-academy` é somente um identificador local `demo-*`; o Emulator não acessa um projeto Firebase remoto. `npm run test:security` falha explicitamente sem `FIRESTORE_EMULATOR_HOST`. Os testes de Rules são ignorados por `npm test` quando o Emulator não está ativo. Para revisar/publicar Rules depois de aprovação explícita: no Firebase Console, selecione o projeto autorizado `energy-soc-academy`, abra **Firestore Database → Rules**, copie o conteúdo atual de `firestore.rules` (já com UID `TiWLittc21VFqIHYUp2Qjm7juwz2`) para o editor e revise antes de clicar **Publish**. Não publique regras como parte desta fase.

### GitHub Actions

`.github/workflows/firebase-validation.yml` executa em push para `pierrohudson-energy-soc-academy-firebase-fase-3` e por `workflow_dispatch`. O job usa GitHub-hosted Ubuntu, Node 24, Eclipse Temurin JDK 25, `npm ci`, typecheck, `npm run test:unit` com configuração explícita sem o arquivo exclusivo do Emulator, todos os testes de Rules no Firestore Emulator com Firebase CLI fixada em `16.0.1` e build. Usa somente o ID local `demo-energy-soc-academy`; não pede secrets, login Firebase nem acessa o projeto real. A suíte de Rules tem uma guarda que falha sem `FIRESTORE_EMULATOR_HOST`; o relatório Vitest JSON também é verificado para falhar com qualquer teste ignorado ou pendente. Para disparar manualmente: GitHub → **Actions → Firebase validation → Run workflow**, selecione a branch acima e acompanhe o job; o push para essa branch também o dispara automaticamente.

## Limites de segurança do modo local

Este modo serve apenas para testar interface e aprendizagem. Alternar entre os perfis de demonstração não é autenticação nem autorização. Qualquer pessoa com acesso ao navegador pode inspecionar ou modificar dados do `localStorage`; não armazene informação real ou sensível. As validações do aplicativo preservam a resposta enviada e as avaliações no fluxo normal, mas não substituem autorização e RLS no backend.

Logs iniciais, IPs, domínios, usuários e respostas são fictícios. `.env.local` contém a configuração Web Firebase fornecida e está ignorado pelo Git; `.env.example` contém somente nomes de variáveis vazias. O SDK não usa `storageBucket` nem `messagingSenderId`. A UI não chama o SDK e não houve configuração por CLI, publicação de Rules ou deploy; Supabase não está configurado.
