import type { Task } from '../types/task'

export function sortByOrder(a: Task, b: Task) {
  return a.order - b.order
}

export function reorder<T>(items: T[], fromIndex: number, toIndex: number) {
  const next = items.slice()
  const [moved] = next.splice(fromIndex, 1)
  next.splice(toIndex, 0, moved)
  return next
}

