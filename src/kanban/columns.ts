import type { TaskStatus } from '../types/task'

export const COLUMNS: { id: TaskStatus; title: string }[] = [
  { id: 'todo', title: 'A fazer' },
  { id: 'inProgress', title: 'Em progresso' },
  { id: 'done', title: 'Concluído' },
]

