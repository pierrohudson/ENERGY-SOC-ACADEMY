# Changelog

## Trilha de aprendizado por aluno

- Nova página "Trilha": o admin adiciona cursos externos (com link e fornecedor) ou módulos da plataforma, escolhendo todos os alunos ativos ou apenas alguns.
- O aluno envia o certificado por link ou upload de arquivo (Storage em `students/{uid}/trail/{itemId}/…`); o admin marca como concluído ou desmarca, e pode remover o aluno da trilha.
- Novas operações `createTrailItem`, `assignTrailItem`, `unassignTrailAssignment`, `submitTrailCertificate` e `reviewTrailAssignment` no repositório local e Firebase; `firestore.rules` protege `trailItems` e `students/{uid}/trail` (aluno só envia certificado; admin revisa). As Rules precisam ser publicadas manualmente no Firebase Console.

## Exclusão de tentativa enviada

- Admin pode excluir uma tentativa enviada na tela Desempenho (com confirmação), removendo também a avaliação, se houver — tentativas erradas não derrubam mais a média do aluno.
- Nova operação `deleteSubmission` no repositório local e Firebase; `firestore.rules` permite o admin excluir a submissão junto com `evaluation/final` e `answers` no mesmo batch. As Rules precisam ser publicadas manualmente no Firebase Console.

## Edição e exclusão de avaliação após o envio

- Instrutor pode editar nota e comentários (por questão e gerais) de uma tentativa já corrigida, solicitar nova tentativa a partir da correção existente ou excluir a avaliação, devolvendo a tentativa à fila de correção.
- Novas operações `updateEvaluation` e `deleteEvaluation` no repositório local e Firebase; `firestore.rules` permite update/delete de `evaluation/final` e `answers` quando a submissão está `reviewed`/`revision_requested`, e retorno a `submitted` ao excluir. As Rules precisam ser publicadas manualmente no Firebase Console.
- Nova seção "Tentativas corrigidas" na tela do instrutor para reabrir correções. Nenhum deploy foi feito.

## Restilização visual (sem alteração de backend)

- Nova identidade visual em `src/styles.css`: fonte Manrope carregada no `index.html`, tokens de cor/sombra/raio refinados, sidebar com gradiente e navegação ativa em destaque, topbar fixa com desfoque, cards e painéis com elevação e hover, botões primários em gradiente, formulários e visualizador de logs modernizados.
- Preservadas todas as classes, fluxos, dados fictícios e regras de autorização; nenhum arquivo de backend, Firebase, Firestore Rules ou `localStorage` foi alterado.
- `tailwind.config.js` passa a usar `darkMode: 'class'` e a fonte padrão Manrope. Respeita `prefers-reduced-motion` e mantém foco visível para teclado.

## Upload de arquivos nos recursos de módulo

- Admin pode enviar arquivo (vídeo, PDF, imagem, documento, planilha, apresentação ou compactado) direto do formulário de recurso; o arquivo vai para o Firebase Storage (`modules/{moduleId}/resources/…`) e a URL de download vira o recurso, abrindo dentro da plataforma quando pré-visualizável.
- Upload limitado a 20 MB e tipos permitidos, validados no frontend e nas novas `storage.rules` (somente admin ativo grava; qualquer usuário autenticado lê). `storage.rules` precisa ser publicada manualmente no Firebase Console, junto com as Rules do Firestore.
- Nenhuma Rules foi publicada e nenhum deploy foi feito.

## Recursos de módulo (arquivos, vídeos e links)

- Admin pode adicionar até 20 recursos a um módulo: vídeos (YouTube/Vimeo ou arquivo direto), arquivos (PDF, imagem, documentos) e links externos, com título e descrição opcional.
- Vídeos do YouTube/Vimeo abrem embutidos na plataforma; vídeos diretos usam player HTML5; PDFs e imagens são pré-visualizados inline; demais recursos abrem em nova aba.
- Tipo do recurso é detectado automaticamente pela URL (vídeo, arquivo ou link) e pode ser ajustado manualmente; `resources` é validado no repositório e nas Security Rules sem afrouxar autorização.
- Nenhuma Rules foi publicada e nenhum deploy foi feito.

## Soft delete administrativo de conteúdo

- Botões vermelhos com confirmação permitem ao admin ocultar módulos e atividades, inclusive arquivados; `deletedAt` preserva snapshots, tentativas, notas e respostas.
- Conteúdo excluído some das listagens e não aceita novas tentativas; Security Rules impedem aluno de alterar `deletedAt` e impedem restauração após exclusão.
- Validado em Firestore/Auth Emulators; nenhuma Rules foi publicada e nenhum deploy foi feito.

## Cadastro automatizado de alunos

- Admin cadastra nome, usuário e senha; Auth secundário cria `username@energy-soc-academy.invalid`, e o Auth principal grava o perfil sem encerrar a sessão admin.
- Login Firebase aceita usuário ou e-mail. Duplicidades são informadas e falha parcial Auth/Firestore exibe UID e orientação de reconciliação manual.
- Nenhum serviço pago, Rules, projeto remoto ou produção foi alterado.

## Validação local

- Typecheck, 23 testes unitários e build concluídos nesta branch; build mantém aviso existente de chunk >500 kB.

## Changelog

## Arquivamento administrativo de módulos e atividades

- Adicionado arquivamento/restauração reversível para módulos e atividades no painel admin; conteúdo arquivado sai da disponibilidade para novos alunos, mantendo snapshots e histórico autorizado.
- Preservado estado publicado anterior na restauração. Arquivar módulos/atividades não exclui documentos ou subcoleções.
- Exclusão definitiva continua bloqueada na UI, repositório e Security Rules por não haver garantia segura de ausência de dependências/histórico.
- Adicionados testes de regressão de Rules e operações admin; nenhuma Rules foi publicada.

## Melhorias de atividades, desempenho e gerenciamento de alunos

- Atividades aceitam zero logs; novos exercícios podem ser teóricos, com perguntas mantidas independentemente das evidências. O Monaco só aparece quando há logs.
- Desempenho permite expandir tentativas para consultar respostas, nota individual por questão, feedback individual/geral e histórico.
- Adicionado menu administrativo de alunos: consulta, cadastro/edição do perfil Firestore por UID Auth existente e ativação/desativação. Não cria contas Auth.
- Indicadores admin consolidados, histórico detalhado e identificação de aluno por nome/UID na fila de correção.
- Textos de armazenamento local/dados fictícios ficam restritos ao modo demonstrativo. Security Rules existentes não foram alteradas.
- Testes locais usam exclusivamente dados fictícios; validação Auth/Firestore Emulator depende do GitHub Actions, pois Firebase CLI não está instalada neste Codespace.

## Correção de login admin e banco Firestore vazio


- Substituída a consulta administrativa `collectionGroup('submissions')`, negada pelas Rules de caminho atuais, por consultas por perfil e UID sem alterar Rules.
- Adicionado teste no Emulator com somente perfil admin, que verifica a negação exata `permission-denied` do collection group e o carregamento vazio pela abordagem corrigida; adicionado teste de logout na tela de erro.

## 0.5.0 — Fase 5 Pages preparada

- Produção inicia no portal Firebase e mantém a demonstração local como entrada do modo de desenvolvimento; validação de bundle impede inclusão de fixtures/gabaritos demo, UID administrativo e credenciais de teste.
- GitHub Actions valida typecheck, suites unitária, Security Rules e integração nos Emulators sem skips, e build sob `/ENERGY-SOC-ACADEMY/`, incluindo assets e workers Monaco.
- Documentados os nomes das Actions Variables, perfil administrativo esperado, conteúdo de Rules mantido em `firestore.rules`, domínio autorizado e roteiro de verificação com contas fictícias.
- Publicação Pages preparada somente por disparo manual `workflow_dispatch` com `publish=true` na branch Fase 5, após validação e configuração Firebase completa, via environment `github-pages`. Push e o padrão `publish=false` apenas validam; Rules não são publicadas.
- Documentados a seleção de GitHub Actions em Pages, proteção do environment com revisores e restrições de branch, e o fluxo de publicação manual. A implementação não executou deploy, não publicou Rules nem alterou dados remotos.

## 0.4.0 — Fase 4 Firebase

- Integrado portal Firebase explicitamente selecionado com Auth e-mail/senha, sessão persistente, logout e perfil/role ativo; sem cadastro público e sem fallback para `localStorage`.
- Integrados módulos, atividades com versões imutáveis, logs JSON/TXT, perguntas públicas e critérios privados, rascunhos, envios, correção, avaliação por questão, revisão vinculada e histórico individual.
- Estendidas Firestore Rules e tipos para pontuação privada por pergunta, avaliações imutáveis e revisões somente a partir de tentativa avaliada e revisão solicitada; tentativas antigas permanecem preservadas.
- Restringida leitura de versões históricas a alunos com submissão própria vinculada por marcador imutável, sem expor conteúdo de atividades ocultas de outros alunos.
- Adicionados testes de publicação/admin, isolamento, Auth + Firestore Emulator e fluxo aluno/admin com dados e projeto `demo-*`.
- Preparada base Vite para `/ENERGY-SOC-ACADEMY/` no GitHub Actions; workflow de validação da Fase 4 exige suites unitária, Security Rules e integração sem skips, typecheck e build.
- Nenhum `.env.local` foi criado, nenhum Firebase remoto ou serviço pago foi acessado/configurado, Rules não foram publicadas e GitHub Pages não foi implantado.

## 0.3.0 — Fase 3 Firebase

- Adicionada fundação modular Firebase Auth por e-mail/senha, sessão persistente no navegador, logout e exigência de perfil Firestore previamente autorizado e ativo; sem cadastro público.
- Configurado nas Rules o UID administrativo autorizado; testes usam UID de administrador fictício com substituição em memória.
- Adicionado modelo Firestore e conjunto de Rules deny-by-default com UID administrativo explícito, isolamento entre alunos, gabaritos/critério privados, versões publicadas imutáveis, submissões e avaliações únicas.
- Adicionados testes de Security Rules para execução no Firestore Emulator, configuração local mínima e dependências de teste.
- Separada a leitura de snapshots publicados da seleção de versão para novos rascunhos; tentativas já iniciadas permanecem vinculadas à versão original após nova publicação.
- Adicionados casos de regressão para snapshots históricos, envio de rascunho antigo, acesso anônimo e tentativa de aluno alterar o próprio perfil.
- Documentados provisionamento manual de contas, limites de auditoria client-side e validações que Security Rules não conseguem garantir para valores dinâmicos.
- Adicionada configuração Firebase Web local ignorada pelo Git e instruções Windows para Emulator e publicação manual de Rules somente após aprovação.
- Adicionado workflow GitHub Actions para validar Fase 3 com Emulator, CLI fixada e falha explícita caso qualquer teste de Rules seja ignorado.
- Firebase CLI e Java não estavam disponíveis, então os testes do Emulator não foram executados. Nenhum projeto remoto, plano Blaze, serviço pago ou deploy foi configurado; interface e demonstração local permanecem desconectadas.

## 0.2.0 — Fase 2

- Implementado cadastro, edição, associação a módulos e liberação local de atividades.
- Adicionadas importação e edição de logs JSON/TXT, Monaco Editor local em modo somente leitura com numeração, busca e destaque, mantendo o texto original.
- Adicionadas perguntas discursivas, pontos, critérios de avaliação, rascunhos, envio e correção manual com notas/comentários.
- Tentativas preservam versões de atividade, logs, perguntas e respostas; respostas enviadas e avaliações não são editáveis pelo fluxo da aplicação, e revisão cria nova tentativa.
- Criada atividade fictícia de Sophos XDR e persistência local no navegador com seleção clara do modo de demonstração.
- Atualizados testes do fluxo completo, documentação e roadmap.
- Nenhum serviço externo ou Supabase foi configurado.

## 0.1.0 — Fase 1

- Criada a base React, TypeScript e Vite com configuração de Tailwind CSS.
- Adicionadas navegação inicial, layout responsivo e alternância de tema.
- Incluídos tipos e contrato inicial de repositório para evolução futura.
- Adicionados testes da interface e documentos iniciais do projeto.
- As telas exibem somente dados fictícios; não há integração ou persistência externa.
