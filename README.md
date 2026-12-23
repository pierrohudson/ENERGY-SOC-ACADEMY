# Energy SOC Academy

Plataforma web em português para formação de analistas SOC. A implementação atual cobre a **Fase 2: laboratório de aprendizagem em modo de demonstração local**.

## Requisitos

- Node.js 22.13+ ou 24+
- npm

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

## Limites de segurança do modo local

Este modo serve apenas para testar interface e aprendizagem. Alternar entre os perfis de demonstração não é autenticação nem autorização. Qualquer pessoa com acesso ao navegador pode inspecionar ou modificar dados do `localStorage`; não armazene informação real ou sensível. As validações do aplicativo preservam a resposta enviada e as avaliações no fluxo normal, mas não substituem autorização e RLS no backend.

Logs iniciais, IPs, domínios, usuários e respostas são fictícios. Não foram adicionadas credenciais e nenhum serviço Supabase está configurado. `.env.example` está reservado para integração futura.
