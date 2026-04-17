export type SprintStatus = 'planned' | 'active' | 'closed'

export type Sprint = {
  id: string
  projectId: string
  name: string
  goal?: string
  status: SprintStatus
  startedAt?: string
  closedAt?: string
  createdAt: string
  updatedAt: string
}
