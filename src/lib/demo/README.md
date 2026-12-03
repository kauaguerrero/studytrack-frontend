# Demo de marketing

Organização: **Study Track / Marketing**, slug `study-track-marketing`.

- Founder: `/partners/study-track-marketing/dashboard`
- Aluno: `/partners/study-track-marketing/student/dashboard`

O acesso continua usando a autenticação e as permissões existentes. Um admin pode
usar o seletor de visão da organização para apresentar os dois portais.

## Preparar ou atualizar a organização

Na raiz do frontend, com as variáveis de ambiente do Supabase configuradas:

```sh
node scripts/seed-marketing-demo.mjs
```

O comando é idempotente e recusa atualizar uma organização real com o mesmo slug.
Atualiza somente a organização demo e seu `demo_stats`; não cria usuários de
autenticação, cobranças ou registros de estudo para pessoas reais. A publicação
do frontend é necessária para disponibilizar os módulos demonstrativos novos.

## Dados e comportamento

`buildDemoStatsSeed` mantém o elenco de 27 alunos e os contratos já atendidos pelo
backend. `fixtures.ts` complementa os módulos recentes com datas relativas ao dia
atual em Brasília e assuntos do catálogo oficial. Os materiais são PDFs autorais
em `public/demo`; para regenerá-los, execute `node scripts/generate-demo-materials.mjs`.

`DemoApiProvider` cria um transporte por organização apenas quando `is_mock` é
verdadeiro. Os componentes usam `useOrgFetch` ou os adaptadores de `hooks.ts`.
Fora da demo, os clientes de produção continuam responsáveis pelas requisições.
O transporte nunca modifica o `fetch` global.

Cronograma, lista mágica e sua sessão de questões, flashcards, materiais e
anotações, listas de questões, turmas, avisos, calendário, links, timer, planos,
resultados externos e métricas de aulas ao vivo têm dados de demonstração.
As interações suportadas ficam na memória do portal e voltam ao estado inicial
ao recarregar a página. Ações sem implementação retornam erro explícito, sem
encaminhar a operação para serviços externos. Não há provisionamento de sala
de vídeo, execução de IA, upload para R2 ou cobrança real nesses adaptadores.

## Validação

```sh
npx vitest run --maxWorkers=1 src/__tests__/demo
npx tsc --noEmit
```

Ao alterar contratos, confira também as suítes dos módulos afetados e abra o
portal local nas duas visões. Novas telas devem adotar o transporte da organização
e ter fixtures compatíveis com a resposta da API usada pela tela.
