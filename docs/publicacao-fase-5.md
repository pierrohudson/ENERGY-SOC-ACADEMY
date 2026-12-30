# Fase 5 — Configuração e validação do GitHub Pages

O workflow `.github/workflows/firebase-validation.yml` valida em todo push, sem publicar. A publicação existe somente no `workflow_dispatch` manual quando `publish` é marcado; o padrão é `false`. O job de deploy só inicia após o job de validação passar e somente a partir da branch Fase 5. Não habilite Blaze: a aplicação e a validação devem permanecer no plano gratuito Spark.

## 1. Actions Variables do GitHub

No repositório, abra **Settings → Secrets and variables → Actions → Variables** e crie as quatro variáveis abaixo com os valores da configuração Web do projeto Firebase de destino:

| Nome | Valor |
|---|---|
| `VITE_FIREBASE_API_KEY` | `apiKey` da configuração Firebase Web |
| `VITE_FIREBASE_AUTH_DOMAIN` | domínio `authDomain` da configuração Firebase Web |
| `VITE_FIREBASE_PROJECT_ID` | `projectId` da configuração Firebase Web |
| `VITE_FIREBASE_APP_ID` | `appId` da configuração Firebase Web |

Esses campos são configuração pública do SDK Web, não senha ou credencial administrativa; use **Variables**, não **Secrets**. Nunca adicione senha de usuário, chave privada, service account, token ou Admin SDK ao repositório ou ao bundle. Não configurar `VITE_FIREBASE_USE_EMULATORS=true` para produção.

O workflow usa as Actions Variables quando definidas. Para uma validação sem publicação, se alguma estiver ausente, usa um placeholder explicitamente fictício apenas para validar typecheck e build; esse build não representa uma configuração implantável. Uma execução pedida com `publish=true` falha antes do build/publicação se faltar qualquer variável ou se detectar valores conhecidos de Emulator/placeholder. Não use esses placeholders para publicação.

## 2. Configuração de publicação do GitHub Pages

Antes de qualquer publicação aprovada:

1. Abra **Settings → Pages** e selecione **GitHub Actions** como Build and deployment source. Isso apenas configura o método; não inicia deploy por si só.
2. Em **Settings → Environments**, crie/abra o ambiente `github-pages`. Configure required reviewers (preferencialmente um responsável diferente de quem iniciou) e restrinja as branches de deployment a `pierrohudson-energy-soc-academy-firebase-fase-5`, quando os controles estiverem disponíveis no plano/repositório. O job declara esse environment para que as regras configuradas sejam aplicadas.
3. Se a proteção de reviewers não estiver disponível, não trate o checkbox `publish` como revisão independente: mantenha-o `false` até que a publicação tenha aprovação explícita pelos responsáveis.
4. Verifique que as quatro Actions Variables contêm valores do projeto Firebase de destino, não os placeholders de validação.

A área **Alunos** do portal admin cria e edita perfis Firestore para UIDs Auth existentes; ela não provisiona contas Auth. Crie cada conta no Authentication primeiro e use seu UID exato ao cadastrar o perfil. Ativar/desativar o perfil controla o acesso pelas Rules sem remover tentativas ou avaliações.

Pushes na branch Fase 4 ou Fase 5 só executam validação. Para publicar após autorização, um operador inicia manualmente **Actions → Firebase and Pages validation → Run workflow**, escolhe a branch Fase 5 e marca `publish`. Deixe `publish` desmarcado para uma execução de validação normal. A publicação requer as quatro variáveis, passa por todo o job `validate`, carrega `dist` como artefato Pages e então aguarda as regras do environment antes de executar `deploy-pages`. Em push, em `publish=false`, em outra branch ou após falha de validação, não há upload do artefato Pages nem job de deploy executável.

## 3. Perfil do administrador no Firestore

Crie primeiro a conta de administrador manualmente em **Firebase Console → Authentication**, com e-mail de teste controlado pelo responsável. A UID dessa conta precisa ser exatamente `TiWLittc21VFqIHYUp2Qjm7juwz2`, porque esse é o UID autorizado no arquivo de Rules abaixo. Não coloque e-mail ou senha no código.

No Firestore Console, crie o documento:

`profiles/TiWLittc21VFqIHYUp2Qjm7juwz2`

Campos:

| Campo | Tipo Firestore | Valor |
|---|---|---|
| `displayName` | string | `Administrador Energy SOC Academy` |
| `role` | string | `admin` |
| `active` | boolean | `true` |
| `createdAt` | timestamp | instante UTC de provisionamento |
| `updatedAt` | timestamp | mesmo instante UTC de provisionamento |

O UID é um identificador de autorização, não uma senha. A Rules também exige que o perfil exista e permaneça ativo. Não conceda o perfil admin a contas de teste de aluno.

## 4. Firestore Security Rules

O conteúdo definitivo recomendado é o arquivo [`firestore.rules`](../firestore.rules) nesta mesma revisão. Para publicação manual, copie o arquivo inteiro sem alterações para **Firebase Console → Firestore Database → Rules**, revise o diff no Console e só então publique mediante aprovação explícita. O workflow não faz deploy de Rules. Antes da publicação, valide novamente a Rules no Firestore Emulator via GitHub Actions.

Não use dados reais para as validações. Os testes automatizados substituem o UID administrativo por `demo-admin-emulator` somente dentro do Emulator.

## 5. Domínio autorizado no Firebase Auth

Em **Firebase Console → Authentication → Settings → Authorized domains**, adicione:

`pierrohudson.github.io`

O host é autorizado sem protocolo, caminho ou barra final. O caminho da aplicação será `/ENERGY-SOC-ACADEMY/`; ele não faz parte da lista de domínios autorizados. Não adicione domínios desconhecidos.

## 6. Roteiro de validação após publicação autorizada

Use somente contas e dados inventados, sem logs de clientes. Crie manualmente no Firebase Auth uma conta admin compatível com a UID fixa acima e uma conta separada de aluno. Para o aluno, crie `profiles/{uid}` pelo Console com `displayName` string, `role: "student"`, `active: true` e `createdAt`/`updatedAt` timestamps.

1. Abra `https://pierrohudson.github.io/ENERGY-SOC-ACADEMY/` e confirme que os arquivos da página, estilos, scripts e workers do Monaco carregam sem 404.
2. Faça login como admin. Confirme nome/role, cadastre o perfil do aluno pelo UID da conta Auth já criada, crie um módulo e teste uma atividade teórica sem logs e outra prática com logs fictícios (use somente IPs reservados para documentação, como `192.0.2.0/24`, e domínios `example.net`). Publique conteúdo de teste somente se houver autorização explícita para gravar dados remotos.
3. Faça login como aluno. Confirme que apenas conteúdo publicado fica visível, que o gabarito/critério privado não aparece e que submissões de outra conta não são acessíveis. Envie uma resposta fictícia e confirme que a sessão continua Firebase, sem fallback para demo.
4. Volte ao admin, corrija manualmente a submissão e solicite revisão. Volte ao aluno e confirme feedback e histórico; confira que a tentativa original permanece preservada.
   No admin, abra **Desempenho** ou **Alunos** e confira que a fila/histórico mostra o nome do perfil, versão original, respostas, notas individuais e feedback.
5. Repita acessos com sessão encerrada e conta inativa para confirmar negação de acesso. Remova os dados/contas temporários somente conforme o procedimento aprovado pelo responsável; as Rules bloqueiam exclusões via cliente.

Qualquer falha de autorização, gabarito visível, erro de asset ou comportamento Firebase inconsistente bloqueia a divulgação e deve ser resolvida antes de publicar para usuários. A validação de build em GitHub Actions não acessa Firebase remoto e não substitui esse roteiro.

## Diagnóstico: `Missing or insufficient permissions` ao entrar como admin

O fluxo do cliente lê `profiles/{uid}` após a autenticação. Com um perfil admin válido, o carregamento inicial lê coleções `modules` e `activities` e então tentava consultar `collectionGroup('submissions')`. As Rules existentes autorizam leitura admin em `students/{studentId}/submissions/{submissionId}`, mas não contêm um match recursivo para consulta por collection group; por isso a consulta pode retornar `permission-denied`, mesmo quando a conta e seu perfil admin estão corretos e ainda não há submissões.

A correção no cliente mantém as Rules inalteradas: o admin lista perfis com `role == student` e consulta a subcoleção de submissões de cada UID (`students/{uid}/submissions`), usando o caminho já coberto pelas Rules. O teste de integração reproduz no Emulator a negação da consulta collection-group com somente o perfil admin, e verifica que o carregamento corrigido retorna estado vazio. A tela de erro de carregamento oferece encerrar sessão e voltar ao login.
