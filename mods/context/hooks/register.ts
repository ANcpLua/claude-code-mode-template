import type { EngineInterface, On, SessionContextUsage, Timer } from 'claude-code'

import type { BreakdownMode, SectionId } from './format'
import { renderContextPane } from './view'

export const PANE_ID = 'context'
const PANE_TITLE = 'Context'
const COMMAND_NAME = 'context-pane'
const STARTUP_SETTLE_MS = 3000

type ModState = {
  context: SessionContextUsage | null
  mode: BreakdownMode
  updatedAt: number | null
  isLoading: boolean
  error: string | null
  isPaneOpen: boolean
  closedByPerson: boolean
  lastColumns: number | undefined
  expanded: Set<SectionId>
  requestSeq: number
  settleTimer: Timer | null
}

function createState(): ModState {
  return {
    context: null,
    mode: 'summary',
    updatedAt: null,
    isLoading: false,
    error: null,
    isPaneOpen: false,
    closedByPerson: false,
    lastColumns: undefined,
    expanded: new Set<SectionId>(),
    requestSeq: 0,
    settleTimer: null,
  }
}

export function register(on: On) {
  const state = createState()

  on('session.start', async ($, e, next) => {
    const result = await next(e)
    await $.command.register({
      name: COMMAND_NAME,
      description: 'Open or toggle the live Context breakdown pane (open|close|summary|full)',
      immediate: true,
    })

    resetUsage(state)
    state.closedByPerson = false

    const surfaces = await readSurfaces($)
    if (surfaces.length > 0 && e.isInteractive !== false) {
      await openPane($, state, { focus: false })
      await refreshUsage($, state, 'summary')
      scheduleStartupSettle($, state)
    }

    return result
  })

  on('turn.complete', async ($, e, next) => {
    const result = await next(e)
    if (e.agentId) return result

    const open = await syncPaneOpen($, state)
    if (!open && !state.closedByPerson) {
      const surfaces = await readSurfaces($)
      if (surfaces.length > 0) {
        await openPane($, state, { focus: false })
      }
    }

    if (state.isPaneOpen) {
      await refreshUsage($, state, 'summary')
    }
    return result
  })

  on('session.compact', async ($, e, next) => {
    const result = await next(e)
    if (e.agentId) return result
    if (await syncPaneOpen($, state)) {
      await refreshUsage($, state, 'summary')
    }
    return result
  }).catch((_$, e, next) => next(e))

  on('session.load', async ($, e, next) => {
    const result = await next(e)
    if ('skip' in result) return result
    resetUsage(state)
    if (await syncPaneOpen($, state)) {
      await refreshUsage($, state, 'summary')
    }
    return result
  }).catch((_$, e, next) => next(e))

  on('command.run', { command: 'model' }, async ($, e, next) => {
    const result = await next(e)
    if (await syncPaneOpen($, state)) {
      await refreshUsage($, state, 'summary')
    }
    return result
  }).catch((_$, e, next) => next(e))

  on('command.run', { command: 'context' }, async ($, e, next) => {
    const arg = (e.args ?? '').trim().toLowerCase()
    if (arg === 'text' || arg === 'raw') {
      return next({ ...e, args: '' })
    }

    const surfaces = await readSurfaces($)
    if (surfaces.length === 0) {
      return next(e)
    }

    if (arg === 'close' || arg === 'off') {
      await closePane($, state, true)
      return {}
    }

    const mode: BreakdownMode = arg === 'full' || arg === 'exact' ? 'full' : 'summary'
    state.closedByPerson = false
    await openPane($, state, { focus: true })
    await refreshUsage($, state, mode)
    return {}
  }).catch((_$, e, next) => next(e))

  on('command.run', { command: COMMAND_NAME }, async ($, e) => {
    const arg = (e.args ?? '').trim().toLowerCase()

    if (arg === 'close' || arg === 'off') {
      await closePane($, state, true)
      return {}
    }

    const currentlyOpen = await syncPaneOpen($, state)
    if (arg === '' && currentlyOpen) {
      await closePane($, state, true)
      return {}
    }

    const mode: BreakdownMode = arg === 'full' || arg === 'exact' ? 'full' : 'summary'
    state.closedByPerson = false
    await openPane($, state, { focus: true })
    await refreshUsage($, state, mode)
    return {}
  }).catch(() => ({}))

  on('ui.close', async ($, e, next) => {
    const result = await next(e)
    if (e.id === PANE_ID) {
      cancelSettleTimer(state)
      state.isPaneOpen = false
      if (e.origin.kind === 'person') {
        state.closedByPerson = true
      }
    }
    return result
  }).catch((_$, e, next) => next(e))

  on('ui.render', { component: 'Pane' }, ($, e, next) => {
    if (e.requestId !== PANE_ID) return next(e)

    state.isPaneOpen = true
    state.lastColumns = e.props.bodyColumns
    const ui = $.ui.resolve(e)

    return renderContextPane(
      ui,
      {
        context: state.context,
        mode: state.mode,
        updatedAt: state.updatedAt,
        isLoading: state.isLoading,
        error: state.error,
        expanded: state.expanded,
      },
      {
        onToggleSection: (id) => {
          if (state.expanded.has(id)) {
            state.expanded.delete(id)
          } else {
            state.expanded.add(id)
          }
          $.ui.invalidate('ui.render')
        },
        onRefreshSummary: () => refreshUsage($, state, 'summary'),
        onRefreshFull: () => refreshUsage($, state, 'full'),
        onClose: () => closePane($, state, true),
      },
      {
        bodyColumns: e.props.bodyColumns,
        placement: e.props.placement,
      },
    )
  })
}

function resetUsage(state: ModState): void {
  cancelSettleTimer(state)
  state.context = null
  state.updatedAt = null
  state.error = null
  state.isLoading = false
  state.mode = 'summary'
}

function cancelSettleTimer(state: ModState): void {
  state.settleTimer?.cancel()
  state.settleTimer = null
}

function scheduleStartupSettle($: EngineInterface, state: ModState): void {
  cancelSettleTimer(state)
  if (!state.isPaneOpen) return
  try {
    state.settleTimer = $.clock.after(STARTUP_SETTLE_MS, async () => {
      state.settleTimer = null
      if (await syncPaneOpen($, state)) {
        await refreshUsage($, state, 'summary')
      }
    })
  } catch {
    // Clock timers are optional; the initial reading already ran.
  }
}

async function readSurfaces($: EngineInterface): Promise<readonly string[]> {
  try {
    return await $.session.surfaces()
  } catch {
    return []
  }
}

async function syncPaneOpen($: EngineInterface, state: ModState): Promise<boolean> {
  try {
    const panes = await $.ui.panes()
    state.isPaneOpen = panes.some((p) => p.id === PANE_ID)
  } catch {
    // Keep the cached open flag when panes() is unavailable.
  }
  return state.isPaneOpen
}

async function openPane(
  $: EngineInterface,
  state: ModState,
  opts: { focus: boolean },
): Promise<boolean> {
  try {
    const outcome = await $.ui.open(
      opts.focus
        ? { id: PANE_ID, title: PANE_TITLE, focus: true }
        : { id: PANE_ID, title: PANE_TITLE },
    )
    state.isPaneOpen = outcome.isPlaced
    return outcome.isPlaced
  } catch {
    return false
  }
}

async function closePane($: EngineInterface, state: ModState, byPerson: boolean): Promise<void> {
  cancelSettleTimer(state)
  state.isPaneOpen = false
  if (byPerson) {
    state.closedByPerson = true
  }
  try {
    await $.ui.close({ id: PANE_ID })
  } catch {
    // Closing an already closed pane is a no-op.
  }
}

async function refreshUsage(
  $: EngineInterface,
  state: ModState,
  mode: BreakdownMode,
): Promise<void> {
  const seq = ++state.requestSeq
  state.isLoading = true
  state.mode = mode
  state.error = null
  $.ui.invalidate('ui.render')

  try {
    const usage = await $.session.usage(
      state.lastColumns
        ? { breakdown: mode, columns: state.lastColumns }
        : { breakdown: mode },
    )
    if (seq !== state.requestSeq) return
    state.context = usage.context
    state.updatedAt = await readNow($)
    state.error = null
  } catch (err) {
    if (seq !== state.requestSeq) return
    state.error = err instanceof Error ? err.message : 'Failed to read context usage.'
  } finally {
    if (seq === state.requestSeq) {
      state.isLoading = false
      $.ui.invalidate('ui.render')
    }
  }
}

async function readNow($: EngineInterface): Promise<number> {
  try {
    return await $.clock.now()
  } catch {
    return Date.now()
  }
}
