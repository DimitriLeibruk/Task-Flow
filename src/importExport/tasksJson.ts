import type { Task } from '../types/task'

export type ExportPayloadV1 = {
  version: 1
  exportedAt: string
  tasks: Task[]
}

export function buildExportPayload(tasks: Task[]): ExportPayloadV1 {
  return { version: 1, exportedAt: new Date().toISOString(), tasks }
}

export function downloadJson(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

export async function readJsonFile(file: File): Promise<unknown> {
  const text = await file.text()
  return JSON.parse(text)
}

function isTaskLike(x: any): x is Task {
  return (
    x &&
    typeof x === 'object' &&
    typeof x.id === 'string' &&
    typeof x.title === 'string' &&
    typeof x.status === 'string' &&
    typeof x.priority === 'string' &&
    typeof x.order === 'number' &&
    typeof x.createdAt === 'string' &&
    typeof x.updatedAt === 'string'
  )
}

export function parseImportPayload(payload: unknown): Task[] {
  if (!payload || typeof payload !== 'object') throw new Error('Arquivo inválido')
  const p = payload as any
  const tasks = Array.isArray(p.tasks) ? p.tasks : Array.isArray(p) ? p : null
  if (!tasks) throw new Error('Não encontrei lista de tarefas no JSON')

  const out: Task[] = []
  for (const item of tasks) {
    if (!isTaskLike(item)) continue
    out.push({
      id: item.id,
      projectId: typeof item.projectId === 'string' ? item.projectId : '',
      sprintId: typeof item.sprintId === 'string' ? item.sprintId : undefined,
      title: item.title,
      description: typeof item.description === 'string' ? item.description : undefined,
      status: item.status,
      priority: item.priority,
      tags: Array.isArray(item.tags) ? item.tags.filter((t: any) => typeof t === 'string') : [],
      dependencies: Array.isArray(item.dependencies)
        ? item.dependencies.filter((t: any) => typeof t === 'string')
        : [],
      subtasks: Array.isArray(item.subtasks)
        ? item.subtasks
            .filter((s: any) => s && typeof s === 'object')
            .map((s: any) => ({
              id: typeof s.id === 'string' ? s.id : crypto.randomUUID(),
              title: typeof s.title === 'string' ? s.title : 'Subtarefa',
              done: Boolean(s.done),
              createdAt: typeof s.createdAt === 'string' ? s.createdAt : new Date().toISOString(),
            }))
        : [],
      comments: Array.isArray(item.comments)
        ? item.comments
            .filter((c: any) => c && typeof c === 'object')
            .map((c: any) => ({
              id: typeof c.id === 'string' ? c.id : crypto.randomUUID(),
              text: typeof c.text === 'string' ? c.text : '',
              createdAt: typeof c.createdAt === 'string' ? c.createdAt : new Date().toISOString(),
            }))
        : [],
      history: Array.isArray(item.history)
        ? item.history
            .filter((h: any) => h && typeof h === 'object')
            .map((h: any) => ({
              id: typeof h.id === 'string' ? h.id : crypto.randomUUID(),
              type: typeof h.type === 'string' ? h.type : 'updated',
              message: typeof h.message === 'string' ? h.message : 'Atualização',
              createdAt: typeof h.createdAt === 'string' ? h.createdAt : new Date().toISOString(),
            }))
        : [],
      dueAt: typeof item.dueAt === 'string' ? item.dueAt : undefined,
      order: item.order,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
      completedAt: typeof item.completedAt === 'string' ? item.completedAt : undefined,
    })
  }
  if (out.length === 0) throw new Error('Nenhuma tarefa válida encontrada no arquivo')
  return out
}

