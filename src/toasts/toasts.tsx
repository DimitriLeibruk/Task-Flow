import { createContext, useCallback, useContext, useMemo, useState } from 'react'

export type ToastKind = 'success' | 'info' | 'error'

export type Toast = {
  id: string
  kind: ToastKind
  message: string
}

type Ctx = {
  push: (kind: ToastKind, message: string) => void
}

const ToastsContext = createContext<Ctx | null>(null)

export function ToastsProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])

  const push = useCallback((kind: ToastKind, message: string) => {
    const id = crypto.randomUUID()
    const t: Toast = { id, kind, message }
    setToasts((prev) => [t, ...prev].slice(0, 5))
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((x) => x.id !== id))
    }, 2600)
  }, [])

  const value = useMemo(() => ({ push }), [push])

  return (
    <ToastsContext.Provider value={value}>
      {children}
      <div className="toasts" aria-live="polite" aria-relevant="additions">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.kind}`}>
            <div className="toastDot" />
            {t.message}
          </div>
        ))}
      </div>
    </ToastsContext.Provider>
  )
}

export function useToasts() {
  const ctx = useContext(ToastsContext)
  if (!ctx) throw new Error('useToasts deve ser usado dentro de ToastsProvider')
  return ctx
}

