import { CSS } from '@dnd-kit/utilities'
import { useSortable } from '@dnd-kit/sortable'
import { useEffect, useRef, useState } from 'react'
import type { Task } from '../types/task'

type MoveTarget = { id: string; label: string }

type Props = {
  task: Task
  onOpen: (task: Task) => void
  moveTargets?: MoveTarget[]
  onQuickMove?: (taskId: string, targetId: string) => Promise<void> | void
}

function priorityLabel(priority: Task['priority']) {
  if (priority === 'high') return 'Alta'
  if (priority === 'medium') return 'Média'
  return 'Baixa'
}

function formatDue(dueAt: string): string | null {
  const d = new Date(dueAt)
  if (Number.isNaN(d.getTime())) return null
  const now = new Date()
  const diffMs = d.getTime() - now.getTime()
  const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24))

  if (diffDays < 0) return `${Math.abs(diffDays)}d atraso`
  if (diffDays === 0) return 'Vence hoje'
  if (diffDays === 1) return 'Vence amanhã'
  if (diffDays <= 7) return `${diffDays}d restantes`
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })
}

export function TaskCard({ task, onOpen, moveTargets, onQuickMove }: Props) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
  })

  const [moveOpen, setMoveOpen] = useState(false)
  const [moving, setMoving] = useState(false)
  const dropdownRef = useRef<HTMLDivElement>(null)

  // Close dropdown when clicking outside
  useEffect(() => {
    if (!moveOpen) return
    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setMoveOpen(false)
      }
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === 'Escape') setMoveOpen(false)
    }
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleEsc)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleEsc)
    }
  }, [moveOpen])

  const overdue =
    task.status !== 'done' && task.dueAt ? new Date(task.dueAt).getTime() < Date.now() : false

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.55 : 1,
  }

  const subtasksTotal = task.subtasks?.length ?? 0
  const subtasksDone = task.subtasks?.filter((s) => s.done).length ?? 0
  const subtaskPct = subtasksTotal > 0 ? Math.round((subtasksDone / subtasksTotal) * 100) : 0

  const commentCount = task.comments?.length ?? 0
  const dueDateStr = task.dueAt ? formatDue(task.dueAt) : null
  const hasFooter = subtasksTotal > 0 || commentCount > 0 || dueDateStr
  const hasMoveTargets = moveTargets && moveTargets.length > 0 && onQuickMove

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`taskCard priority-${task.priority} ${task.status === 'done' ? 'taskDone' : ''} ${
        overdue ? 'taskOverdue' : ''
      }`}
      {...attributes}
      {...listeners}
      onDoubleClick={() => onOpen(task)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter') onOpen(task)
      }}
      aria-label={`Tarefa: ${task.title}`}
    >
      {/* Action buttons (visible on hover) */}
      <div className="taskActions">
        {hasMoveTargets ? (
          <div className="taskMoveWrap" ref={dropdownRef}>
            <button
              className="taskActionBtn"
              title="Mover para outra sprint ou backlog"
              onClick={(e) => {
                e.stopPropagation()
                setMoveOpen((v) => !v)
              }}
              onPointerDown={(e) => e.stopPropagation()}
              aria-label="Mover tarefa"
            >
              ⇄
            </button>

            {moveOpen ? (
              <div className="moveDropdown">
                <div className="moveDropdownLabel">Mover para</div>
                {moveTargets.map((t) => (
                  <button
                    key={t.id}
                    className="moveDropdownItem"
                    disabled={moving}
                    onClick={async (e) => {
                      e.stopPropagation()
                      setMoving(true)
                      try {
                        await onQuickMove(task.id, t.id)
                      } finally {
                        setMoving(false)
                        setMoveOpen(false)
                      }
                    }}
                    onPointerDown={(e) => e.stopPropagation()}
                  >
                    <span className="moveDropdownIcon">
                      {t.id === 'backlog' ? '📦' : '⚡'}
                    </span>
                    <span>{t.id === 'backlog' ? 'Backlog' : t.label.replace('→ ', '')}</span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        <button
          className="taskActionBtn"
          onClick={(e) => {
            e.stopPropagation()
            onOpen(task)
          }}
          onPointerDown={(e) => e.stopPropagation()}
          aria-label="Abrir tarefa"
          title="Abrir detalhes"
        >
          ↗
        </button>
      </div>

      <div className="taskTop">
        <div className="taskTitle">{task.title}</div>
        <div className={`priorityBadge priorityBadge-${task.priority}`}>
          {priorityLabel(task.priority)}
        </div>
      </div>

      {task.description ? (
        <div className="taskDesc">{task.description}</div>
      ) : null}

      {task.tags?.length ? (
        <div className="taskTags">
          {task.tags.slice(0, 3).map((tag) => (
            <span key={tag} className="tagChip">
              {tag}
            </span>
          ))}
          {task.tags.length > 3 ? (
            <span className="tagMore">+{task.tags.length - 3}</span>
          ) : null}
        </div>
      ) : null}

      {/* Subtask progress bar */}
      {subtasksTotal > 0 ? (
        <div className="subtaskProgressWrap">
          <div className="subtaskProgressBar">
            <div className="subtaskProgressFill" style={{ width: `${subtaskPct}%` }} />
          </div>
        </div>
      ) : null}

      {/* Footer metadata row */}
      {hasFooter ? (
        <div className="taskFooter">
          {dueDateStr ? (
            <span className={`taskMeta ${overdue ? 'dueOverdue' : ''}`}>
              <span className="taskMetaIcon">{overdue ? '⚠' : '📅'}</span>
              {dueDateStr}
            </span>
          ) : null}

          {subtasksTotal > 0 ? (
            <span className="taskMeta" style={{ marginLeft: dueDateStr ? 'auto' : undefined }}>
              <span className="taskMetaIcon">✓</span>
              {subtasksDone}/{subtasksTotal}
            </span>
          ) : null}

          {commentCount > 0 ? (
            <span className="taskMeta">
              <span className="taskMetaIcon">💬</span>
              {commentCount}
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
