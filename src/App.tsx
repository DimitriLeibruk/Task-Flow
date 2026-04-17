import './App.css'
import { useEffect, useMemo, useState } from 'react'
import type { Task, TaskCreateInput } from './types/task'
import type { Project } from './types/project'
import type { Sprint } from './types/sprint'
import {
  addSubtask,
  addTaskComment,
  closeSprint,
  createProject,
  createSprint,
  createTask,
  deleteProject,
  deleteSubtask,
  deleteTask,
  getActiveProjectId,
  listProjects,
  listSprints,
  listTasks,
  seedDemoIfEmpty,
  setActiveProject,
  startSprint,
  toggleSubtask,
  updateTask,
} from './api/tasksApi'
import { useTheme } from './theme/useTheme'
import { Modal } from './components/Modal'
import { TaskForm } from './components/TaskForm'
import { KanbanBoard } from './components/KanbanBoard'
import { Dashboard } from './components/Dashboard'
import { useToasts } from './toasts/toasts'
import { calcStreakDays } from './productivity/streak'
import { buildExportPayload, downloadJson, parseImportPayload, readJsonFile } from './importExport/tasksJson'

function App() {
  const { theme, toggle } = useTheme()
  const { push } = useToasts()
  const [view, setView] = useState<'board' | 'dashboard'>('board')
  const [tasks, setTasks] = useState<Task[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [sprints, setSprints] = useState<Sprint[]>([])
  const [activeProjectId, setActiveProjectIdState] = useState('')
  const [loading, setLoading] = useState(true)

  const [createOpen, setCreateOpen] = useState(false)
  const [editTask, setEditTask] = useState<Task | null>(null)

  const [query, setQuery] = useState('')
  const [filterStatus, setFilterStatus] = useState<'all' | 'todo' | 'inProgress' | 'done'>('all')
  const [filterPriority, setFilterPriority] = useState<'all' | 'high' | 'medium' | 'low'>('all')
  const [sortBy, setSortBy] = useState<'manual' | 'priority' | 'createdDesc'>('manual')
  const [importing, setImporting] = useState(false)
  const [projectModalOpen, setProjectModalOpen] = useState(false)
  const [projectName, setProjectName] = useState('')
  const [sprintModalOpen, setSprintModalOpen] = useState(false)
  const [sprintName, setSprintName] = useState('')
  const [sprintGoal, setSprintGoal] = useState('')
  const [openSprintId, setOpenSprintId] = useState<string>('')
  const [sprintBoardCollapsed, setSprintBoardCollapsed] = useState(false)
  const [commentText, setCommentText] = useState('')
  const [subtaskText, setSubtaskText] = useState('')

  // Close sprint modal state
  const [closeSprintTarget, setCloseSprintTarget] = useState<Sprint | null>(null)
  const [closeDestination, setCloseDestination] = useState<string>('backlog')
  const [closingInProgress, setClosingInProgress] = useState(false)
  const [startingSprintId, setStartingSprintId] = useState<string | null>(null)

  async function refresh() {
    const [t, p, active] = await Promise.all([listTasks(), listProjects(), getActiveProjectId()])
    const sp = active ? await listSprints(active) : []
    setTasks(t)
    setProjects(p)
    setSprints(sp)
    setActiveProjectIdState(active)
  }

  useEffect(() => {
    let active = true
    ;(async () => {
      setLoading(true)
      try {
        await seedDemoIfEmpty()
        const [data, p, activeProject] = await Promise.all([
          listTasks(),
          listProjects(),
          getActiveProjectId(),
        ])
        const sp = activeProject ? await listSprints(activeProject) : []
        if (!active) return
        setTasks(data)
        setProjects(p)
        setSprints(sp)
        setActiveProjectIdState(activeProject)
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => { active = false }
  }, [])

  // Auto-select the active sprint when sprints change
  useEffect(() => {
    if (sprints.length === 0) {
      if (openSprintId !== '') setOpenSprintId('')
      return
    }
    const exists = sprints.some((s) => s.id === openSprintId)
    if (!exists) {
      const activeSprint = sprints.find((s) => s.status === 'active')
      setOpenSprintId(activeSprint?.id ?? sprints[0].id)
    }
  }, [sprints, openSprintId])

  const kpis = useMemo(() => {
    const projectTasks = tasks.filter((t) => t.projectId === activeProjectId)
    const total = projectTasks.length
    const done = projectTasks.filter((t) => t.status === 'done').length
    const pct = total === 0 ? 0 : Math.round((done / total) * 100)
    return { total, done, pct }
  }, [tasks, activeProjectId])

  const byId = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks])
  const streak = useMemo(() => calcStreakDays(tasks), [tasks])

  const filteredTasks = useMemo(() => {
    const q = query.trim().toLowerCase()
    const priorityRank: Record<Task['priority'], number> = { high: 0, medium: 1, low: 2 }

    let out = tasks.filter((t) => {
      if (t.projectId !== activeProjectId) return false
      if (filterStatus !== 'all' && t.status !== filterStatus) return false
      if (filterPriority !== 'all' && t.priority !== filterPriority) return false
      if (!q) return true
      const hay = `${t.title}\n${t.description ?? ''}\n${(t.tags ?? []).join(' ')}`.toLowerCase()
      return hay.includes(q)
    })

    if (sortBy === 'priority') {
      out = out.slice().sort((a, b) => {
        const pr = priorityRank[a.priority] - priorityRank[b.priority]
        if (pr !== 0) return pr
        return b.createdAt.localeCompare(a.createdAt)
      })
    } else if (sortBy === 'createdDesc') {
      out = out.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    }
    return out
  }, [tasks, activeProjectId, query, filterStatus, filterPriority, sortBy])

  const backlogTasks = useMemo(() => filteredTasks.filter((t) => !t.sprintId), [filteredTasks])

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) ?? null,
    [projects, activeProjectId],
  )

  const hasActiveFilters =
    query.trim() || filterStatus !== 'all' || filterPriority !== 'all' || sortBy !== 'manual'

  // Sprints available as move destinations for incomplete tasks
  const plannedSprints = useMemo(
    () => sprints.filter((s) => s.status === 'planned'),
    [sprints],
  )

  // Stats for the close sprint modal
  const closeSprintStats = useMemo(() => {
    if (!closeSprintTarget) return null
    const sprintTasks = tasks.filter((t) => t.sprintId === closeSprintTarget.id)
    const done = sprintTasks.filter((t) => t.status === 'done').length
    const incomplete = sprintTasks.length - done
    return { total: sprintTasks.length, done, incomplete }
  }, [closeSprintTarget, tasks])

  async function handleStartSprint(sprint: Sprint) {
    setStartingSprintId(sprint.id)
    try {
      await startSprint(sprint.id)
      await refresh()
      setOpenSprintId(sprint.id)
      push('success', `Sprint "${sprint.name}" iniciada!`)
    } catch (err) {
      push('error', err instanceof Error ? err.message : 'Falha ao iniciar sprint.')
    } finally {
      setStartingSprintId(null)
    }
  }

  async function handleCloseSprint() {
    if (!closeSprintTarget) return
    setClosingInProgress(true)
    try {
      const result = await closeSprint(closeSprintTarget.id, closeDestination)
      await refresh()

      const destLabel =
        closeDestination === 'backlog'
          ? 'backlog'
          : `sprint "${sprints.find((s) => s.id === closeDestination)?.name ?? 'destino'}"`

      push(
        'success',
        `Sprint "${closeSprintTarget.name}" encerrada. ✅ ${result.doneCount} concluídas, ${result.movedCount} movidas para ${destLabel}.`,
      )
      setCloseSprintTarget(null)

      // Navigate to first planned sprint if any
      const nextPlanned = sprints.find(
        (s) => s.id !== closeSprintTarget.id && s.status === 'planned',
      )
      if (nextPlanned) setOpenSprintId(nextPlanned.id)
    } catch (err) {
      push('error', err instanceof Error ? err.message : 'Falha ao encerrar sprint.')
    } finally {
      setClosingInProgress(false)
    }
  }

  function openCloseSprintModal(sprint: Sprint) {
    // Pre-select the first planned sprint as the destination
    const firstPlanned = sprints.find((s) => s.id !== sprint.id && s.status === 'planned')
    setCloseDestination(firstPlanned?.id ?? 'backlog')
    setCloseSprintTarget(sprint)
  }

  return (
    <div className="appShell">
      {/* ── Sidebar ── */}
      <aside className="panel sidebar">
        {/* Brand */}
        <div className="brand">
          <div className="brandLogo">
            <div className="brandIcon">⚡</div>
            <div>
              <h1>TaskFlow</h1>
              <div className="tag">Kanban · Sprints · Analytics</div>
            </div>
          </div>
          <button className="iconBtn" onClick={toggle} aria-label="Alternar tema" title="Alternar tema">
            {theme === 'dark' ? '🌙' : '☀️'}
          </button>
        </div>

        {/* Project selector */}
        <div className="projectBox">
          <div className="projectLabel">Projeto atual</div>
          <select
            className="select"
            value={activeProjectId}
            onChange={async (e) => {
              const id = e.target.value
              await setActiveProject(id)
              setActiveProjectIdState(id)
              const sp = await listSprints(id)
              setSprints(sp)
              const active = sp.find((s) => s.status === 'active')
              setOpenSprintId(active?.id ?? sp[0]?.id ?? '')
            }}
            aria-label="Selecionar projeto"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
          <div className="projectActions">
            <button className="btnGhost" onClick={() => setProjectModalOpen(true)}>+ Projeto</button>
            <button className="btnGhost" onClick={() => setSprintModalOpen(true)}>+ Sprint</button>
            <button
              className="btnDanger"
              onClick={async () => {
                if (!activeProject) return
                const ok = window.confirm(
                  `Excluir "${activeProject.name}"? As tarefas serão movidas para outro projeto.`,
                )
                if (!ok) return
                try {
                  await deleteProject(activeProject.id)
                  await refresh()
                  push('info', 'Projeto excluído.')
                } catch (err) {
                  push('error', err instanceof Error ? err.message : 'Falha ao excluir projeto.')
                }
              }}
            >
              Excluir projeto
            </button>
          </div>
        </div>

        {/* KPIs */}
        <div className="kpis">
          <div className="kpi">
            <div className="kpiLabel">Total</div>
            <div className="kpiValue">{kpis.total}</div>
          </div>
          <div className="kpi">
            <div className="kpiLabel">Concluídas</div>
            <div className="kpiValue">{kpis.done}</div>
          </div>
        </div>

        {/* Progress */}
        <div className="progressCard">
          <div className="progressTop">
            <div className="progressLabel">Progresso do projeto</div>
            <div className="progressValue">{kpis.pct}%</div>
          </div>
          <div className="progressBar">
            <div className="progressFill" style={{ width: `${kpis.pct}%` }} />
          </div>
          {streak > 0 ? (
            <div className="progressHint">
              <span className="streakBadge">🔥 {streak} dia{streak !== 1 ? 's' : ''} de streak</span>
            </div>
          ) : (
            <div className="progressHint">Complete tarefas para iniciar um streak.</div>
          )}
        </div>

        {/* Navigation */}
        <div className="navRow">
          <button
            className={`navButton ${view === 'board' ? 'navButtonActive' : ''}`}
            onClick={() => setView('board')}
          >
            🗂 Board
          </button>
          <button
            className={`navButton ${view === 'dashboard' ? 'navButtonActive' : ''}`}
            onClick={() => setView('dashboard')}
          >
            📊 Dashboard
          </button>
        </div>

        {/* Actions */}
        <div className="cta">
          <button className="btnPrimary" onClick={() => setCreateOpen(true)}>+ Nova tarefa</button>
          <button
            className="btnGhost"
            onClick={() => {
              const payload = buildExportPayload(tasks)
              downloadJson(`taskflow-${new Date().toISOString().slice(0, 10)}.json`, payload)
              push('success', 'Export gerado.')
            }}
          >
            ↓ Exportar JSON
          </button>
          <label className="btnGhost" style={{ display: 'grid', placeItems: 'center', cursor: 'pointer' }}>
            {importing ? 'Importando…' : '↑ Importar JSON'}
            <input
              type="file"
              accept="application/json"
              style={{ display: 'none' }}
              onChange={async (e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (!file) return
                setImporting(true)
                try {
                  const raw = await readJsonFile(file)
                  const imported = parseImportPayload(raw)
                  const ok = window.confirm(
                    `Importar ${imported.length} tarefa(s)? Isso substituirá as tarefas atuais.`,
                  )
                  if (!ok) return
                  localStorage.setItem('taskflow.tasks.v1', JSON.stringify({ tasks: imported }))
                  await refresh()
                  push('success', 'Import concluído.')
                } catch (err) {
                  push('error', err instanceof Error ? err.message : 'Falha ao importar.')
                } finally {
                  setImporting(false)
                }
              }}
            />
          </label>
          <button
            className="btnGhost"
            onClick={async () => {
              localStorage.removeItem('taskflow.tasks.v1')
              await seedDemoIfEmpty()
              await refresh()
              push('info', 'Demo restaurada.')
            }}
          >
            ↺ Restaurar demo
          </button>
        </div>
      </aside>

      {/* ── Main ── */}
      <main className="panel main">
        {/* Top bar */}
        <div className="topBar">
          <div className="title">
            <h2>{view === 'board' ? 'Kanban Board' : 'Produtividade'}</h2>
            <p>
              {loading
                ? 'Carregando…'
                : view === 'board'
                  ? `${activeProject?.name ?? ''} · Arraste tarefas entre colunas`
                  : 'Métricas e análises do seu fluxo de trabalho'}
            </p>
          </div>
          <button
            className="btnPrimary"
            onClick={() => setCreateOpen(true)}
            style={{ padding: '8px 14px', fontSize: 13 }}
          >
            + Tarefa
          </button>
        </div>

        {/* Filters */}
        <div className="filters panel">
          <input
            className="input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="🔍 Buscar por título, descrição ou tag…"
            aria-label="Buscar tarefas"
          />
          <select
            className="select"
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value as typeof filterStatus)}
          >
            <option value="all">Status: todos</option>
            <option value="todo">A fazer</option>
            <option value="inProgress">Em progresso</option>
            <option value="done">Concluído</option>
          </select>
          <select
            className="select"
            value={filterPriority}
            onChange={(e) => setFilterPriority(e.target.value as typeof filterPriority)}
          >
            <option value="all">Prioridade: todas</option>
            <option value="high">🔴 Alta</option>
            <option value="medium">🟡 Média</option>
            <option value="low">🟢 Baixa</option>
          </select>
          <select
            className="select"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
          >
            <option value="manual">↕ Manual</option>
            <option value="priority">↑ Prioridade</option>
            <option value="createdDesc">↓ Mais recentes</option>
          </select>
          {hasActiveFilters ? (
            <button
              className="btnGhost"
              onClick={() => { setQuery(''); setFilterStatus('all'); setFilterPriority('all'); setSortBy('manual') }}
            >
              ✕ Limpar
            </button>
          ) : (
            <div />
          )}
        </div>

        {view === 'board' ? (
          <>
            {/* Sprint boards */}
            {sprints.length > 0 ? (
              <div className="panel sprintAccordion">
                {sprints.map((s) => {
                  const sprintTasks = filteredTasks.filter((t) => t.sprintId === s.id)
                  const sprintDone = sprintTasks.filter((t) => t.status === 'done').length
                  const sprintPct =
                    sprintTasks.length === 0
                      ? 0
                      : Math.round((sprintDone / sprintTasks.length) * 100)
                  const isOpen = openSprintId === s.id
                  const isStarting = startingSprintId === s.id

                  return (
                    <section key={s.id} className={`sprintRow sprintRow-${s.status} ${isOpen ? 'sprintRowOpen' : ''}`}>
                      <div className="sprintRowHeader">
                        {/* Left: expand toggle */}
                        <button
                          type="button"
                          className="sprintRowToggle"
                          onClick={() => {
                            if (isOpen) {
                              setSprintBoardCollapsed((v) => !v)
                            } else {
                              setOpenSprintId(s.id)
                              setSprintBoardCollapsed(false)
                            }
                          }}
                          aria-label={isOpen && !sprintBoardCollapsed ? 'Colapsar sprint' : 'Expandir sprint'}
                        >
                          <span className="sprintChevron">
                            {isOpen && !sprintBoardCollapsed ? '▾' : '▸'}
                          </span>
                        </button>

                        {/* Center: name + meta */}
                        <div className="sprintRowInfo">
                          <div className="sprintRowTop">
                            <span className="sprintName">{s.name}</span>
                            {/* Status badge */}
                            {s.status === 'planned' && (
                              <span className="sprintStatusBadge sprintStatusPlanned">PLANEJADA</span>
                            )}
                            {s.status === 'active' && (
                              <span className="sprintStatusBadge sprintStatusActive">ATIVA</span>
                            )}
                            {s.status === 'closed' && (
                              <span className="sprintStatusBadge sprintStatusClosed">ENCERRADA</span>
                            )}
                          </div>
                          <div className="sprintRowMeta">
                            <span className="sprintMeta">{sprintTasks.length} tarefa{sprintTasks.length !== 1 ? 's' : ''}</span>
                            {s.goal ? <span className="sprintGoalText">· {s.goal}</span> : null}
                            {s.status === 'closed' && s.closedAt ? (
                              <span className="sprintMeta">· encerrada {new Date(s.closedAt).toLocaleDateString('pt-BR')}</span>
                            ) : s.status === 'active' && s.startedAt ? (
                              <span className="sprintMeta">· iniciada {new Date(s.startedAt).toLocaleDateString('pt-BR')}</span>
                            ) : null}
                          </div>
                        </div>

                        {/* Progress bar (center-right) */}
                        {sprintTasks.length > 0 ? (
                          <div className="sprintProgressWrap" title={`${sprintPct}% concluído`}>
                            <div className="sprintProgressBar">
                              <div className="sprintProgressFill" style={{ width: `${sprintPct}%` }} />
                            </div>
                            <span className="sprintPct">{sprintPct}%</span>
                          </div>
                        ) : null}

                        {/* Right: action buttons */}
                        <div className="sprintRowActions">
                          {s.status === 'planned' && (
                            <button
                              className="sprintActionBtn sprintStartBtn"
                              disabled={isStarting}
                              onClick={() => handleStartSprint(s)}
                              title="Iniciar esta sprint"
                            >
                              {isStarting ? '…' : '▶ Iniciar'}
                            </button>
                          )}
                          {s.status === 'active' && (
                            <button
                              className="sprintActionBtn sprintCloseBtn"
                              onClick={() => openCloseSprintModal(s)}
                              title="Encerrar esta sprint"
                            >
                              ⊘ Fechar Sprint
                            </button>
                          )}
                        </div>
                      </div>

                      {isOpen && !sprintBoardCollapsed ? (
                        <div className="sprintRowBody">
                          {s.status === 'closed' ? (
                            <div className="sprintClosedBanner">
                              <span>🔒 Sprint encerrada em {new Date(s.closedAt!).toLocaleDateString('pt-BR')}. Visualização somente leitura.</span>
                            </div>
                          ) : null}
                          <KanbanBoard
                            tasks={sprintTasks}
                            onOpenTask={(t) => setEditTask(t)}
                            onMove={async (taskId, toStatus) => {
                              await updateTask(taskId, { status: toStatus, order: Date.now() })
                              await refresh()
                            }}
                            onReorderWithin={async (status, orderedTaskIds) => {
                              if (hasActiveFilters) return
                              const base = Date.now()
                              for (let i = 0; i < orderedTaskIds.length; i++) {
                                const id = orderedTaskIds[i]
                                const t = byId.get(id)
                                if (!t || t.status !== status) continue
                                await updateTask(id, { order: base + i })
                              }
                              await refresh()
                            }}
                            onExternalDropTask={async (taskId, toStatus) => {
                              await updateTask(taskId, { sprintId: s.id, status: toStatus, order: Date.now() })
                              await refresh()
                              push('success', `Tarefa movida para sprint "${s.name}".`)
                            }}
                            quickDropTargets={[
                              { id: 'backlog', label: '← Backlog' },
                              ...sprints
                                .filter((sp) => sp.id !== s.id && sp.status !== 'closed')
                                .map((sp) => ({ id: `sprint:${sp.id}`, label: `→ ${sp.name}` })),
                            ]}
                            onQuickDropFromBoard={async (taskId, targetId) => {
                              if (targetId === 'backlog') {
                                await updateTask(taskId, { sprintId: undefined, order: Date.now() })
                                await refresh()
                                push('info', 'Tarefa movida para backlog.')
                                return
                              }
                              if (targetId.startsWith('sprint:')) {
                                const sprintId = targetId.replace('sprint:', '')
                                const target = sprints.find((sp) => sp.id === sprintId)
                                await updateTask(taskId, { sprintId, order: Date.now() })
                                await refresh()
                                push('success', `Tarefa movida para "${target?.name ?? 'sprint'}".`)
                              }
                            }}
                          />
                        </div>
                      ) : null}
                    </section>
                  )
                })}
              </div>
            ) : null}

            {/* Backlog */}
            <section className="panel backlogPanel">
              <div className="backlogHeader">
                <div className="backlogTitle">
                  Backlog
                  <div className="colCount">{backlogTasks.length}</div>
                </div>
                {backlogTasks.length > 0 && (
                  <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                    Arraste para a sprint ou clique para editar
                  </span>
                )}
              </div>

              {backlogTasks.length === 0 ? (
                <div className="emptyState">
                  <div className="emptyIcon">📦</div>
                  <div className="emptyTitle">Backlog limpo</div>
                  <div className="emptyText">
                    {sprints.length > 0
                      ? 'Todas as tarefas estão em sprints.'
                      : 'Crie uma tarefa para começar.'}
                  </div>
                </div>
              ) : (
                <div className="backlogList">
                  {backlogTasks.map((t) => (
                    <div
                      key={t.id}
                      className={`backlogItem priority-${t.priority}`}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData('text/task-id', t.id)
                        e.dataTransfer.effectAllowed = 'move'
                      }}
                      onClick={() => setEditTask(t)}
                    >
                      <div className="backlogItemTop">
                        <span className="backlogItemTitle">{t.title}</span>
                        <div className="backlogItemActions">
                          <span className={`priorityBadge priorityBadge-${t.priority}`}>
                            {t.priority === 'high' ? 'Alta' : t.priority === 'medium' ? 'Média' : 'Baixa'}
                          </span>
                          <button
                            className="iconBtn"
                            title={t.status === 'done' ? 'Reabrir tarefa' : 'Marcar como concluída'}
                            onClick={async (e) => {
                              e.stopPropagation()
                              await updateTask(t.id, {
                                status: t.status === 'done' ? 'todo' : 'done',
                              })
                              await refresh()
                              push('success', t.status === 'done' ? 'Tarefa reaberta.' : 'Tarefa concluída! ✓')
                            }}
                            style={{ fontSize: 13, padding: '4px 7px' }}
                          >
                            {t.status === 'done' ? '↩' : '✓'}
                          </button>
                        </div>
                      </div>
                      {t.description ? <div className="taskDesc">{t.description}</div> : null}
                      {t.tags?.length ? (
                        <div className="taskTags">
                          {t.tags.slice(0, 3).map((tag) => (
                            <span key={tag} className="tagChip">{tag}</span>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        ) : (
          <Dashboard tasks={filteredTasks} />
        )}

        {filteredTasks.length === 0 && !loading ? (
          <div style={{ color: 'var(--muted)', fontSize: 13, textAlign: 'center', padding: '8px 0' }}>
            Nenhuma tarefa encontrada com os filtros atuais.
          </div>
        ) : null}
      </main>

      {/* ── Modal: Criar tarefa ── */}
      <Modal title="Nova tarefa" open={createOpen} onClose={() => setCreateOpen(false)}>
        <TaskForm
          onCancel={() => setCreateOpen(false)}
          onSubmit={async (input: TaskCreateInput) => {
            if (!activeProjectId) return
            const activeSprint = sprints.find((s) => s.status === 'active')
            await createTask({
              ...input,
              projectId: activeProjectId,
              sprintId: activeSprint?.id ?? (openSprintId || undefined),
            })
            await refresh()
            setCreateOpen(false)
            push('success', 'Tarefa criada.')
          }}
        />
      </Modal>

      {/* ── Modal: Editar tarefa ── */}
      <Modal
        title={editTask ? editTask.title : 'Editar tarefa'}
        open={!!editTask}
        onClose={() => setEditTask(null)}
      >
        {editTask ? (
          <>
            <TaskForm
              initial={editTask}
              onCancel={() => setEditTask(null)}
              onSubmit={async (input: TaskCreateInput) => {
                await updateTask(editTask.id, { ...input, projectId: editTask.projectId })
                await refresh()
                setEditTask(null)
                push('success', 'Tarefa atualizada.')
              }}
            />

            <div className="taskActionsRow">
              <button
                className="btnGhost"
                onClick={async () => {
                  await updateTask(editTask.id, {
                    status: editTask.status === 'done' ? 'todo' : 'done',
                  })
                  await refresh()
                  setEditTask(null)
                  push('success', editTask.status === 'done' ? 'Tarefa reaberta.' : 'Tarefa concluída!')
                }}
              >
                {editTask.status === 'done' ? '↩ Reabrir tarefa' : '✓ Marcar concluída'}
              </button>
              <button
                className="btnDanger"
                onClick={async () => {
                  const ok = window.confirm('Excluir esta tarefa?')
                  if (!ok) return
                  await deleteTask(editTask.id)
                  await refresh()
                  setEditTask(null)
                  push('info', 'Tarefa excluída.')
                }}
              >
                🗑 Excluir
              </button>
            </div>

            <div className="taskDetailsPanel">
              {/* Sprint assignment */}
              <div className="detailSection">
                <div className="detailTitle">Sprint / Backlog</div>
                <select
                  className="select"
                  value={editTask.sprintId ?? 'backlog'}
                  onChange={async (e) => {
                    const value = e.target.value
                    await updateTask(editTask.id, { sprintId: value === 'backlog' ? undefined : value })
                    await refresh()
                    const latest = (await listTasks()).find((t) => t.id === editTask.id) ?? null
                    setEditTask(latest)
                    push('success', 'Sprint atualizada.')
                  }}
                >
                  <option value="backlog">📦 Backlog</option>
                  {sprints.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.status === 'active' ? '⚡' : s.status === 'closed' ? '🔒' : '📋'} {s.name}
                      {s.status === 'closed' ? ' (encerrada)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              {/* Dependencies */}
              <div className="detailSection">
                <div className="detailTitle">Dependências</div>
                <div className="dependList">
                  {tasks
                    .filter((t) => t.projectId === activeProjectId && t.id !== editTask.id)
                    .map((t) => (
                      <label key={t.id} className="depItem">
                        <input
                          type="checkbox"
                          checked={editTask.dependencies.includes(t.id)}
                          onChange={async (e) => {
                            const next = e.target.checked
                              ? [...editTask.dependencies, t.id]
                              : editTask.dependencies.filter((id) => id !== t.id)
                            await updateTask(editTask.id, { dependencies: next })
                            const updated = await listTasks()
                            setTasks(updated)
                            setEditTask(updated.find((x) => x.id === editTask.id) ?? null)
                          }}
                        />
                        <span>{t.title}</span>
                      </label>
                    ))}
                  {tasks.filter((t) => t.projectId === activeProjectId && t.id !== editTask.id).length === 0 && (
                    <span style={{ fontSize: 12, color: 'var(--muted)' }}>Nenhuma outra tarefa neste projeto.</span>
                  )}
                </div>
              </div>

              {/* Subtasks */}
              <div className="detailSection">
                <div className="detailTitle">
                  Subtarefas
                  {editTask.subtasks.length > 0 && (
                    <span style={{ marginLeft: 8, fontWeight: 400, fontSize: 11 }}>
                      {editTask.subtasks.filter((s) => s.done).length}/{editTask.subtasks.length}
                    </span>
                  )}
                </div>
                <div className="rowInline">
                  <input
                    className="input"
                    value={subtaskText}
                    onChange={(e) => setSubtaskText(e.target.value)}
                    placeholder="Nova subtarefa…"
                    onKeyDown={async (e) => {
                      if (e.key === 'Enter' && subtaskText.trim()) {
                        e.preventDefault()
                        await addSubtask(editTask.id, subtaskText)
                        const updated = await listTasks()
                        setTasks(updated)
                        setEditTask(updated.find((x) => x.id === editTask.id) ?? null)
                        setSubtaskText('')
                      }
                    }}
                  />
                  <button
                    className="btnGhost"
                    onClick={async () => {
                      if (!subtaskText.trim()) return
                      await addSubtask(editTask.id, subtaskText)
                      const updated = await listTasks()
                      setTasks(updated)
                      setEditTask(updated.find((x) => x.id === editTask.id) ?? null)
                      setSubtaskText('')
                    }}
                  >+</button>
                </div>
                <div className="checkList">
                  {editTask.subtasks.map((s) => (
                    <div key={s.id} className="checkItem">
                      <label>
                        <input
                          type="checkbox"
                          checked={s.done}
                          onChange={async () => {
                            await toggleSubtask(editTask.id, s.id)
                            const updated = await listTasks()
                            setTasks(updated)
                            setEditTask(updated.find((x) => x.id === editTask.id) ?? null)
                          }}
                        />
                        <span style={{ textDecoration: s.done ? 'line-through' : 'none', opacity: s.done ? 0.6 : 1 }}>
                          {s.title}
                        </span>
                      </label>
                      <button
                        className="iconBtn"
                        onClick={async () => {
                          await deleteSubtask(editTask.id, s.id)
                          const updated = await listTasks()
                          setTasks(updated)
                          setEditTask(updated.find((x) => x.id === editTask.id) ?? null)
                        }}
                        style={{ padding: '3px 7px', fontSize: 12 }}
                      >✕</button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Comments */}
              <div className="detailSection">
                <div className="detailTitle">Comentários</div>
                <div className="rowInline">
                  <input
                    className="input"
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    placeholder="Adicionar comentário…"
                    onKeyDown={async (e) => {
                      if (e.key === 'Enter' && commentText.trim()) {
                        e.preventDefault()
                        await addTaskComment(editTask.id, commentText)
                        const updated = await listTasks()
                        setTasks(updated)
                        setEditTask(updated.find((x) => x.id === editTask.id) ?? null)
                        setCommentText('')
                      }
                    }}
                  />
                  <button
                    className="btnGhost"
                    onClick={async () => {
                      if (!commentText.trim()) return
                      await addTaskComment(editTask.id, commentText)
                      const updated = await listTasks()
                      setTasks(updated)
                      setEditTask(updated.find((x) => x.id === editTask.id) ?? null)
                      setCommentText('')
                    }}
                  >Enviar</button>
                </div>
                <div className="commentsList">
                  {editTask.comments.length === 0 && (
                    <span style={{ fontSize: 12, color: 'var(--muted)' }}>Nenhum comentário ainda.</span>
                  )}
                  {[...editTask.comments].reverse().map((c) => (
                    <div key={c.id} className="commentItem">
                      <div>{c.text}</div>
                      <small>{new Date(c.createdAt).toLocaleString('pt-BR')}</small>
                    </div>
                  ))}
                </div>
              </div>

              {/* History */}
              <div className="detailSection">
                <div className="detailTitle">Histórico</div>
                <div className="historyList">
                  {editTask.history.slice(0, 10).map((h) => (
                    <div key={h.id} className="historyItem">
                      <div>{h.message}</div>
                      <small>{new Date(h.createdAt).toLocaleString('pt-BR')}</small>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </>
        ) : null}
      </Modal>

      {/* ── Modal: Novo projeto ── */}
      <Modal title="Novo projeto" open={projectModalOpen} onClose={() => setProjectModalOpen(false)}>
        <form
          className="form"
          onSubmit={async (e) => {
            e.preventDefault()
            try {
              await createProject(projectName)
              await refresh()
              setProjectModalOpen(false)
              setProjectName('')
              push('success', 'Projeto criado.')
            } catch (err) {
              push('error', err instanceof Error ? err.message : 'Falha ao criar projeto.')
            }
          }}
        >
          <div className="field">
            <label className="label" htmlFor="projectName">Nome do projeto</label>
            <input
              id="projectName"
              className="input"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder="Ex: Site pessoal, App mobile…"
              autoFocus
            />
          </div>
          <div className="formActions">
            <button type="button" className="btnGhost" onClick={() => setProjectModalOpen(false)}>Cancelar</button>
            <button type="submit" className="btnPrimary" disabled={projectName.trim().length < 2}>Criar projeto</button>
          </div>
        </form>
      </Modal>

      {/* ── Modal: Nova sprint ── */}
      <Modal title="Nova sprint" open={sprintModalOpen} onClose={() => setSprintModalOpen(false)}>
        <form
          className="form"
          onSubmit={async (e) => {
            e.preventDefault()
            if (!activeProjectId) return
            try {
              await createSprint(activeProjectId, sprintName, sprintGoal)
              const sp = await listSprints(activeProjectId)
              setSprints(sp)
              setOpenSprintId(sp[sp.length - 1]?.id ?? openSprintId)
              setSprintModalOpen(false)
              setSprintName('')
              setSprintGoal('')
              push('success', 'Sprint criada como planejada. Clique em "Iniciar" para ativá-la.')
            } catch (err) {
              push('error', err instanceof Error ? err.message : 'Falha ao criar sprint.')
            }
          }}
        >
          <div className="field">
            <label className="label" htmlFor="sprintName">Nome da sprint</label>
            <input
              id="sprintName"
              className="input"
              value={sprintName}
              onChange={(e) => setSprintName(e.target.value)}
              placeholder="Ex: Sprint 01, Semana 1…"
              autoFocus
            />
          </div>
          <div className="field">
            <label className="label" htmlFor="sprintGoal">Objetivo (opcional)</label>
            <input
              id="sprintGoal"
              className="input"
              value={sprintGoal}
              onChange={(e) => setSprintGoal(e.target.value)}
              placeholder="Ex: Entregar versão beta do MVP"
            />
          </div>
          <div className="formActions">
            <button type="button" className="btnGhost" onClick={() => setSprintModalOpen(false)}>Cancelar</button>
            <button type="submit" className="btnPrimary" disabled={sprintName.trim().length < 2}>Criar sprint</button>
          </div>
        </form>
      </Modal>

      {/* ── Modal: Fechar sprint ── */}
      <Modal
        title={`Fechar sprint "${closeSprintTarget?.name}"`}
        open={!!closeSprintTarget}
        onClose={() => !closingInProgress && setCloseSprintTarget(null)}
      >
        {closeSprintTarget && closeSprintStats ? (
          <div className="closeSprintModal">
            {/* Summary cards */}
            <div className="closeSprintSummary">
              <div className="closeSprintStat closeSprintStatDone">
                <div className="closeSprintStatValue">{closeSprintStats.done}</div>
                <div className="closeSprintStatLabel">✅ Concluídas</div>
              </div>
              <div className="closeSprintStat closeSprintStatIncomplete">
                <div className="closeSprintStatValue">{closeSprintStats.incomplete}</div>
                <div className="closeSprintStatLabel">⏳ Incompletas</div>
              </div>
              <div className="closeSprintStat">
                <div className="closeSprintStatValue">{closeSprintStats.total}</div>
                <div className="closeSprintStatLabel">Total</div>
              </div>
            </div>

            {/* What happens */}
            {closeSprintStats.incomplete > 0 ? (
              <div className="closeSprintInfo">
                <div className="closeSprintInfoTitle">
                  {closeSprintStats.incomplete} tarefa{closeSprintStats.incomplete !== 1 ? 's' : ''} incompleta{closeSprintStats.incomplete !== 1 ? 's' : ''} serão movidas para:
                </div>
                <select
                  className="select"
                  value={closeDestination}
                  onChange={(e) => setCloseDestination(e.target.value)}
                >
                  <option value="backlog">📦 Backlog (sem sprint)</option>
                  {plannedSprints
                    .filter((s) => s.id !== closeSprintTarget.id)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        📋 {s.name} (planejada)
                      </option>
                    ))}
                </select>
                {closeDestination !== 'backlog' && (
                  <p className="closeSprintHint">
                    A sprint "{sprints.find((s) => s.id === closeDestination)?.name}" continuará como <strong>planejada</strong>. Clique em "Iniciar" nela para ativá-la.
                  </p>
                )}
              </div>
            ) : (
              <div className="closeSprintAllDone">
                🎉 Todas as tarefas foram concluídas! A sprint pode ser encerrada sem mover nenhuma tarefa.
              </div>
            )}

            <div className="closeSprintActions">
              <button
                className="btnGhost"
                onClick={() => setCloseSprintTarget(null)}
                disabled={closingInProgress}
              >
                Cancelar
              </button>
              <button
                className="btnCloseConfirm"
                onClick={handleCloseSprint}
                disabled={closingInProgress}
              >
                {closingInProgress ? 'Encerrando…' : `⊘ Encerrar "${closeSprintTarget.name}"`}
              </button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  )
}

export default App
