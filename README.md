# TaskFlow

Aplicação de gestão de tarefas com foco em fluxo de trabalho real: projetos, sprints, backlog e Kanban com métricas de produtividade.

## Visão geral

O TaskFlow é um board Kanban em React + TypeScript com persistência local e experiência completa de planejamento diário:

- gestão de múltiplos projetos;
- organização por sprints e backlog;
- tarefas com prioridade, tags, prazo e dependências;
- dashboard com métricas e gráfico;
- importação/exportação de tarefas em JSON.

## Funcionalidades implementadas

### Projetos e sprints

- Criar e excluir projetos (com seleção de projeto ativo).
- Criar sprints por projeto.
- Alternar sprint ativa e mover tarefas entre sprint/backlog.
- Exclusão de projeto com realocação segura das tarefas.

### Gestão de tarefas

- CRUD completo de tarefas.
- Status: `todo`, `inProgress`, `done`.
- Prioridade: `high`, `medium`, `low`.
- Tags (com normalização e remoção de duplicadas).
- Prazo (`dueAt`) com validação.
- Dependências entre tarefas.
- Subtarefas/checklist com marcação de concluída.
- Comentários por tarefa.
- Histórico de alterações (status, prioridade, sprint, comentários etc.).

### Kanban, filtros e produtividade

- Board Kanban com drag-and-drop (`@dnd-kit`).
- Reordenação manual dentro das colunas.
- Busca por título, descrição e tags.
- Filtros por status e prioridade.
- Ordenação por manual, prioridade ou mais recentes.
- Dashboard com KPIs e gráfico (`Chart.js` + `react-chartjs-2`).
- Indicador de streak de dias com tarefas concluídas.

### Experiência e dados

- Tema dark/light com persistência e respeito a `prefers-color-scheme`.
- Toasts de feedback para ações do usuário.
- Seed inicial automática para demonstração.
- Persistência em `localStorage` via camada de API assíncrona.
- Exportação e importação de tarefas em JSON.

## Tecnologias

- React 19
- TypeScript
- Vite
- CSS
- `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities`
- `chart.js` e `react-chartjs-2`

## Como executar localmente

### Pré-requisitos

- Node.js 20+ (recomendado)
- npm 10+

### Passos

```bash
npm install
npm run dev
```

Acesse a URL exibida no terminal (normalmente `http://localhost:5173`).

## Scripts disponíveis

- `npm run dev` - inicia ambiente de desenvolvimento.
- `npm run build` - gera build de produção.
- `npm run preview` - executa preview local do build.
- `npm run lint` - roda lint do projeto.

## Estrutura de pastas (resumo)

- `src/api/tasksApi.ts` - camada de persistência e regras de negócio.
- `src/components/` - componentes de interface (board, formulário, dashboard, modal).
- `src/importExport/` - importação/exportação em JSON.
- `src/productivity/` - cálculo de streak e indicadores.
- `src/theme/` - gerenciamento de tema.
- `src/toasts/` - feedback visual de ações.
- `src/types/` - contratos de domínio (task, project, sprint).

## Fluxo de uso recomendado

1. Crie ou selecione um projeto.
2. Crie uma sprint (opcional) e defina foco da iteração.
3. Cadastre tarefas com prioridade, tags e prazo.
4. Organize no backlog/sprint e mova no Kanban conforme progresso.
5. Acompanhe métricas no dashboard e revise histórico/comentários quando necessário.
