# Roadmap

- [x] **Fase 1 — Fundação:** estrutura React/TypeScript/Vite, identidade visual, navegação, tema claro/escuro e contratos iniciais.
- [x] **Fase 2 — Demonstração local e laboratório:** cadastro/edição/liberação de atividades, associação a módulos, logs JSON/TXT, perguntas e critérios, respostas discursivas, rascunhos, tentativas versionadas, correção manual, feedback, revisão e persistência local.
- [x] **Fase 3 — Fundação Firebase:** modelo Firestore, Security Rules deny-by-default, Auth nativo por e-mail/senha em módulo isolado, dados privados separados, isolamento por aluno, integridade/imutabilidade e testes preparados para Emulator. Não configurado projeto remoto, não implantado e não conectado à UI.
- [ ] **Fase 4 — Integração:** integrar Auth e repositórios Firebase à interface somente após autorização explícita; manter a demonstração local independente.
- [ ] **Fase 5 — Validação e operação:** executar testes do Emulator em ambiente disponível, avaliar auditoria/retenção e preparação de hospedagem futura somente mediante autorização.

Esta demonstração local continua sem controles de segurança para múltiplos usuários. A camada Firebase da Fase 3 é apenas uma fundação versionada: suas regras ainda não foram executadas no Emulator e nenhum projeto remoto foi configurado.
