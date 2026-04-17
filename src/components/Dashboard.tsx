import { useEffect, useMemo, useState } from 'react'
import type { Task } from '../types/task'
import { Doughnut, Bar } from 'react-chartjs-2'
import {
  Chart as ChartJS,
  ArcElement,
  Tooltip,
  Legend,
  BarElement,
  CategoryScale,
  LinearScale,
  type ChartOptions,
  type ChartData,
} from 'chart.js'

ChartJS.register(ArcElement, Tooltip, Legend, BarElement, CategoryScale, LinearScale)

type Props = {
  tasks: Task[]
}

function useThemeIsDark() {
  const [dark, setDark] = useState(
    () => document.documentElement.getAttribute('data-theme') === 'dark',
  )
  useEffect(() => {
    const obs = new MutationObserver(() => {
      setDark(document.documentElement.getAttribute('data-theme') === 'dark')
    })
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => obs.disconnect()
  }, [])
  return dark
}

export function Dashboard({ tasks }: Props) {
  const [nowMs, setNowMs] = useState(() => Date.now())
  const isDark = useThemeIsDark()

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 60_000)
    return () => window.clearInterval(id)
  }, [])

  const stats = useMemo(() => {
    const total = tasks.length
    const todo = tasks.filter((t) => t.status === 'todo').length
    const inProgress = tasks.filter((t) => t.status === 'inProgress').length
    const done = tasks.filter((t) => t.status === 'done').length
    const high = tasks.filter((t) => t.priority === 'high').length
    const medium = tasks.filter((t) => t.priority === 'medium').length
    const low = tasks.filter((t) => t.priority === 'low').length
    const overdue = tasks.filter((t) => {
      if (t.status === 'done') return false
      if (!t.dueAt) return false
      const dt = new Date(t.dueAt)
      if (Number.isNaN(dt.getTime())) return false
      return dt.getTime() < nowMs
    }).length
    const pct = total === 0 ? 0 : Math.round((done / total) * 100)
    const withSubtasks = tasks.filter((t) => t.subtasks?.length > 0)
    const subtasksDone = withSubtasks.reduce((acc, t) => acc + t.subtasks.filter((s) => s.done).length, 0)
    const subtasksTotal = withSubtasks.reduce((acc, t) => acc + t.subtasks.length, 0)
    return { total, todo, inProgress, done, overdue, pct, high, medium, low, subtasksDone, subtasksTotal }
  }, [tasks, nowMs])

  const textColor = isDark ? 'rgba(226, 232, 240, 0.55)' : 'rgba(15, 23, 42, 0.50)'
  const gridColor = isDark ? 'rgba(148, 163, 184, 0.10)' : 'rgba(15, 23, 42, 0.07)'

  const doughnutData = useMemo((): ChartData<'doughnut'> => ({
    labels: ['A fazer', 'Em progresso', 'Concluído'],
    datasets: [
      {
        data: [stats.todo, stats.inProgress, stats.done],
        backgroundColor: [
          'rgba(245, 158, 11, 0.80)',
          'rgba(99, 102, 241, 0.80)',
          'rgba(34, 197, 94, 0.80)',
        ],
        borderColor: ['rgba(245, 158, 11, 1)', 'rgba(99, 102, 241, 1)', 'rgba(34, 197, 94, 1)'],
        borderWidth: 2,
        hoverOffset: 6,
      },
    ],
  }), [stats.todo, stats.inProgress, stats.done])

  const doughnutOptions = useMemo((): ChartOptions<'doughnut'> => ({
    responsive: true,
    plugins: {
      legend: {
        position: 'bottom',
        labels: { color: textColor, padding: 16, usePointStyle: true, pointStyleWidth: 8 },
      },
      tooltip: { enabled: true },
    },
    cutout: '65%',
  }), [textColor])

  const priorityData = useMemo((): ChartData<'bar'> => ({
    labels: ['Alta', 'Média', 'Baixa'],
    datasets: [
      {
        label: 'Tarefas',
        data: [stats.high, stats.medium, stats.low],
        backgroundColor: [
          'rgba(239, 68, 68, 0.75)',
          'rgba(245, 158, 11, 0.75)',
          'rgba(34, 197, 94, 0.75)',
        ],
        borderColor: [
          'rgba(239, 68, 68, 1)',
          'rgba(245, 158, 11, 1)',
          'rgba(34, 197, 94, 1)',
        ],
        borderWidth: 1,
        borderRadius: 7,
        borderSkipped: false,
      },
    ],
  }), [stats.high, stats.medium, stats.low])

  const priorityOptions = useMemo((): ChartOptions<'bar'> => ({
    responsive: true,
    plugins: {
      legend: { display: false },
      tooltip: { enabled: true },
    },
    scales: {
      x: {
        grid: { display: false },
        ticks: { color: textColor },
        border: { display: false },
      },
      y: {
        grid: { color: gridColor },
        ticks: { color: textColor, stepSize: 1 },
        border: { display: false },
      },
    },
  }), [textColor, gridColor])

  return (
    <div className="dash">
      {/* KPI cards */}
      <div className="dashGrid">
        <div className="dashCard dashCard-done panel">
          <div className="dashLabel">Concluídas</div>
          <div className="dashValue">{stats.done}</div>
          <div className="dashSub">{stats.pct}% do total</div>
        </div>
        <div className="dashCard dashCard-progress panel">
          <div className="dashLabel">Em progresso</div>
          <div className="dashValue">{stats.inProgress}</div>
          <div className="dashSub">{stats.todo} a fazer</div>
        </div>
        <div className="dashCard dashCard-danger panel">
          <div className="dashLabel">Atrasadas</div>
          <div className="dashValue">{stats.overdue}</div>
          <div className="dashSub">tarefas vencidas</div>
        </div>
        <div className="dashCard panel">
          <div className="dashLabel">Subtarefas</div>
          <div className="dashValue">{stats.subtasksDone}</div>
          <div className="dashSub">de {stats.subtasksTotal} concluídas</div>
        </div>
      </div>

      {/* Charts row */}
      <div className="dashCharts">
        <div className="panel dashChart">
          <div className="dashChartHeader">
            <div className="dashChartTitle">Distribuição por status</div>
            <div className="dashChartSubtitle">Visão rápida do fluxo de trabalho</div>
          </div>
          <div className="dashChartBody">
            {stats.total === 0 ? (
              <div style={{ color: 'var(--muted)', fontSize: 13 }}>Nenhuma tarefa ainda.</div>
            ) : (
              <Doughnut data={doughnutData} options={doughnutOptions} />
            )}
          </div>
        </div>

        <div className="panel dashChart">
          <div className="dashChartHeader">
            <div className="dashChartTitle">Tarefas por prioridade</div>
            <div className="dashChartSubtitle">
              Alta: {stats.high} · Média: {stats.medium} · Baixa: {stats.low}
            </div>
          </div>
          <div className="dashChartBody">
            {stats.total === 0 ? (
              <div style={{ color: 'var(--muted)', fontSize: 13 }}>Nenhuma tarefa ainda.</div>
            ) : (
              <Bar data={priorityData} options={priorityOptions} />
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
