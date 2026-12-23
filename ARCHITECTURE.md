# Arquitetura

## Fase 2: demonstração local

SPA React + TypeScript + Vite. A fase adiciona um repositório local de demonstração em `src/data/demo/localAcademy.ts`, inicializado com conteúdo fictício e persistido no `localStorage`. Monaco Editor e seu worker JSON são carregados dinamicamente ao abrir a visualização; o editor está em modo somente leitura e o conteúdo do log não é executado nem tratado como HTML.

## Organização atual

- `src/app`: composição, navegação e seleção de persona demonstrativa.
- `src/features/lab`: telas de instrutor/aluno, edição de atividade, tentativas, correção e visualizador Monaco.
- `src/data/demo/seed.ts`: módulos, atividade Sophos XDR e perguntas estritamente fictícias.
- `src/data/demo/localAcademy.ts`: validação, transições de estado e persistência local.
- `src/data/repositories/academyRepository.ts`: contrato para os repositórios futuros.
- `src/lib/monaco.ts`: roteamento explícito dos workers do editor e linguagem JSON.
- `src/types`: entidades de domínio, snapshots de atividades/tentativas e avaliação.

## Fluxo e integridade

Editar uma atividade cria uma versão seguinte. Cada tentativa guarda um snapshot independente da versão de atividade, perguntas, critérios e logs originais. Rascunhos só podem ser editados enquanto estiverem em estado `draft`; o envio exige respostas preenchidas e bloqueia edição pelo fluxo normal. A avaliação é registrada uma vez por tentativa, com notas por pergunta, nota final de 0 a 10 e feedback. Solicitar revisão preserva a tentativa original e inicia outra, vinculada à anterior e com o mesmo snapshot.

Eventos locais registram criação/edição de atividades, rascunhos, envio, avaliação e solicitação de revisão. Eles ajudam a demonstrar histórico; não são trilha de auditoria inviolável.

## Limites e evolução

O seletor aluno/instrutor alterna apenas a visualização de demonstração. O frontend e o navegador não são fronteiras de segurança; os dados locais não têm isolamento contra acesso manual. A próxima fase deverá definir autorização de servidor, esquema relacional, RLS e testes de políticas antes de qualquer uso multiusuário real. Esta implementação não configura nem acessa Supabase.
