import type { Task } from '../types/task'

export function TaskCardPreview({ task }: { task: Task }) {
  const overdue =
    task.status !== 'done' && task.dueAt ? new Date(task.dueAt).getTime() < Date.now() : false

  return (
    <div
      className={`taskCard taskPreview priority-${task.priority} ${task.status === 'done' ? 'taskDone' : ''} ${
        overdue ? 'taskOverdue' : ''
      }`}
    >
      <div className="taskTop">
        <div className="taskTitle">{task.title}</div>
        <div className={`priorityBadge priorityBadge-${task.priority}`}>
          {task.priority === 'high' ? 'Alta' : task.priority === 'medium' ? 'Média' : 'Baixa'}
        </div>
      </div>
      {task.description ? <div className="taskDesc">{task.description}</div> : null}
      {task.tags?.length ? (
        <div className="taskTags">
          {task.tags.slice(0, 3).map((tag) => (
            <span key={tag} className="tagChip">
              {tag}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  )
}

