import type { Task, TaskCreateInput, TaskUpdateInput } from '../types/task'
import type { Project } from '../types/project'
import type { Sprint } from '../types/sprint'
import { createId } from '../utils/id'

const STORAGE_KEY = 'taskflow.tasks.v1'

type Db = {
  projects: Project[]
  sprints: Sprint[]
  activeProjectId: string
  tasks: Task[]
}

function nowIso() {
  return new Date().toISOString()
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function readDb(): Db {
  const raw = localStorage.getItem(STORAGE_KEY)
  if (!raw) return { projects: [], sprints: [], activeProjectId: '', tasks: [] }
  try {
    const parsed = JSON.parse(raw) as Partial<Db>
    if (!parsed?.tasks || !Array.isArray(parsed.tasks)) {
      return { projects: [], sprints: [], activeProjectId: '', tasks: [] }
    }
    return parsed
      ? {
          projects: Array.isArray(parsed.projects) ? parsed.projects : [],
          sprints: Array.isArray(parsed.sprints) ? parsed.sprints : [],
          activeProjectId: typeof parsed.activeProjectId === 'string' ? parsed.activeProjectId : '',
          tasks: parsed.tasks,
        }
      : { projects: [], sprints: [], activeProjectId: '', tasks: [] }
  } catch {
    return { projects: [], sprints: [], activeProjectId: '', tasks: [] }
  }
}

function writeDb(db: Db) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(db))
}

function ensureOrder(db: Db) {
  let changed = false
  const used = new Set<number>()
  for (const t of db.tasks) {
    if (typeof t.order !== 'number' || used.has(t.order)) {
      t.order = Date.now() + Math.floor(Math.random() * 100000)
      changed = true
    }
    used.add(t.order)
  }
  if (changed) writeDb(db)
}

function normalizeTags(tags: unknown): string[] {
  if (!Array.isArray(tags)) return []
  const clean = tags
    .filter((t) => typeof t === 'string')
    .map((t) => t.trim())
    .filter(Boolean)
  const seen = new Set<string>()
  const out: string[] = []
  for (const t of clean) {
    const key = t.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(t)
  }
  return out.slice(0, 8)
}

function normalizeDueAt(dueAt: unknown): string | undefined {
  if (typeof dueAt !== 'string') return undefined
  const dt = new Date(dueAt)
  if (Number.isNaN(dt.getTime())) return undefined
  return dt.toISOString()
}

function ensureProjects(db: Db) {
  let changed = false
  if (!Array.isArray(db.projects)) {
    db.projects = []
    changed = true
  }

  if (db.projects.length === 0) {
    const project: Project = {
      id: createId('prj'),
      name: 'Projeto Principal',
      createdAt: nowIso(),
      updatedAt: nowIso(),
    }
    db.projects = [project]
    db.activeProjectId = project.id
    changed = true
  }

  if (!db.projects.some((p) => p.id === db.activeProjectId)) {
    db.activeProjectId = db.projects[0].id
    changed = true
  }

  if (changed) writeDb(db)
}

function ensureSprints(db: Db) {
  if (!Array.isArray(db.sprints)) {
    db.sprints = []
    writeDb(db)
    return
  }
  // Migrate sprints that don't have a status yet (backwards compatibility)
  let changed = false
  for (const s of db.sprints) {
    if (!s.status) {
      // Heuristic: if there's already an 'active' sprint, set others to 'planned'
      // Otherwise, the first sprint without status becomes 'active' if none is active
      const alreadyHasActive = db.sprints.some(
        (x) => x.id !== s.id && x.status === 'active',
      )
      s.status = alreadyHasActive ? 'planned' : 'active'
      changed = true
    }
  }
  if (changed) writeDb(db)
}

function ensureTaskFields(db: Db) {
  let changed = false
  const fallbackProjectId = db.activeProjectId || db.projects[0]?.id || ''
  for (const t of db.tasks) {
    if (typeof t.projectId !== 'string' || !t.projectId.trim()) {
      t.projectId = fallbackProjectId
      changed = true
    }

    if (!Array.isArray(t.tags)) {
      t.tags = []
      changed = true
    } else {
      const norm = normalizeTags(t.tags)
      if (JSON.stringify(norm) !== JSON.stringify(t.tags)) {
        t.tags = norm
        changed = true
      }
    }

    if (t.dueAt !== undefined) {
      const normDue = normalizeDueAt(t.dueAt)
      if (normDue !== t.dueAt) {
        t.dueAt = normDue
        changed = true
      }
    }

    if (!Array.isArray(t.dependencies)) {
      t.dependencies = []
      changed = true
    } else {
      t.dependencies = t.dependencies.filter(Boolean)
    }

    if (!Array.isArray(t.subtasks)) {
      t.subtasks = []
      changed = true
    }

    if (!Array.isArray(t.comments)) {
      t.comments = []
      changed = true
    }

    if (!Array.isArray(t.history)) {
      t.history = []
      changed = true
    }
  }
  if (changed) writeDb(db)
}

function addHistory(task: Task, type: Task['history'][number]['type'], message: string) {
  task.history.unshift({
    id: createId('hst'),
    type,
    message,
    createdAt: nowIso(),
  })
}

export async function listTasks(): Promise<Task[]> {
  await sleep(120)
  const db = readDb()
  ensureProjects(db)
  ensureSprints(db)
  ensureOrder(db)
  ensureTaskFields(db)
  return db.tasks
}

export async function listProjects(): Promise<Project[]> {
  await sleep(90)
  const db = readDb()
  ensureProjects(db)
  ensureSprints(db)
  return db.projects
}

export async function listSprints(projectId: string): Promise<Sprint[]> {
  await sleep(90)
  const db = readDb()
  ensureProjects(db)
  ensureSprints(db)
  return db.sprints.filter((s) => s.projectId === projectId)
}

export async function getActiveProjectId(): Promise<string> {
  await sleep(70)
  const db = readDb()
  ensureProjects(db)
  return db.activeProjectId
}

export async function setActiveProject(projectId: string): Promise<void> {
  await sleep(70)
  const db = readDb()
  ensureProjects(db)
  if (!db.projects.some((p) => p.id === projectId)) {
    throw new Error('Projeto não encontrado')
  }
  db.activeProjectId = projectId
  writeDb(db)
}

export async function createProject(name: string): Promise<Project> {
  await sleep(120)
  const db = readDb()
  ensureProjects(db)
  const clean = name.trim()
  if (clean.length < 2) throw new Error('Nome do projeto muito curto')
  if (db.projects.some((p) => p.name.toLowerCase() === clean.toLowerCase())) {
    throw new Error('Já existe um projeto com esse nome')
  }
  const p: Project = {
    id: createId('prj'),
    name: clean,
    createdAt: nowIso(),
    updatedAt: nowIso(),
  }
  db.projects.push(p)
  db.activeProjectId = p.id
  writeDb(db)
  return p
}

export async function createSprint(projectId: string, name: string, goal?: string): Promise<Sprint> {
  await sleep(120)
  const db = readDb()
  ensureProjects(db)
  ensureSprints(db)
  if (!db.projects.some((p) => p.id === projectId)) {
    throw new Error('Projeto não encontrado')
  }
  const clean = name.trim()
  if (clean.length < 2) throw new Error('Nome da sprint muito curto')
  const sprint: Sprint = {
    id: createId('spr'),
    projectId,
    name: clean,
    goal: goal?.trim() || undefined,
    status: 'planned',
    createdAt: nowIso(),
    updatedAt: nowIso(),
  }
  db.sprints.push(sprint)
  writeDb(db)
  return sprint
}

/** Marca uma sprint como ativa. Só uma sprint pode estar ativa por projeto. */
export async function startSprint(sprintId: string): Promise<Sprint> {
  await sleep(140)
  const db = readDb()
  ensureProjects(db)
  ensureSprints(db)

  const sprint = db.sprints.find((s) => s.id === sprintId)
  if (!sprint) throw new Error('Sprint não encontrada')
  if (sprint.status === 'active') throw new Error('Sprint já está ativa')
  if (sprint.status === 'closed') throw new Error('Sprint encerrada não pode ser reiniciada')

  const alreadyActive = db.sprints.find(
    (s) => s.projectId === sprint.projectId && s.status === 'active',
  )
  if (alreadyActive) {
    throw new Error(`Encerre a sprint "${alreadyActive.name}" antes de iniciar uma nova`)
  }

  sprint.status = 'active'
  sprint.startedAt = nowIso()
  sprint.updatedAt = nowIso()
  writeDb(db)
  return sprint
}

export type CloseSprintResult = {
  sprint: Sprint
  doneCount: number
  movedCount: number
  destination: 'backlog' | string
}

/**
 * Encerra uma sprint ativa.
 * Tarefas não concluídas são movidas para `moveTasksTo`:
 *   - 'backlog'   → remove o sprintId das tarefas
 *   - '<sprintId>' → move para essa sprint
 */
export async function closeSprint(
  sprintId: string,
  moveTasksTo: string,
): Promise<CloseSprintResult> {
  await sleep(180)
  const db = readDb()
  ensureProjects(db)
  ensureSprints(db)
  ensureTaskFields(db)

  const sprint = db.sprints.find((s) => s.id === sprintId)
  if (!sprint) throw new Error('Sprint não encontrada')
  if (sprint.status === 'closed') throw new Error('Sprint já está encerrada')

  let targetSprintId: string | undefined
  if (moveTasksTo !== 'backlog') {
    const target = db.sprints.find((s) => s.id === moveTasksTo)
    if (!target) throw new Error('Sprint de destino não encontrada')
    if (target.projectId !== sprint.projectId)
      throw new Error('Sprint de destino pertence a outro projeto')
    if (target.id === sprintId) throw new Error('Destino não pode ser a própria sprint')
    targetSprintId = moveTasksTo
  }

  let doneCount = 0
  let movedCount = 0
  const now = nowIso()

  for (const task of db.tasks) {
    if (task.sprintId !== sprintId) continue
    if (task.status === 'done') {
      doneCount++
      continue
    }
    // Move incomplete task
    task.sprintId = targetSprintId
    task.updatedAt = now
    addHistory(
      task,
      'sprintChanged',
      targetSprintId
        ? `Movida para sprint "${db.sprints.find((s) => s.id === targetSprintId)?.name}" ao encerrar sprint`
        : 'Movida para backlog ao encerrar sprint',
    )
    movedCount++
  }

  sprint.status = 'closed'
  sprint.closedAt = now
  sprint.updatedAt = now
  writeDb(db)

  return { sprint, doneCount, movedCount, destination: moveTasksTo }
}

export async function deleteProject(projectId: string): Promise<void> {
  await sleep(120)
  const db = readDb()
  ensureProjects(db)
  const idx = db.projects.findIndex((p) => p.id === projectId)
  if (idx === -1) throw new Error('Projeto não encontrado')
  if (db.projects.length === 1) throw new Error('Não é possível excluir o único projeto')

  const target = db.projects.find((p) => p.id !== projectId)!
  db.projects = db.projects.filter((p) => p.id !== projectId)
  const sprintMap = new Map<string, string | undefined>()
  for (const sp of db.sprints) {
    if (sp.projectId === projectId) sprintMap.set(sp.id, undefined)
  }
  db.sprints = db.sprints.filter((s) => s.projectId !== projectId)
  db.tasks = db.tasks.map((t) =>
    t.projectId === projectId
      ? { ...t, projectId: target.id, sprintId: undefined }
      : sprintMap.has(t.sprintId ?? '')
        ? { ...t, sprintId: undefined }
        : t,
  )
  if (db.activeProjectId === projectId) db.activeProjectId = target.id
  writeDb(db)
}

export async function createTask(input: TaskCreateInput): Promise<Task> {
  await sleep(140)
  const db = readDb()
  ensureProjects(db)
  ensureSprints(db)
  ensureTaskFields(db)
  const projectId = input.projectId || db.activeProjectId
  if (!db.projects.some((p) => p.id === projectId)) {
    throw new Error('Projeto não encontrado')
  }
  const sprintId = input.sprintId
  if (sprintId && !db.sprints.some((s) => s.id === sprintId && s.projectId === projectId)) {
    throw new Error('Sprint inválida para este projeto')
  }

  const t: Task = {
    id: createId(),
    projectId,
    sprintId,
    title: input.title.trim(),
    description: input.description?.trim() || undefined,
    status: input.status,
    priority: input.priority,
    tags: normalizeTags(input.tags),
    dependencies: (input.dependencies ?? []).filter(Boolean),
    subtasks: [],
    comments: [],
    history: [],
    dueAt: normalizeDueAt(input.dueAt),
    order: Date.now() + Math.floor(Math.random() * 100000),
    createdAt: nowIso(),
    updatedAt: nowIso(),
    completedAt: input.status === 'done' ? nowIso() : undefined,
  }
  addHistory(t, 'created', 'Tarefa criada')
  db.tasks.unshift(t)
  writeDb(db)
  return t
}

export async function updateTask(id: string, patch: TaskUpdateInput): Promise<Task> {
  await sleep(140)
  const db = readDb()
  ensureProjects(db)
  ensureSprints(db)
  ensureTaskFields(db)
  const idx = db.tasks.findIndex((t) => t.id === id)
  if (idx === -1) throw new Error('Tarefa não encontrada')

  const current = db.tasks[idx]
  const nextStatus = patch.status ?? current.status
  const shouldComplete = current.status !== 'done' && nextStatus === 'done'
  const shouldUncomplete = current.status === 'done' && nextStatus !== 'done'
  const nextProjectId = patch.projectId ?? current.projectId
  const hasSprintKey = Object.prototype.hasOwnProperty.call(patch, 'sprintId')
  const nextSprintId = hasSprintKey ? patch.sprintId : current.sprintId
  if (
    nextSprintId &&
    !db.sprints.some((s) => s.id === nextSprintId && s.projectId === nextProjectId)
  ) {
    throw new Error('Sprint inválida para este projeto')
  }

  const updated: Task = {
    ...current,
    ...patch,
    title: patch.title !== undefined ? patch.title.trim() : current.title,
    description:
      patch.description !== undefined ? patch.description.trim() || undefined : current.description,
    tags: patch.tags !== undefined ? normalizeTags(patch.tags) : current.tags,
    dependencies:
      patch.dependencies !== undefined
        ? patch.dependencies.filter((d) => d !== id).filter(Boolean)
        : current.dependencies,
    sprintId: nextSprintId,
    dueAt: patch.dueAt !== undefined ? normalizeDueAt(patch.dueAt) : current.dueAt,
    status: nextStatus,
    projectId: nextProjectId,
    updatedAt: nowIso(),
    completedAt: shouldComplete ? nowIso() : shouldUncomplete ? undefined : current.completedAt,
  }

  if (patch.status !== undefined && patch.status !== current.status) {
    addHistory(updated, 'statusChanged', `Status alterado para ${patch.status}`)
  }
  if (patch.priority !== undefined && patch.priority !== current.priority) {
    addHistory(updated, 'priorityChanged', `Prioridade alterada para ${patch.priority}`)
  }
  if (patch.sprintId !== undefined && patch.sprintId !== current.sprintId) {
    addHistory(updated, 'sprintChanged', patch.sprintId ? 'Movida para sprint' : 'Movida para backlog')
  }
  if (patch.dependencies !== undefined) {
    addHistory(updated, 'dependenciesChanged', 'Dependências atualizadas')
  }
  if (
    patch.title !== undefined ||
    patch.description !== undefined ||
    patch.tags !== undefined ||
    patch.dueAt !== undefined
  ) {
    addHistory(updated, 'updated', 'Detalhes da tarefa atualizados')
  }

  db.tasks[idx] = updated
  writeDb(db)
  return updated
}

export async function deleteTask(id: string): Promise<void> {
  await sleep(120)
  const db = readDb()
  db.tasks = db.tasks.filter((t) => t.id !== id)
  writeDb(db)
}

export async function addTaskComment(taskId: string, text: string): Promise<Task> {
  await sleep(100)
  const db = readDb()
  ensureProjects(db)
  ensureSprints(db)
  ensureTaskFields(db)
  const idx = db.tasks.findIndex((t) => t.id === taskId)
  if (idx === -1) throw new Error('Tarefa não encontrada')
  const clean = text.trim()
  if (clean.length < 1) throw new Error('Comentário vazio')
  const task = db.tasks[idx]
  task.comments.unshift({ id: createId('cmt'), text: clean, createdAt: nowIso() })
  addHistory(task, 'commentAdded', 'Comentário adicionado')
  task.updatedAt = nowIso()
  writeDb(db)
  return task
}

export async function addSubtask(taskId: string, title: string): Promise<Task> {
  await sleep(100)
  const db = readDb()
  ensureProjects(db)
  ensureSprints(db)
  ensureTaskFields(db)
  const idx = db.tasks.findIndex((t) => t.id === taskId)
  if (idx === -1) throw new Error('Tarefa não encontrada')
  const clean = title.trim()
  if (clean.length < 1) throw new Error('Subtarefa vazia')
  const task = db.tasks[idx]
  task.subtasks.push({ id: createId('sub'), title: clean, done: false, createdAt: nowIso() })
  addHistory(task, 'subtaskAdded', 'Subtarefa adicionada')
  task.updatedAt = nowIso()
  writeDb(db)
  return task
}

export async function toggleSubtask(taskId: string, subtaskId: string): Promise<Task> {
  await sleep(100)
  const db = readDb()
  ensureProjects(db)
  ensureSprints(db)
  ensureTaskFields(db)
  const idx = db.tasks.findIndex((t) => t.id === taskId)
  if (idx === -1) throw new Error('Tarefa não encontrada')
  const task = db.tasks[idx]
  const s = task.subtasks.find((x) => x.id === subtaskId)
  if (!s) throw new Error('Subtarefa não encontrada')
  s.done = !s.done
  addHistory(task, 'subtaskToggled', `Subtarefa ${s.done ? 'concluída' : 'reaberta'}`)
  task.updatedAt = nowIso()
  writeDb(db)
  return task
}

export async function deleteSubtask(taskId: string, subtaskId: string): Promise<Task> {
  await sleep(100)
  const db = readDb()
  ensureProjects(db)
  ensureSprints(db)
  ensureTaskFields(db)
  const idx = db.tasks.findIndex((t) => t.id === taskId)
  if (idx === -1) throw new Error('Tarefa não encontrada')
  const task = db.tasks[idx]
  task.subtasks = task.subtasks.filter((s) => s.id !== subtaskId)
  addHistory(task, 'subtaskDeleted', 'Subtarefa removida')
  task.updatedAt = nowIso()
  writeDb(db)
  return task
}

export async function seedDemoIfEmpty(): Promise<void> {
  const db = readDb()
  ensureProjects(db)
  ensureSprints(db)
  if (db.tasks.length > 0) return

  const projectId = db.activeProjectId
  const now = nowIso()
  const sprint: Sprint = {
    id: createId('spr'),
    projectId,
    name: 'Sprint Inicial',
    goal: 'Fechar primeiras entregas do projeto',
    status: 'active',
    startedAt: now,
    createdAt: now,
    updatedAt: now,
  }
  db.sprints.push(sprint)
  const demo: Task[] = [
    {
      id: createId(),
      projectId,
      sprintId: sprint.id,
      title: 'Planejar semana (alta prioridade)',
      description: 'Quebrar em passos pequenos e começar pelo impacto.',
      status: 'todo',
      priority: 'high',
      tags: ['Trabalho'],
      dependencies: [],
      subtasks: [],
      comments: [],
      history: [],
      dueAt: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString(),
      order: 1,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: createId(),
      projectId,
      sprintId: sprint.id,
      title: 'Montar dashboard de produtividade',
      description: 'Total, % concluídas e gráfico.',
      status: 'inProgress',
      priority: 'medium',
      tags: ['Portfólio'],
      dependencies: [],
      subtasks: [],
      comments: [],
      history: [],
      dueAt: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString(),
      order: 2,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: createId(),
      projectId,
      sprintId: undefined,
      title: 'Finalizar README do projeto',
      description: 'Instruções de setup + features para portfólio.',
      status: 'done',
      priority: 'low',
      tags: ['Estudo'],
      dependencies: [],
      subtasks: [],
      comments: [],
      history: [],
      order: 3,
      createdAt: now,
      updatedAt: now,
      completedAt: now,
    },
  ]

  for (const t of demo) addHistory(t, 'created', 'Tarefa criada')
  writeDb({ ...db, tasks: demo })
}
