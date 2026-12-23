# Fase 5 — Configuração e validação do GitHub Pages

Este procedimento prepara a publicação, mas não publica Rules nem executa deploy. O workflow `.github/workflows/firebase-validation.yml` valida o código e o build somente. Não habilite Blaze: a aplicação e a validação devem permanecer no plano gratuito Spark.

## 1. Actions Variables do GitHub

No repositório, abra **Settings → Secrets and variables → Actions → Variables** e crie as quatro variáveis abaixo com os valores da configuração Web do projeto Firebase de destino:

| Nome | Valor |
|---|---|
| `VITE_FIREBASE_API_KEY` | `apiKey` da configuração Firebase Web |
| `VITE_FIREBASE_AUTH_DOMAIN` | domínio `authDomain` da configuração Firebase Web |
| `VITE_FIREBASE_PROJECT_ID` | `projectId` da configuração Firebase Web |
| `VITE_FIREBASE_APP_ID` | `appId` da configuração Firebase Web |

Esses campos são configuração pública do SDK Web, não senha ou credencial administrativa; use **Variables**, não **Secrets**. Nunca adicione senha de usuário, chave privada, service account, token ou Admin SDK ao repositório ou ao bundle. Não configurar `VITE_FIREBASE_USE_EMULATORS=true` para produção.

O workflow usa as Actions Variables quando definidas. Se alguma estiver ausente, usa um placeholder explicitamente fictício apenas para validar typecheck e build; esse build não representa uma configuração implantável. O workflow não publica o bundle e não tem etapa de deploy.

## 2. Perfil do administrador no Firestore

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

## 3. Firestore Security Rules

O conteúdo definitivo recomendado é o arquivo [`firestore.rules`](../firestore.rules) nesta mesma revisão. Para publicação manual, copie o arquivo inteiro sem alterações para **Firebase Console → Firestore Database → Rules**, revise o diff no Console e só então publique mediante aprovação explícita. O workflow não faz deploy de Rules. Antes da publicação, valide novamente a Rules no Firestore Emulator via GitHub Actions.

Não use dados reais para as validações. Os testes automatizados substituem o UID administrativo por `demo-admin-emulator` somente dentro do Emulator.

## 4. Domínio autorizado no Firebase Auth

Em **Firebase Console → Authentication → Settings → Authorized domains**, adicione:

`pierrohudson.github.io`

O host é autorizado sem protocolo, caminho ou barra final. O caminho da aplicação será `/ENERGY-SOC-ACADEMY/`; ele não faz parte da lista de domínios autorizados. Não adicione domínios desconhecidos.

## 5. Roteiro de validação após publicação autorizada

Use somente contas e dados inventados, sem logs de clientes. Crie manualmente no Firebase Auth uma conta admin compatível com a UID fixa acima e uma conta separada de aluno. Para o aluno, crie `profiles/{uid}` pelo Console com `displayName` string, `role: "student"`, `active: true` e `createdAt`/`updatedAt` timestamps.

1. Abra `https://pierrohudson.github.io/ENERGY-SOC-ACADEMY/` e confirme que os arquivos da página, estilos, scripts e workers do Monaco carregam sem 404.
2. Faça login como admin. Confirme nome/role, crie um módulo e uma atividade com logs inteiramente fictícios (use apenas IPs reservados para documentação, como `192.0.2.0/24`, e domínios `example.net`). Publique conteúdo de teste somente se houver autorização explícita para gravar dados remotos.
3. Faça login como aluno. Confirme que apenas conteúdo publicado fica visível, que o gabarito/critério privado não aparece e que submissões de outra conta não são acessíveis. Envie uma resposta fictícia e confirme que a sessão continua Firebase, sem fallback para demo.
4. Volte ao admin, corrija manualmente a submissão e solicite revisão. Volte ao aluno e confirme feedback e histórico; confira que a tentativa original permanece preservada.
5. Repita acessos com sessão encerrada e conta inativa para confirmar negação de acesso. Remova os dados/contas temporários somente conforme o procedimento aprovado pelo responsável; as Rules bloqueiam exclusões via cliente.

Qualquer falha de autorização, gabarito visível, erro de asset ou comportamento Firebase inconsistente bloqueia a divulgação e deve ser resolvida antes de publicar para usuários. A validação de build em GitHub Actions não acessa Firebase remoto e não substitui esse roteiro.
