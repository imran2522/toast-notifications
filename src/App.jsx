import {
  forwardRef,
  memo,
  useImperativeHandle,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import './App.css'

const MAX_VISIBLE_TOASTS = 3
const DEFAULT_DURATION = 4000

const positionOptions = [
  { value: 'top-left', label: 'Top left' },
  { value: 'top-center', label: 'Top center' },
  { value: 'top-right', label: 'Top right' },
  { value: 'bottom-left', label: 'Bottom left' },
  { value: 'bottom-center', label: 'Bottom center' },
  { value: 'bottom-right', label: 'Bottom right' },
]

const variantMeta = {
  success: {
    label: 'Success',
    icon: 'OK',
    title: 'Deployment complete',
    message: 'Your latest release is live and traffic is shifting to the new build.',
  },
  error: {
    label: 'Error',
    icon: '!!',
    title: 'Payment failed',
    message: 'The card provider rejected the charge. Ask the customer for a new method.',
  },
  warning: {
    label: 'Warning',
    icon: '!',
    title: 'Storage near limit',
    message: 'You have 12% space left in the media bucket. Archive stale assets soon.',
  },
  info: {
    label: 'Info',
    icon: 'i',
    title: 'Digest ready',
    message: 'The weekly metrics digest is prepared and waiting in your inbox.',
  },
}

let nextToastId = 1

function createToast(variant, duration) {
  const meta = variantMeta[variant]

  return {
    id: nextToastId++,
    variant,
    duration,
    title: meta.title,
    message: meta.message,
    icon: meta.icon,
  }
}

function createToastStore() {
  let state = {
    visibleToasts: [],
    queuedToasts: [],
  }

  const listeners = new Set()
  const timeouts = new Map()

  function emitChange() {
    listeners.forEach((listener) => listener())
  }

  function clearToastTimer(toastId) {
    const timeoutId = timeouts.get(toastId)

    if (timeoutId) {
      window.clearTimeout(timeoutId)
      timeouts.delete(toastId)
    }
  }

  function scheduleToast(toast) {
    if (timeouts.has(toast.id)) {
      return
    }

    const timeoutId = window.setTimeout(() => {
      dismiss(toast.id)
    }, toast.duration)

    timeouts.set(toast.id, timeoutId)
  }

  function promoteQueuedToasts(nextState) {
    if (
      nextState.queuedToasts.length === 0 ||
      nextState.visibleToasts.length >= MAX_VISIBLE_TOASTS
    ) {
      return nextState
    }

    const availableSlots = MAX_VISIBLE_TOASTS - nextState.visibleToasts.length
    const promotedToasts = nextState.queuedToasts.slice(0, availableSlots)

    promotedToasts.forEach(scheduleToast)

    return {
      visibleToasts: [...nextState.visibleToasts, ...promotedToasts],
      queuedToasts: nextState.queuedToasts.slice(promotedToasts.length),
    }
  }

  function enqueue(toast) {
    if (state.visibleToasts.length < MAX_VISIBLE_TOASTS) {
      scheduleToast(toast)
      state = {
        ...state,
        visibleToasts: [...state.visibleToasts, toast],
      }
      emitChange()
      return
    }

    state = {
      ...state,
      queuedToasts: [...state.queuedToasts, toast],
    }
    emitChange()
  }

  function dismiss(toastId) {
    clearToastTimer(toastId)

    const filteredVisibleToasts = state.visibleToasts.filter((toast) => toast.id !== toastId)

    if (filteredVisibleToasts.length === state.visibleToasts.length) {
      return
    }

    state = promoteQueuedToasts({
      visibleToasts: filteredVisibleToasts,
      queuedToasts: state.queuedToasts,
    })

    emitChange()
  }

  function clear() {
    timeouts.forEach((timeoutId) => {
      window.clearTimeout(timeoutId)
    })
    timeouts.clear()

    if (state.visibleToasts.length === 0 && state.queuedToasts.length === 0) {
      return
    }

    state = {
      visibleToasts: [],
      queuedToasts: [],
    }
    emitChange()
  }

  return {
    subscribe(listener) {
      listeners.add(listener)

      return () => {
        listeners.delete(listener)
      }
    },
    getSnapshot() {
      return state
    },
    enqueue,
    dismiss,
    clear,
  }
}

const toastStore = createToastStore()

function useToastState() {
  return useSyncExternalStore(toastStore.subscribe, toastStore.getSnapshot)
}

const HeroStats = memo(function HeroStats() {
  const { visibleToasts, queuedToasts } = useToastState()

  return (
    <div className="hero-stats">
      <div className="stat-card">
        <span>Visible limit</span>
        <strong>{MAX_VISIBLE_TOASTS}</strong>
      </div>
      <div className="stat-card">
        <span>Active now</span>
        <strong>{visibleToasts.length}</strong>
      </div>
      <div className="stat-card">
        <span>Queued</span>
        <strong>{queuedToasts.length}</strong>
      </div>
    </div>
  )
})

const HeroPanel = memo(function HeroPanel({ onDismissOldest, onTriggerBurst, onClearAll }) {
  return (
    <section className="hero-panel">
      <span className="eyebrow">Reactive feedback</span>
      <h1>Toast notifications that stay useful under load.</h1>
      <p>
        This demo supports success, error, warning, and info variants, automatic
        dismissal, a capped viewport with queueing, and runtime position changes.
      </p>

      <div className="hero-actions">
        <button type="button" className="secondary-button" onClick={onTriggerBurst}>
          Simulate burst traffic
        </button>
        <button type="button" className="ghost-button" onClick={onDismissOldest}>
          Dismiss oldest
        </button>
        <button type="button" className="ghost-button" onClick={onClearAll}>
          Clear stack
        </button>
      </div>

      <HeroStats />
    </section>
  )
})

const ControlPanel = memo(function ControlPanel({
  duration,
  position,
  onDurationChange,
  onEnqueue,
  onPositionChange,
}) {
  const { visibleToasts, queuedToasts } = useToastState()
  const totalToasts = visibleToasts.length + queuedToasts.length

  return (
    <section className="control-panel">
      <div className="section-head">
        <div>
          <h2>Trigger variants</h2>
          <p>Each toast inherits the current position and dismissal duration.</p>
        </div>
        <div className="counter-pill">{totalToasts}</div>
      </div>

      <div className="variant-grid">
        {Object.entries(variantMeta).map(([variant, meta]) => (
          <button
            key={variant}
            type="button"
            className="variant-button"
            data-variant={variant}
            onClick={() => onEnqueue(variant)}
          >
            <strong>{meta.label}</strong>
            <span>{meta.title}</span>
          </button>
        ))}
      </div>

      <div className="control-row">
        <label className="field">
          <span>Position</span>
          <select value={position} onChange={(event) => onPositionChange(event.target.value)}>
            {positionOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>Auto-dismiss</span>
          <select
            value={duration}
            onChange={(event) => onDurationChange(Number(event.target.value))}
          >
            <option value={2500}>2.5 seconds</option>
            <option value={4000}>4 seconds</option>
            <option value={6000}>6 seconds</option>
            <option value={8000}>8 seconds</option>
          </select>
        </label>
      </div>
    </section>
  )
})

const InsightPanel = memo(function InsightPanel() {
  return (
    <section className="insight-panel">
      <h2>Behavior notes</h2>
      <p>
        Up to three toasts are rendered at once. Additional notifications wait in a
        queue and promote automatically as earlier items dismiss.
      </p>

      <div className="insight-grid">
        <div className="insight-card">
          <strong>Variants</strong>
          <span>Success, error, warning, and info styles.</span>
        </div>
        <div className="insight-card">
          <strong>Queue</strong>
          <span>Overflow remains ordered instead of collapsing or replacing.</span>
        </div>
        <div className="insight-card">
          <strong>Positioning</strong>
          <span>Switch between all six common viewport anchors.</span>
        </div>
      </div>
    </section>
  )
})

const ToastViewport = memo(
  forwardRef(function ToastViewport({ position }, ref) {
    const { visibleToasts } = useToastState()

    useImperativeHandle(
      ref,
      () => ({
        dismiss(toastId) {
          toastStore.dismiss(toastId)
        },
        dismissLatest() {
          const latestToast = visibleToasts.at(-1)

          if (latestToast) {
            toastStore.dismiss(latestToast.id)
          }
        },
        dismissOldest() {
          const oldestToast = visibleToasts[0]

          if (oldestToast) {
            toastStore.dismiss(oldestToast.id)
          }
        },
        clear() {
          toastStore.clear()
        },
      }),
      [visibleToasts],
    )

    return (
      <div
        className="toast-viewport"
        data-position={position}
        aria-live="polite"
        aria-atomic="true"
      >
        {visibleToasts.map((toast) => (
          <article key={toast.id} className="toast-card" data-variant={toast.variant}>
            <div className="toast-icon" aria-hidden="true">
              {toast.icon}
            </div>

            <div className="toast-copy">
              <strong>{toast.title}</strong>
              <span>{toast.message}</span>
            </div>

            <button
              type="button"
              className="toast-close"
              aria-label={`Dismiss ${toast.title}`}
              onClick={() => toastStore.dismiss(toast.id)}
            >
              x
            </button>
          </article>
        ))}
      </div>
    )
  }),
)

function App() {
  const [position, setPosition] = useState('top-right')
  const [duration, setDuration] = useState(DEFAULT_DURATION)
  const toastViewportRef = useRef(null)

  function enqueueToast(variant) {
    toastStore.enqueue(createToast(variant, duration))
  }

  function triggerBurst() {
    ;['success', 'info', 'warning', 'error', 'success'].forEach((variant, index) => {
      toastStore.enqueue(createToast(variant, duration + index * 250))
    })
  }

  function clearAllToasts() {
    toastViewportRef.current?.clear()
  }

  function dismissOldestToast() {
    toastViewportRef.current?.dismissOldest()
  }

  return (
    <div className="app-shell">
      <div className="app-grid">
        <HeroPanel
          onDismissOldest={dismissOldestToast}
          onTriggerBurst={triggerBurst}
          onClearAll={clearAllToasts}
        />

        <div className="control-stack">
          <ControlPanel
            duration={duration}
            position={position}
            onDurationChange={setDuration}
            onEnqueue={enqueueToast}
            onPositionChange={setPosition}
          />
          <InsightPanel />
        </div>
      </div>

      <ToastViewport ref={toastViewportRef} position={position} />
    </div>
  )
}

export default App
