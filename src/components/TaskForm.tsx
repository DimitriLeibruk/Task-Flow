import { useMemo, useState } from 'react'
import type { Task, TaskCreateInput, TaskPriority, TaskStatus } from '../types/task'

type Props = {
  initial?: Task
  onCancel: () => void
  onSubmit: (input: TaskCreateInput) => Promise<void> | void
}

const statusOptions: { id: TaskStatus; label: string }[] = [
  { id: 'todo', label: 'A fazer' },
  { id: 'inProgress', label: 'Em progresso' },
  { id: 'done', label: 'Concluído' },
]

const priorityOptions: { id: TaskPriority; label: string }[] = [
  { id: 'high', label: 'Alta 🔴' },
  { id: 'medium', label: 'Média 🟡' },
  { id: 'low', label: 'Baixa 🟢' },
]

export function TaskForm({ initial, onCancel, onSubmit }: Props) {
  const [title, setTitle] = useState(initial?.title ?? '')
  const [description, setDescription] = useState(initial?.description ?? '')
  const [status, setStatus] = useState<TaskStatus>(initial?.status ?? 'todo')
  const [priority, setPriority] = useState<TaskPriority>(initial?.priority ?? 'medium')
  const [dueDate, setDueDate] = useState(() => {
    if (!initial?.dueAt) return ''
    const d = new Date(initial.dueAt)
    if (Number.isNaN(d.getTime())) return ''
    return d.toISOString().slice(0, 10)
  })
  const [tagsText, setTagsText] = useState(() =>
    initial?.tags?.length ? initial.tags.join(', ') : '',
  )
  const [saving, setSaving] = useState(false)

  const canSave = useMemo(() => title.trim().length >= 3, [title])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!canSave || saving) return
    setSaving(true)
    try {
      const dueAt = dueDate ? new Date(`${dueDate}T23:59:59`).toISOString() : undefined
      const tags = tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
      await onSubmit({
        title: title.trim(),
        description: description.trim() || undefined,
        status,
        priority,
        dueAt,
        tags,
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="form" onSubmit={handleSubmit}>
      <div className="field">
        <label className="label" htmlFor="title">
          Título
        </label>
        <input
          id="title"
          className="input"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Ex: Entregar feature X até sexta"
          autoFocus
        />
        <div className="hint">Mínimo de 3 caracteres.</div>
      </div>

      <div className="field">
        <label className="label" htmlFor="description">
          Descrição (opcional)
        </label>
        <textarea
          id="description"
          className="textarea"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Detalhes, links, passos…"
          rows={4}
        />
      </div>

      <div className="grid2">
        <div className="field">
          <label className="label" htmlFor="status">
            Status
          </label>
          <select
            id="status"
            className="select"
            value={status}
            onChange={(e) => setStatus(e.target.value as TaskStatus)}
          >
            {statusOptions.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label className="label" htmlFor="priority">
            Prioridade
          </label>
          <select
            id="priority"
            className="select"
            value={priority}
            onChange={(e) => setPriority(e.target.value as TaskPriority)}
          >
            {priorityOptions.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid2">
        <div className="field">
          <label className="label" htmlFor="dueDate">
            Vencimento (opcional)
          </label>
          <input
            id="dueDate"
            className="input"
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
          />
          <div className="hint">Tarefas vencidas (não concluídas) ganham destaque.</div>
        </div>
        <div className="field">
          <label className="label" htmlFor="tags">
            Tags (opcional)
          </label>
          <input
            id="tags"
            className="input"
            value={tagsText}
            onChange={(e) => setTagsText(e.target.value)}
            placeholder="Ex: Trabalho, Estudo, Portfólio"
          />
          <div className="hint">Separe por vírgula.</div>
        </div>
      </div>

      <div className="formActions">
        <button type="button" className="btnGhost" onClick={onCancel} disabled={saving}>
          Cancelar
        </button>
        <button type="submit" className="btnPrimary" disabled={!canSave || saving}>
          {initial ? (saving ? 'Salvando…' : 'Salvar alterações') : saving ? 'Criando…' : 'Criar tarefa'}
        </button>
      </div>
    </form>
  )
}

