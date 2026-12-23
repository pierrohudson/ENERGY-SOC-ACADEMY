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

## Antes de produção

- Implementar autenticação e autorização de backend; a persona e o papel não podem ser escolhidos pelo cliente.
- Aplicar RLS em todas as tabelas aplicáveis, incluindo isolamento de respostas e gabaritos.
- Impedir que alunos alterem respostas enviadas, avaliações, notas e perfis por políticas no servidor/banco, não somente pela UI.
- Manter gabaritos inacessíveis a alunos e chaves administrativas fora do frontend.
- Criar testes de integração de RLS/autorização com identidades distintas, auditoria confiável, validação de uploads e política de retenção.
- Configurar Supabase somente após aprovação da fase correspondente.
