# Regras para agentes

- Nunca inclua segredos, credenciais, cookies ou dados pessoais no Git, testes ou logs.
- Testes usam dados sintéticos; nunca faça operações de escrita na API ou em produção.
- Migrações do banco devem ser novas e ficar em `sql/`; não edite migrações já aplicadas.
- Rode `npm test` antes de abrir ou atualizar um PR.
- Mantenha mudanças pequenas, compatíveis com Node.js 20+ e explique impacto e validação no PR.
- Não adicione comentários ao código.
