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

## Fundação Firebase da Fase 3 (não conectada à interface)

- O login previsto usa somente Firebase Auth nativo por e-mail/senha; a persistência local do SDK mantém e restaura a sessão no navegador, e `signOutCurrentUser` encerra a sessão.
- Não há cadastro público, username/PIN, links de acesso por e-mail, autenticação personalizada, Cloud Functions ou Admin SDK no frontend. Contas são criadas manualmente no Firebase Console.
- Cada conta exige `profiles/{uid}` ativo e previamente autorizado. O administrador provisiona perfis de alunos e pode desativá-los. A autenticação sozinha não concede leitura de conteúdo ou submissão.
- `firestore.rules` nega por padrão; aluno só acessa conteúdo publicado e seu próprio perfil/submissões/avaliações. Snapshots de versões publicadas continuam legíveis após versões novas; apenas novos rascunhos exigem a versão atual, enquanto rascunhos existentes podem ser enviados com o snapshot original. O documento com critérios de resposta é separado e inacessível a alunos. Versões publicadas, submissões enviadas e avaliações são imutáveis pelas regras.
- O UID administrativo `TiWLittc21VFqIHYUp2Qjm7juwz2` está configurado literalmente nas Rules. O perfil correspondente ainda precisa ser provisionado como `admin` ativo no Console; os testes substituem o UID em memória por `fake-admin-emulator`.
- Regras de perfis e documentos são controles do Firestore, não da UI. A camada de autenticação Firebase é um módulo isolado e ainda não é usada pela aplicação, que segue sendo a demonstração local.

### Limites da validação e auditoria

- Pré-requisitos verificados neste Windows: Node.js `v24.21.0`, npm `12.2.0`; Firebase CLI e Java ausentes. O Firestore Emulator requer Node.js 22+, Firebase CLI mínimo 8.14.0 e JDK 25+; Docker não é requisito. Nenhuma infraestrutura foi instalada.
- Os testes em `tests/security/firestore.rules.test.ts` exercitam o Emulator, mas não foram executados nesta máquina porque Firebase CLI e Java não estão disponíveis. Não se declara as Rules validadas em runtime; após disponibilizar os pré-requisitos manualmente, rode `firebase emulators:exec --project demo-energy-soc-academy --only firestore "npm run test:security"` em PowerShell na raiz do worktree.
- O workflow `.github/workflows/firebase-validation.yml` automatiza typecheck, unit tests por configuração explícita, Rules no Emulator, zero testes ignorados e build em push à branch da Fase 3 ou `workflow_dispatch`. Usa Ubuntu hospedado, Node 24, Eclipse Temurin JDK 25 e Firebase CLI `16.0.1`; permissão `contents: read`, sem secrets nem login. A suíte dedicada falha quando não encontra `FIRESTORE_EMULATOR_HOST`.
- Rules verificam os IDs de pergunta permitidos e se uma tentativa enviada inclui todas as chaves esperadas, mas não conseguem iterar e tipar cada valor em um mapa de respostas com chaves dinâmicas. Validar que cada valor é texto fica limitado ao cliente neste modelo; não use isso como garantia de sanitização ou conteúdo.
- Sem Cloud Functions/Admin SDK, os registros criados por clientes não formam auditoria inviolável. Eventos client-side podem ser falsificados/omitidos pelo próprio cliente; administradores podem alterar dados que as Rules autorizam. Para evidência auditável ou checagens server-side mais fortes seria necessário outro escopo aprovado.
- Nenhum projeto remoto foi selecionado, configurado ou implantado. `firebase.json` serve apenas ao Emulator; nenhum plano pago é necessário para executar a configuração local pretendida. Esta fase não habilita Blaze ou serviços pagos.

## Antes de produção

- Provisionar o perfil do UID administrativo como `admin` ativo no Console e só publicar Rules após aprovação explícita.
- Para publicar após aprovação, selecionar o projeto autorizado no Firebase Console, abrir **Firestore Database → Rules**, copiar o conteúdo de `firestore.rules` com o UID real configurado, revisar e então publicar. Nenhuma publicação foi feita nesta fase.
- Integrar autenticação e repositórios Firebase à interface em uma fase futura; a persona e o papel não podem ser escolhidos pelo cliente.
- Executar a suíte do Emulator, revisar regras no projeto real autorizado e testar fluxos com identidades distintas antes de uso multiusuário.
- Planejar auditoria confiável, política de retenção e validação de dados fora do cliente, se e quando aprovadas.
- Não ativar Blaze, implantar regras nem configurar serviços remotos nesta fase.
