import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  verticalListSortingStrategy,
  sortableKeyboardCoordinates,
} from '@dnd-kit/sortable'
import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Task, TaskStatus } from '../types/task'
import { COLUMNS } from '../kanban/columns'
import { reorder, sortByOrder } from '../kanban/sort'
import { TaskCard } from './TaskCard'
import { TaskCardPreview } from './TaskCardPreview'

type Props = {
  tasks: Task[]
  onOpenTask: (task: Task) => void
  onMove: (taskId: string, toStatus: TaskStatus, afterTaskId?: string) => Promise<void> | void
  onReorderWithin: (status: TaskStatus, orderedTaskIds: string[]) => Promise<void> | void
  onExternalDropTask?: (taskId: string, toStatus: TaskStatus) => Promise<void> | void
  quickDropTargets?: { id: string; label: string }[]
  onQuickDropFromBoard?: (taskId: string, targetId: string) => Promise<void> | void
}

function groupByStatus(tasks: Task[]) {
  const map: Record<TaskStatus, Task[]> = {
    todo: [],
    inProgress: [],
    done: [],
  }
  for (const t of tasks) map[t.status].push(t)
  for (const k of Object.keys(map) as TaskStatus[]) map[k].sort(sortByOrder)
  return map
}

function findStatusByTaskId(grouped: Record<TaskStatus, Task[]>, id: string): TaskStatus | null {
  for (const col of COLUMNS) {
    if (grouped[col.id].some((t) => t.id === id)) return col.id
  }
  return null
}

const colDotClass: Record<TaskStatus, string> = {
  todo: 'colDot-todo',
  inProgress: 'colDot-inProgress',
  done: 'colDot-done',
}

const colTitleClass: Record<TaskStatus, string> = {
  todo: 'colTitle-todo',
  inProgress: 'colTitle-inProgress',
  done: 'colTitle-done',
}

const colEmptyIcon: Record<TaskStatus, string> = {
  todo: '📋',
  inProgress: '⚡',
  done: '✅',
}

function ColumnDroppable({
  status,
  title,
  count,
  over,
  onExternalDropTask,
  children,
}: {
  status: TaskStatus
  title: string
  count: number
  over: boolean
  onExternalDropTask?: (taskId: string, toStatus: TaskStatus) => Promise<void> | void
  children: React.ReactNode
}) {
  const { setNodeRef } = useDroppable({ id: `col:${status}` })
  return (
    <div
      className={`boardCol boardCol-${status} ${over ? 'boardColOver' : ''}`}
      aria-label={title}
    >
      <div className="colHeader">
        <div className="colTitleWrap">
          <div className={`colDot ${colDotClass[status]}`} />
          <div className={`colTitle ${colTitleClass[status]}`}>{title}</div>
        </div>
        <div className="colCount">{count}</div>
      </div>
      <div
        ref={setNodeRef}
        className="colBody"
        data-col={status}
        onDragOver={(e) => {
          if (!onExternalDropTask) return
          e.preventDefault()
        }}
        onDrop={async (e) => {
          if (!onExternalDropTask) return
          e.preventDefault()
          const taskId = e.dataTransfer.getData('text/task-id')
          if (!taskId) return
          await onExternalDropTask(taskId, status)
        }}
      >
        {children}
      </div>
    </div>
  )
}

/** Large drop tile — appears in the move zone panel during drag */
function MoveZoneTile({ id, label }: { id: string; label: string }) {
  const { setNodeRef, isOver } = useDroppable({ id: `quick:${id}` })
  const isBacklog = id === 'backlog'

  return (
    <div
      ref={setNodeRef}
      className={[
        'moveZoneTile',
        isBacklog ? 'moveZoneTile-backlog' : 'moveZoneTile-sprint',
        isOver ? 'moveZoneTileOver' : '',
      ].join(' ')}
    >
      <span className="moveZoneTileIcon">{isBacklog ? '📦' : '⚡'}</span>
      <div className="moveZoneTileText">
        <div className="moveZoneTileLabel">{isBacklog ? 'Backlog' : label.replace('→ ', '')}</div>
        <div className="moveZoneTileHint">{isBacklog ? 'Sem sprint' : 'Sprint'}</div>
      </div>
      {isOver && <div className="moveZoneTileArrow">↓</div>}
    </div>
  )
}

export function KanbanBoard({
  tasks,
  onOpenTask,
  onMove,
  onReorderWithin,
  onExternalDropTask,
  quickDropTargets,
  onQuickDropFromBoard,
}: Props) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const grouped = useMemo(() => groupByStatus(tasks), [tasks])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [overColumn, setOverColumn] = useState<TaskStatus | null>(null)

  const taskById = useMemo(() => {
    const m = new Map<string, Task>()
    for (const t of tasks) m.set(t.id, t)
    return m
  }, [tasks])

  function handleDragStart(e: DragStartEvent) {
    setActiveId(String(e.active.id))
  }

  function handleDragOver(e: DragOverEvent) {
    const overId = e.over?.id ? String(e.over.id) : null
    if (!overId) return

    if (overId.startsWith('col:')) {
      setOverColumn(overId.replace('col:', '') as TaskStatus)
      return
    }

    const st = findStatusByTaskId(grouped, overId)
    if (st) setOverColumn(st)
  }

  async function handleDragEnd(e: DragEndEvent) {
    const active = String(e.active.id)
    const over = e.over?.id ? String(e.over.id) : null
    setActiveId(null)
    setOverColumn(null)
    if (!over || active === over) return

    const fromStatus = findStatusByTaskId(grouped, active)
    if (!fromStatus) return

    let toStatus: TaskStatus | null = null
    let afterTaskId: string | undefined

    if (over.startsWith('col:')) {
      toStatus = over.replace('col:', '') as TaskStatus
    } else if (over.startsWith('quick:')) {
      if (onQuickDropFromBoard) await onQuickDropFromBoard(active, over.replace('quick:', ''))
      return
    } else {
      toStatus = findStatusByTaskId(grouped, over)
      afterTaskId = over
    }
    if (!toStatus) return

    if (fromStatus !== toStatus) {
      await onMove(active, toStatus, afterTaskId)
      return
    }

    const column = grouped[fromStatus]
    const fromIndex = column.findIndex((t) => t.id === active)
    const toIndex = column.findIndex((t) => t.id === over)
    if (fromIndex === -1 || toIndex === -1 || fromIndex === toIndex) return
    const reordered = reorder(column, fromIndex, toIndex).map((t) => t.id)
    await onReorderWithin(fromStatus, reordered)
  }

  const isDragging = activeId !== null
  const hasTargets = quickDropTargets && quickDropTargets.length > 0

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
    >
      {/* Move zone — slides in when drag starts */}
      {hasTargets ? (
        <div
          className={`moveZoneBar ${isDragging ? 'moveZoneBarVisible' : ''}`}
          aria-hidden={!isDragging}
        >
          <div className="moveZoneHeader">
            <span className="moveZonePulse" />
            Arraste o card aqui para mover de sprint
          </div>
          <div className="moveZoneGrid">
            {quickDropTargets.map((t) => (
              <MoveZoneTile key={t.id} id={t.id} label={t.label} />
            ))}
          </div>
        </div>
      ) : null}

      {/* Board columns */}
      <div className="board">
        {COLUMNS.map((col) => {
          const colTasks = grouped[col.id]
          return (
            <ColumnDroppable
              key={col.id}
              status={col.id}
              title={col.title}
              count={colTasks.length}
              over={overColumn === col.id}
              onExternalDropTask={onExternalDropTask}
            >
              <SortableContext
                items={colTasks.map((t) => t.id)}
                strategy={verticalListSortingStrategy}
              >
                <div className="dropZone" data-dropzone>
                  {colTasks.length === 0 ? (
                    <div className={`emptyState ${isDragging ? 'emptyStateDragging' : ''}`}>
                      <div className="emptyIcon">{colEmptyIcon[col.id]}</div>
                      <div className="emptyTitle">Nada por aqui</div>
                      <div className="emptyText">
                        {isDragging ? 'Solte aqui para mover.' : 'Arraste uma tarefa para esta coluna.'}
                      </div>
                    </div>
                  ) : null}
                  {colTasks.map((t) => (
                    <TaskCard
                      key={t.id}
                      task={t}
                      onOpen={onOpenTask}
                      moveTargets={quickDropTargets}
                      onQuickMove={onQuickDropFromBoard}
                    />
                  ))}
                </div>
              </SortableContext>
            </ColumnDroppable>
          )
        })}
      </div>

      {createPortal(
        <DragOverlay>
          {activeId && taskById.get(activeId) ? <TaskCardPreview task={taskById.get(activeId)!} /> : null}
        </DragOverlay>,
        document.body,
      )}
    </DndContext>
  )
}
