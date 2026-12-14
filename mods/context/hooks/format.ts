import type {
  ContextCategory,
  ContextCategoryId,
  ContextDeferredTool,
  ContextMcpTool,
  ContextMemoryFile,
  ContextMessageBreakdown,
  SessionContextBreakdown,
  SessionContextUsage,
} from 'claude-code'

export type BreakdownMode = 'summary' | 'full'

export type SectionId =
  | 'mcp-tools'
  | 'custom-agents'
  | 'skills'
  | 'mcp-tools-deferred'
  | 'system-tools-deferred'
  | 'memory-files'
  | 'system-tools'
  | 'system-prompt'
  | 'messages'

export type DetailItem = {
  label: string
  meta?: string
  tokens: number
}

export type DetailSection = {
  id: SectionId
  title: string
  count: number
  subtitle?: string
  items: DetailItem[]
}

export type BarSegment = {
  key: string
  width: number
  color: string
  dimColor: boolean
}

export type GroupedCategories = {
  used: ContextCategory[]
  reserve: ContextCategory[]
  deferred: ContextCategory[]
}

const CATEGORY_COLORS: Partial<Record<ContextCategoryId, string>> = {
  messages: 'blue',
  system_tools: 'claude',
  skills: 'success',
  system_prompt: 'warning',
  memory_files: 'remember',
  mcp_instructions: 'inactive',
  mcp_tools: 'inactive',
  custom_agents: 'inactive',
  autocompact_buffer: 'subtle',
  compact_buffer: 'subtle',
  free_space: 'subtle',
  system_tools_deferred: 'inactive',
  mcp_tools_deferred: 'inactive',
}

export function categoryColor(category: ContextCategory): string {
  if (category.id && CATEGORY_COLORS[category.id]) {
    return CATEGORY_COLORS[category.id]!
  }
  return category.color || 'inactive'
}

export function formatTokens(tokens: number): string {
  const n = Math.max(0, Math.round(tokens))
  if (n >= 1_000_000) {
    const m = n / 1_000_000
    return Number.isInteger(m) || Math.abs(m - Math.round(m)) < 0.05
      ? `${Math.round(m)}M`
      : `${m.toFixed(1)}M`
  }
  if (n >= 1_000) {
    const k = n / 1_000
    const rounded = Math.round(k * 10) / 10
    return Number.isInteger(rounded) ? `${rounded}K` : `${rounded.toFixed(1)}K`
  }
  return String(n)
}

export function formatPercent(tokens: number, windowTokens: number): string {
  if (windowTokens <= 0) return '0.0%'
  const pct = (Math.max(0, tokens) / windowTokens) * 100
  return `${pct.toFixed(1)}%`
}

export function formatWholePercent(context: SessionContextUsage): number {
  const breakdown = context.breakdown
  if (breakdown) {
    if (Number.isFinite(breakdown.percentage)) {
      return Math.max(0, Math.round(breakdown.percentage))
    }
    const max = breakdown.rawMaxTokens || breakdown.maxTokens || context.window
    if (max > 0) return Math.max(0, Math.round((breakdown.totalTokens / max) * 100))
  }
  if (typeof context.percent === 'number' && Number.isFinite(context.percent)) {
    return Math.max(0, Math.round(context.percent))
  }
  if (typeof context.tokens === 'number' && context.window > 0) {
    return Math.max(0, Math.round((context.tokens / context.window) * 100))
  }
  return 0
}

export function totalAndWindow(context: SessionContextUsage): { used: number; window: number } {
  const breakdown = context.breakdown
  if (breakdown) {
    return {
      used: breakdown.totalTokens,
      window: breakdown.rawMaxTokens || breakdown.maxTokens || context.window,
    }
  }
  return {
    used: context.tokens ?? 0,
    window: context.window,
  }
}

export function groupCategories(categories: readonly ContextCategory[]): GroupedCategories {
  const used: ContextCategory[] = []
  const buffer: ContextCategory[] = []
  const free: ContextCategory[] = []
  const deferred: ContextCategory[] = []

  for (const cat of categories) {
    if (cat.kind === 'deferred' || cat.isDeferred) {
      deferred.push(cat)
    } else if (cat.kind === 'buffer') {
      buffer.push(cat)
    } else if (cat.kind === 'free') {
      free.push(cat)
    } else {
      used.push(cat)
    }
  }

  used.sort((a, b) => b.tokens - a.tokens)
  return {
    used,
    reserve: [...buffer, ...free],
    deferred,
  }
}

export function buildBarSegments(
  used: readonly ContextCategory[],
  windowTokens: number,
  barWidth: number,
): BarSegment[] {
  const width = Math.max(8, Math.floor(barWidth))
  if (windowTokens <= 0) {
    return [{ key: 'empty', width, color: 'subtle', dimColor: true }]
  }

  const active = used.filter((c) => c.tokens > 0)
  const segments: BarSegment[] = []
  let assigned = 0

  for (let i = 0; i < active.length; i += 1) {
    const cat = active[i]!
    const exact = (cat.tokens / windowTokens) * width
    const remaining = width - assigned
    if (remaining <= 0) break
    let cells = Math.round(exact)
    if (cells === 0 && exact >= 0.005 * width && remaining > 0) {
      cells = 1
    }
    cells = Math.min(cells, remaining)
    if (cells <= 0) continue
    assigned += cells
    segments.push({
      key: `${cat.id ?? cat.name}-${i}`,
      width: cells,
      color: categoryColor(cat),
      dimColor: false,
    })
  }

  const freeCells = width - assigned
  if (freeCells > 0) {
    segments.push({
      key: 'free',
      width: freeCells,
      color: 'subtle',
      dimColor: true,
    })
  }

  return segments
}

export function buildSections(breakdown: SessionContextBreakdown): DetailSection[] {
  const sections: DetailSection[] = []

  const loadedMcp = breakdown.mcpTools.filter((t) => t.isLoaded)
  const deferredMcp = breakdown.mcpTools.filter((t) => !t.isLoaded)

  if (loadedMcp.length > 0) {
    sections.push({
      id: 'mcp-tools',
      title: 'MCP tools',
      count: loadedMcp.length,
      items: formatMcpTools(loadedMcp),
    })
  }

  if (breakdown.agents.length > 0) {
    sections.push({
      id: 'custom-agents',
      title: 'Custom agents',
      count: breakdown.agents.length,
      items: [...breakdown.agents]
        .sort((a, b) => b.tokens - a.tokens)
        .map((a) => ({
          label: a.agentType,
          meta: a.source,
          tokens: a.tokens,
        })),
    })
  }

  if (breakdown.skills && breakdown.skills.totalSkills > 0) {
    const { totalSkills, includedSkills, skillFrontmatter } = breakdown.skills
    sections.push({
      id: 'skills',
      title: 'Skills',
      count: totalSkills,
      subtitle: includedSkills < totalSkills ? `${includedSkills} of ${totalSkills} in budget` : undefined,
      items: [...skillFrontmatter]
        .sort((a, b) => b.tokens - a.tokens)
        .map((s) => ({
          label: s.name,
          meta: s.pluginName || s.source,
          tokens: s.tokens,
        })),
    })
  }

  if (deferredMcp.length > 0) {
    sections.push({
      id: 'mcp-tools-deferred',
      title: 'MCP tools (deferred)',
      count: deferredMcp.length,
      items: formatMcpTools(deferredMcp),
    })
  }

  const deferredSystem = (breakdown.deferredBuiltinTools ?? []).filter((t) => !t.isLoaded)
  if (deferredSystem.length > 0) {
    sections.push({
      id: 'system-tools-deferred',
      title: 'System tools (deferred)',
      count: deferredSystem.length,
      items: formatDeferredTools(deferredSystem),
    })
  }

  if (breakdown.memoryFiles.length > 0) {
    const allowPaths = breakdown.isPersistedOffBox === false
    sections.push({
      id: 'memory-files',
      title: 'Memory files',
      count: breakdown.memoryFiles.length,
      items: formatMemoryFiles(breakdown.memoryFiles, allowPaths),
    })
  }

  if (breakdown.systemTools && breakdown.systemTools.length > 0) {
    sections.push({
      id: 'system-tools',
      title: 'System tools',
      count: breakdown.systemTools.length,
      items: [...breakdown.systemTools]
        .sort((a, b) => b.tokens - a.tokens)
        .map((t) => ({ label: t.name, tokens: t.tokens })),
    })
  }

  if (breakdown.systemPromptSections && breakdown.systemPromptSections.length > 0) {
    sections.push({
      id: 'system-prompt',
      title: 'System prompt',
      count: breakdown.systemPromptSections.length,
      items: [...breakdown.systemPromptSections]
        .sort((a, b) => b.tokens - a.tokens)
        .map((s) => ({ label: s.name, tokens: s.tokens })),
    })
  }

  if (breakdown.messageBreakdown) {
    const messageItems = formatMessageBreakdown(breakdown.messageBreakdown)
    if (messageItems.length > 0) {
      sections.push({
        id: 'messages',
        title: 'Messages breakdown',
        count: messageItems.length,
        items: messageItems,
      })
    }
  }

  return sections
}

function formatMcpTools(tools: readonly ContextMcpTool[]): DetailItem[] {
  return [...tools]
    .sort((a, b) => b.tokens - a.tokens)
    .map((t) => ({
      label: shortMcpName(t.name, t.serverName),
      meta: t.serverName,
      tokens: t.tokens,
    }))
}

function shortMcpName(wireName: string, serverName: string): string {
  const prefix = `mcp__${serverName}__`
  return wireName.startsWith(prefix) ? wireName.slice(prefix.length) : wireName
}

function formatDeferredTools(tools: readonly ContextDeferredTool[]): DetailItem[] {
  return [...tools]
    .sort((a, b) => b.tokens - a.tokens)
    .map((t) => ({ label: t.name, tokens: t.tokens }))
}

function formatMemoryFiles(files: readonly ContextMemoryFile[], allowPaths: boolean): DetailItem[] {
  return [...files]
    .sort((a, b) => b.tokens - a.tokens)
    .map((f) => ({
      label: allowPaths ? f.path : basename(f.path),
      meta: f.type,
      tokens: f.tokens,
    }))
}

function basename(path: string): string {
  const normalized = path.replace(/\\/g, '/')
  const idx = normalized.lastIndexOf('/')
  return idx >= 0 ? normalized.slice(idx + 1) || normalized : normalized
}

function formatMessageBreakdown(mb: ContextMessageBreakdown): DetailItem[] {
  const rows: DetailItem[] = []
  const push = (label: string, tokens: number) => {
    if (tokens > 0) rows.push({ label, tokens })
  }
  push('Tool results', mb.toolResultTokens)
  push('Tool calls', mb.toolCallTokens)
  push('Assistant messages', mb.assistantMessageTokens)
  push('User messages', mb.userMessageTokens)
  push('Attachments', mb.attachmentTokens)
  push('Redirected context', mb.redirectedContextTokens)
  push('Other', mb.unattributedTokens)
  rows.sort((a, b) => b.tokens - a.tokens)
  return rows
}

export function truncate(text: string, maxCols: number): string {
  if (maxCols <= 0) return ''
  if (text.length <= maxCols) return text
  if (maxCols === 1) return '…'
  return `${text.slice(0, maxCols - 1)}…`
}

export function padLeft(text: string, width: number): string {
  if (text.length >= width) return text
  return ' '.repeat(width - text.length) + text
}

export function formatClock(ms: number): string {
  const d = new Date(ms)
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  const ss = String(d.getSeconds()).padStart(2, '0')
  return `${hh}:${mm}:${ss}`
}
