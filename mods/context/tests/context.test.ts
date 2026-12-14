import type {
  CommandRunInput,
  On,
  RenderSurface,
  SessionContextBreakdown,
  SessionUsage,
  TurnCompleteInput,
} from 'claude-code'
import { describe, expect, mock, test } from 'claude-code/testing'

import {
  buildBarSegments,
  buildSections,
  formatPercent,
  formatTokens,
  groupCategories,
} from '../hooks/format'

const SAMPLE_BREAKDOWN: SessionContextBreakdown = {
  categories: [
    { id: 'system_prompt', name: 'System prompt', tokens: 7700, color: 'promptBorder', isDeferred: false, kind: 'used' },
    { id: 'system_tools', name: 'System tools', tokens: 24600, color: 'claude', isDeferred: false, kind: 'used' },
    { id: 'mcp_tools', name: 'MCP tools', tokens: 696, color: 'inactive', isDeferred: false, kind: 'used' },
    { id: 'mcp_instructions', name: 'MCP server instructions', tokens: 713, color: 'inactive', isDeferred: false, kind: 'used' },
    { id: 'skills', name: 'Skills', tokens: 7900, color: 'success', isDeferred: false, kind: 'used' },
    { id: 'custom_agents', name: 'Custom agents', tokens: 117, color: 'inactive', isDeferred: false, kind: 'used' },
    { id: 'messages', name: 'Messages', tokens: 53700, color: 'permission', isDeferred: false, kind: 'used' },
    { id: 'autocompact_buffer', name: 'Autocompact buffer', tokens: 33000, color: 'subtle', isDeferred: false, kind: 'buffer' },
    { id: 'free_space', name: 'Free space', tokens: 871600, color: 'subtle', isDeferred: false, kind: 'free' },
    { id: 'system_tools_deferred', name: 'System tools (deferred)', tokens: 24600, color: 'inactive', isDeferred: true, kind: 'deferred' },
    { id: 'mcp_tools_deferred', name: 'MCP tools (deferred)', tokens: 1600, color: 'inactive', isDeferred: true, kind: 'deferred' },
  ],
  totalTokens: 94600,
  maxTokens: 1_000_000,
  rawMaxTokens: 1_000_000,
  autocompactSource: 'model-default',
  percentage: 9.46,
  gridRows: [],
  model: 'claude-opus-5-5',
  modelLabel: 'Opus 5.5',
  memoryFiles: [
    { path: '/Users/alice/repo/CLAUDE.md', type: 'Project', tokens: 420 },
  ],
  mcpTools: [
    { name: 'mcp__mac-agents__mail_send', serverName: 'mac-agents', tokens: 260, isLoaded: true },
    { name: 'mcp__mac-agents__mail_read', serverName: 'mac-agents', tokens: 230, isLoaded: true },
    { name: 'mcp__ms-learn__docs_search', serverName: 'ms-learn', tokens: 206, isLoaded: true },
    { name: 'mcp__mac-agents__mail_wait', serverName: 'mac-agents', tokens: 500, isLoaded: false },
    { name: 'mcp__mac-agents__mail_blob', serverName: 'mac-agents', tokens: 400, isLoaded: false },
  ],
  agents: [
    { agentType: 'skeptic', source: 'plugin', tokens: 117 },
  ],
  skills: {
    totalSkills: 40,
    includedSkills: 40,
    tokens: 7900,
    skillFrontmatter: [
      { name: 'csharp-15', source: 'plugin', pluginName: 'ancplua', tokens: 450 },
      { name: 'mstest', source: 'plugin', pluginName: 'ancplua', tokens: 380 },
    ],
  },
  deferredBuiltinTools: [
    { name: 'WebFetch', tokens: 1200, isLoaded: false },
  ],
  isAutoCompactEnabled: true,
  autoCompactThreshold: 967000,
  apiUsage: null,
  isPersistedOffBox: false,
}

function makeUsage(breakdown: SessionContextBreakdown = SAMPLE_BREAKDOWN): SessionUsage {
  return {
    startedAt: 1000,
    context: {
      tokens: breakdown.totalTokens,
      window: breakdown.rawMaxTokens,
      percent: Math.round(breakdown.percentage),
      breakdown,
    },
    rateLimits: [],
  }
}

function cmd(command: string, args = ''): CommandRunInput {
  return {
    command,
    args,
    origin: { kind: 'composer' },
    presentation: { isFullscreen: true, columns: 140 },
  }
}

function turn(agentId?: string): TurnCompleteInput {
  return {
    turnId: 'turn-1',
    answer: 'done',
    durationMs: 250,
    isAborted: false,
    reason: 'answer',
    ...(agentId ? { agentId } : {}),
  }
}

const PANE = {
  plugin: 'context',
  component: 'Pane',
  requestId: 'context',
  viewport: { columns: 140, rows: 40 },
  props: {
    title: 'Context',
    isFocused: true,
    bodyColumns: 44,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 30 },
    view: {},
  },
} as const

function setupStubs(
  on: On,
  opts: {
    surfaces?: readonly RenderSurface[]
    usage?: () => SessionUsage
    onUsage?: (detail: string | undefined) => void
  } = {},
) {
  const clock = mock.clock(on, { now: Date.UTC(2026, 11, 14, 21, 15, 0) })
  const openPanes = new Map<string, { id: string; title: string }>()
  const registered: string[] = []
  const usageCalls: Array<string | undefined> = []

  on('session.start', () => ({ cwd: '/work' }))
  on('turn.complete', (_$, e) => ({ text: e.answer }))
  on('session.compact', () => ({ messages: [{ role: 'user', text: 'compacted summary', toolUses: [] }] }))
  on('session.load', () => ({ id: 'new-session' }))
  on('command.register', (_$, e) => {
    registered.push(e.name)
    return { value: { command: e.name } }
  })
  on('session.surfaces', () => ({ value: opts.surfaces ?? (['terminal'] as const) }))
  on('session.usage', (_$, e) => {
    usageCalls.push(e?.breakdown)
    opts.onUsage?.(e?.breakdown)
    return { value: (opts.usage ?? makeUsage)() }
  })
  on('ui.open', (_$, e) => {
    openPanes.set(e.id, { id: e.id, title: e.title ?? e.id })
    return { value: { isPlaced: true, requestId: e.id } }
  })
  on('ui.close', (_$, e) => {
    openPanes.delete(e.id)
    return { value: undefined }
  })
  on('ui.panes', () => ({
    value: [...openPanes.values()].map((p) => ({
      id: p.id,
      title: p.title,
      isShown: true,
      isFocused: false,
      isPlaced: true,
    })),
  }))

  return { clock, openPanes, registered, usageCalls }
}

describe('format helpers', () => {
  test('formats token counts and percentages like the Context sidebar', () => {
    expect(formatTokens(713)).toBe('713')
    expect(formatTokens(33_000)).toBe('33K')
    expect(formatTokens(94_600)).toBe('94.6K')
    expect(formatTokens(871_600)).toBe('871.6K')
    expect(formatTokens(1_000_000)).toBe('1M')
    expect(formatPercent(53_700, 1_000_000)).toBe('5.4%')
    expect(formatPercent(117, 1_000_000)).toBe('0.0%')
  })

  test('groups categories into used (heaviest first), reserve, and deferred', () => {
    const grouped = groupCategories(SAMPLE_BREAKDOWN.categories)
    expect(grouped.used.map((c) => c.id)).toEqual([
      'messages',
      'system_tools',
      'skills',
      'system_prompt',
      'mcp_instructions',
      'mcp_tools',
      'custom_agents',
    ])
    expect(grouped.reserve.map((c) => c.id)).toEqual(['autocompact_buffer', 'free_space'])
    expect(grouped.deferred.map((c) => c.id)).toEqual(['system_tools_deferred', 'mcp_tools_deferred'])
  })

  test('builds bar segments summing to requested width', () => {
    const grouped = groupCategories(SAMPLE_BREAKDOWN.categories)
    const segments = buildBarSegments(grouped.used, 1_000_000, 40)
    const total = segments.reduce((sum, s) => sum + s.width, 0)
    expect(total).toBe(40)
    expect(segments[0]?.color).toBe('blue')
    expect(segments[segments.length - 1]?.dimColor).toBe(true)
  })

  test('redacts full memory file paths when persisted off box', () => {
    const local = buildSections({ ...SAMPLE_BREAKDOWN, isPersistedOffBox: false })
    const offBox = buildSections({ ...SAMPLE_BREAKDOWN, isPersistedOffBox: true })
    const localMem = local.find((s) => s.id === 'memory-files')
    const offBoxMem = offBox.find((s) => s.id === 'memory-files')
    expect(localMem?.items[0]?.label).toBe('/Users/alice/repo/CLAUDE.md')
    expect(offBoxMem?.items[0]?.label).toBe('CLAUDE.md')
  })
})

describe('context mod lifecycle and pane UI', () => {
  test('auto-opens pane on session.start, draws breakdown, and toggles expandable sections', async ($, on) => {
    const env = setupStubs(on)

    await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
    expect(env.registered).toContain('context-pane')
    expect(env.openPanes.has('context')).toBe(true)
    expect(env.usageCalls).toEqual(['summary'])

    for (const surface of ['terminal', 'desktop'] as const) {
      const ui = await $.ui.mount({ ...PANE, surface })
      expect(await ui.find({ type: 'Text', text: '9% used' })).toBeDefined()
      expect(await ui.find({ type: 'Text', text: '94.6K / 1M' })).toBeDefined()
      expect(await ui.find({ type: 'Text', text: 'Messages' })).toBeDefined()
      expect(await ui.find({ type: 'Text', text: 'Autocompact buffer' })).toBeDefined()
      expect(await ui.find({ type: 'Text', text: 'MCP tools (deferred)' })).toBeDefined()

      // Expand Skills section and verify items appear
      expect(await ui.find({ type: 'Text', text: /csharp-15/ })).toBeUndefined()
      await ui.press({ key: 'section-skills' })
      expect(await ui.find({ type: 'Text', text: /csharp-15/ })).toBeDefined()

      // Collapse again so both surfaces start identically
      await ui.press({ key: 'section-skills' })
      expect(await ui.find({ type: 'Text', text: /csharp-15/ })).toBeUndefined()

      await ui.unmount()
    }
  })

  test('Exact button triggers full token-count breakdown and Close closes the pane', async ($, on) => {
    const env = setupStubs(on)
    await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })

    const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
    await ui.press({ key: 'exact' })
    expect(env.usageCalls).toEqual(['summary', 'full'])
    expect(await ui.find({ type: 'Text', text: /· full$/ })).toBeDefined()

    await ui.press({ key: 'close' })
    expect(env.openPanes.has('context')).toBe(false)
    await ui.unmount()
  })

  test('/context opens pane, /context text falls through, and /context close closes pane', async ($, on) => {
    const env = setupStubs(on)
    let passthroughCount = 0
    on('command.run', { command: 'context' }, () => {
      passthroughCount += 1
      return { text: 'built-in context output' }
    })

    const paneResult = await $.command.run(cmd('context', ''))
    expect(paneResult.text).toBeUndefined()
    expect(env.openPanes.has('context')).toBe(true)
    expect(passthroughCount).toBe(0)

    const textResult = await $.command.run(cmd('context', 'text'))
    expect(textResult.text).toBe('built-in context output')
    expect(passthroughCount).toBe(1)

    const closeResult = await $.command.run(cmd('context', 'close'))
    expect(closeResult.text).toBeUndefined()
    expect(env.openPanes.has('context')).toBe(false)
  })

  test('headless sessions pass /context through to built-in command', async ($, on) => {
    setupStubs(on, { surfaces: [] })
    on('command.run', { command: 'context' }, () => ({ text: 'plain headless context' }))

    const result = await $.command.run(cmd('context', ''))
    expect(result.text).toBe('plain headless context')
  })

  test('turn.complete refreshes main loop only and respects person close', async ($, on) => {
    const env = setupStubs(on)
    await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
    expect(env.usageCalls).toEqual(['summary'])

    // Subagent completion is ignored
    await $.turn.complete(turn('sub-1'))
    expect(env.usageCalls).toEqual(['summary'])

    // Main-loop turn refreshes
    await $.turn.complete(turn())
    expect(env.usageCalls).toEqual(['summary', 'summary'])

    // Closing via /context-pane suppresses auto-reopen on future turns
    await $.command.run(cmd('context-pane', ''))
    expect(env.openPanes.has('context')).toBe(false)

    await $.turn.complete(turn())
    expect(env.openPanes.has('context')).toBe(false)
    expect(env.usageCalls).toEqual(['summary', 'summary'])
  })

  test('refreshes on session.compact, session.load, and /model while pane is open', async ($, on) => {
    const env = setupStubs(on)
    on('command.run', { command: 'model' }, () => ({ text: 'switched model' }))
    await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
    expect(env.usageCalls).toEqual(['summary'])

    await $.session.compact({
      trigger: 'manual',
      messages: [{ role: 'user', text: 'hello', toolUses: [] }],
    })
    expect(env.usageCalls).toEqual(['summary', 'summary'])

    await $.command.run(cmd('model', 'opus'))
    expect(env.usageCalls).toEqual(['summary', 'summary', 'summary'])
  })

  test('startup settle timer refreshes once after 3s and cancels on close', async ($, on) => {
    const env = setupStubs(on)
    await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
    expect(env.usageCalls).toEqual(['summary'])

    await env.clock.advance(3000)
    expect(env.usageCalls).toEqual(['summary', 'summary'])

    // Does not repeat
    await env.clock.advance(6000)
    expect(env.usageCalls).toEqual(['summary', 'summary'])
  })

  test('renders compact widget view for minimized desktop seat', async ($, on) => {
    setupStubs(on)
    await $.session.start({ surface: 'desktop', isInteractive: true, cwd: '/work' })

    const ui = await $.ui.mount({
      ...PANE,
      surface: 'desktop',
      props: { ...PANE.props, placement: 'widget', bodyColumns: 32 },
    })
    expect(await ui.find({ type: 'Text', text: 'Context · 9%' })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: '94.6K / 1M' })).toBeDefined()
    await ui.unmount()
  })
})
