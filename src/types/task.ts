export type TaskStatus = 'todo' | 'inProgress' | 'done'

export type TaskPriority = 'high' | 'medium' | 'low'

export type Subtask = {
  id: string
  title: string
  done: boolean
  createdAt: string
}

export type TaskComment = {
  id: string
  text: string
  createdAt: string
}

export type TaskHistoryItem = {
  id: string
  type:
    | 'created'
    | 'updated'
    | 'statusChanged'
    | 'priorityChanged'
    | 'sprintChanged'
    | 'dependenciesChanged'
    | 'subtaskAdded'
    | 'subtaskToggled'
    | 'subtaskDeleted'
    | 'commentAdded'
  message: string
  createdAt: string
}

export type Task = {
  id: string
  projectId: string
  sprintId?: string
  title: string
  description?: string
  status: TaskStatus
  priority: TaskPriority
  tags: string[]
  dependencies: string[]
  subtasks: Subtask[]
  comments: TaskComment[]
  history: TaskHistoryItem[]
  dueAt?: string
  order: number
  createdAt: string
  updatedAt: string
  completedAt?: string
}

export type TaskCreateInput = {
  projectId?: string
  title: string
  description?: string
  status: TaskStatus
  priority: TaskPriority
  tags?: string[]
  dueAt?: string
  sprintId?: string
  dependencies?: string[]
}

export type TaskUpdateInput = Partial<TaskCreateInput> & {
  title?: string
  description?: string
  order?: number
}
