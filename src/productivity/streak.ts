import type { Task } from '../types/task'

function startOfDayLocal(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}

export function calcStreakDays(tasks: Task[], now = new Date()) {
  const doneDates = new Set<string>()
  for (const t of tasks) {
    if (!t.completedAt) continue
    const d = new Date(t.completedAt)
    if (Number.isNaN(d.getTime())) continue
    const day = startOfDayLocal(d).toISOString().slice(0, 10)
    doneDates.add(day)
  }

  let streak = 0
  let cursor = startOfDayLocal(now)
  while (true) {
    const key = cursor.toISOString().slice(0, 10)
    if (!doneDates.has(key)) break
    streak++
    cursor = new Date(cursor.getTime() - 24 * 60 * 60 * 1000)
  }
  return streak
}

