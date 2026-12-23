# Roadmap

- [x] **Fase 1 — Fundação:** estrutura React/TypeScript/Vite, identidade visual, navegação, tema claro/escuro e contratos iniciais.
- [x] **Fase 2 — Demonstração local e laboratório:** cadastro/edição/liberação de atividades, associação a módulos, logs JSON/TXT, perguntas e critérios, respostas discursivas, rascunhos, tentativas versionadas, correção manual, feedback, revisão e persistência local.
- [x] **Fase 3 — Fundação Firebase:** modelo Firestore, Security Rules deny-by-default, Auth nativo por e-mail/senha em módulo isolado, dados privados separados, isolamento por aluno, integridade/imutabilidade e testes preparados para Emulator. Não configurado projeto remoto, não implantado e não conectado à UI.
- [ ] **Fase 4 — Integração:** login Firebase Auth, sessão persistente, perfis/roles ativos, módulos, atividades versionadas, submissões, correções por questão, revisão vinculada e histórico; modo local explicitamente separado; Pages preparada sob `/ENERGY-SOC-ACADEMY/`; Actions com unit, Rules e Auth/Firestore Emulator. A conclusão depende do workflow Actions da branch.
- [ ] **Fase 5 — Validação e operação:** provisionar configuração futura e contas no Console, revisar Rules no Emulator, avaliar auditoria/retenção e considerar publicação/deploy somente mediante autorização explícita. Nenhuma operação remota está incluída na Fase 4.

Esta demonstração local continua sem controles de segurança para múltiplos usuários. O portal Firebase usa Firestore Rules, mas só pode ser conectado com configuração futura fornecida pelo responsável. A Fase 4 não configura ou acessa projeto remoto, não publica Rules nem faz deploy; validação é feita pelo GitHub Actions nos Emulators com IDs `demo-*`.
