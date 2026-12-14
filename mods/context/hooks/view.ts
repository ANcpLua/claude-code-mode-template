import type {
  ContextCategory,
  Elements,
  RenderSurface,
  SessionContextUsage,
} from 'claude-code'

import {
  buildBarSegments,
  buildSections,
  categoryColor,
  formatClock,
  formatPercent,
  formatTokens,
  formatWholePercent,
  groupCategories,
  padLeft,
  totalAndWindow,
  truncate,
} from './format'
import type { BreakdownMode, DetailSection, SectionId } from './format'

export type ContextPaneModel = {
  context: SessionContextUsage | null
  mode: BreakdownMode
  updatedAt: number | null
  isLoading: boolean
  error: string | null
  expanded: ReadonlySet<SectionId>
}

export type ContextPaneActions = {
  onToggleSection: (id: SectionId) => void
  onRefreshSummary: () => void | Promise<unknown>
  onRefreshFull: () => void | Promise<unknown>
  onClose: () => void | Promise<unknown>
}

type SurfaceElements = Elements[RenderSurface]

const TOKENS_COL = 7
const PCT_COL = 6

export function renderContextPane(
  ui: SurfaceElements,
  model: ContextPaneModel,
  actions: ContextPaneActions,
  layout: { bodyColumns: number; placement: 'dock' | 'inline' | 'widget' | 'full' },
) {
  const { Box, Text, Button } = ui
  const cols = Math.max(24, layout.bodyColumns - 2)

  if (layout.placement === 'widget') {
    return renderWidget(ui, model, cols)
  }

  const header = renderHeader(ui, model, cols)
  const footer = renderFooter(ui, model, actions)

  if (!model.context) {
    return Box({
      flexDirection: 'column',
      paddingX: 1,
      children: [
        header,
        Box({
          flexDirection: 'column',
          marginTop: 1,
          children: [
            Text({
              dimColor: true,
              children: model.isLoading
                ? 'Loading context breakdown…'
                : model.error ?? 'Send a message to load context usage.',
            }),
          ],
        }),
        footer,
      ],
    })
  }

  const breakdown = model.context.breakdown
  const scrollCols = Math.max(20, cols - 2)
  const bodyChildren = []

  if (breakdown) {
    const groups = groupCategories(breakdown.categories)
    const { window: windowTokens } = totalAndWindow(model.context)

    if (groups.used.length > 0) {
      bodyChildren.push(
        Box({
          flexDirection: 'column',
          marginTop: 1,
          children: groups.used.map((cat) =>
            renderCategoryRow(ui, cat, windowTokens, scrollCols, false),
          ),
        }),
      )
    }

    if (groups.reserve.length > 0) {
      bodyChildren.push(
        Box({
          flexDirection: 'column',
          marginTop: 1,
          children: groups.reserve.map((cat) =>
            renderCategoryRow(ui, cat, windowTokens, scrollCols, false),
          ),
        }),
      )
    }

    if (groups.deferred.length > 0) {
      bodyChildren.push(
        Box({
          flexDirection: 'column',
          marginTop: 1,
          children: groups.deferred.map((cat) =>
            renderCategoryRow(ui, cat, windowTokens, scrollCols, true),
          ),
        }),
      )
    }

    const sections = buildSections(breakdown)
    if (sections.length > 0) {
      bodyChildren.push(
        Box({
          flexDirection: 'column',
          marginTop: 1,
          children: sections.map((section) =>
            renderSection(ui, section, model.expanded.has(section.id), actions.onToggleSection, scrollCols),
          ),
        }),
      )
    }
  } else {
    bodyChildren.push(
      Box({
        flexDirection: 'column',
        marginTop: 1,
        children: [
          Text({
            dimColor: true,
            children: 'Category breakdown unavailable on this session; showing window fill.',
          }),
        ],
      }),
    )
  }

  if (model.error) {
    bodyChildren.push(
      Box({
        marginTop: 1,
        children: [Text({ color: 'error', children: model.error })],
      }),
    )
  }

  return Box({
    flexDirection: 'column',
    paddingX: 1,
    children: [
      header,
      Box({
        flexDirection: 'column',
        overflowY: 'scroll',
        paddingRight: 2,
        children: bodyChildren,
      }),
      footer,
    ],
  })
}

function renderWidget(ui: SurfaceElements, model: ContextPaneModel, cols: number) {
  const { Box, Text } = ui
  if (!model.context) {
    return Box({
      flexDirection: 'column',
      paddingX: 1,
      children: [Text({ bold: true, children: 'Context' }), Text({ dimColor: true, children: 'Waiting…' })],
    })
  }
  const pct = formatWholePercent(model.context)
  const { used, window: windowTokens } = totalAndWindow(model.context)
  const usedCats = model.context.breakdown ? groupCategories(model.context.breakdown.categories).used : []
  const segments = buildBarSegments(usedCats, windowTokens, Math.max(12, cols))

  return Box({
    flexDirection: 'column',
    paddingX: 1,
    children: [
      Box({
        flexDirection: 'row',
        justifyContent: 'space-between',
        children: [
          Text({ bold: true, children: `Context · ${pct}%` }),
          Text({ dimColor: true, children: `${formatTokens(used)} / ${formatTokens(windowTokens)}` }),
        ],
      }),
      renderBar(ui, segments),
    ],
  })
}

function renderHeader(ui: SurfaceElements, model: ContextPaneModel, cols: number) {
  const { Box, Text } = ui
  const modelLabel = model.context?.breakdown?.modelLabel || model.context?.breakdown?.model || ''

  const titleRow = Box({
    flexDirection: 'row',
    justifyContent: 'space-between',
    children: [
      Text({ bold: true, children: 'Context' }),
      ...(modelLabel ? [Text({ dimColor: true, children: truncate(modelLabel, Math.max(10, cols - 10)) })] : []),
    ],
  })

  if (!model.context) {
    return Box({
      flexDirection: 'column',
      children: [titleRow],
    })
  }

  const pct = formatWholePercent(model.context)
  const { used, window: windowTokens } = totalAndWindow(model.context)
  const usedCats = model.context.breakdown
    ? groupCategories(model.context.breakdown.categories).used
    : [{
        name: 'Used',
        tokens: used,
        color: 'blue',
        isDeferred: false,
        kind: 'used' as const,
      }]
  const barWidth = Math.max(12, cols)
  const segments = buildBarSegments(usedCats, windowTokens, barWidth)

  return Box({
    flexDirection: 'column',
    children: [
      titleRow,
      Box({
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginTop: 1,
        children: [
          Text({ bold: true, children: `${pct}% used` }),
          Text({ dimColor: true, children: `${formatTokens(used)} / ${formatTokens(windowTokens)}` }),
        ],
      }),
      renderBar(ui, segments),
    ],
  })
}

function renderBar(ui: SurfaceElements, segments: ReturnType<typeof buildBarSegments>) {
  const { Box, Text } = ui
  return Box({
    flexDirection: 'row',
    children: segments.map((seg) =>
      Text({
        color: seg.color,
        dimColor: seg.dimColor,
        children: (seg.dimColor ? '░' : '█').repeat(seg.width),
      }),
    ),
  })
}

function renderCategoryRow(
  ui: SurfaceElements,
  cat: ContextCategory,
  windowTokens: number,
  cols: number,
  isDeferred: boolean,
) {
  const { Box, Text } = ui
  const labelWidth = Math.max(8, cols - TOKENS_COL - PCT_COL - 4)
  const tokenText = padLeft(formatTokens(cat.tokens), TOKENS_COL)
  const pctText = padLeft(isDeferred ? '—' : formatPercent(cat.tokens, windowTokens), PCT_COL)
  const isFree = cat.kind === 'free' || cat.id === 'free_space'

  return Box({
    flexDirection: 'row',
    justifyContent: 'space-between',
    children: [
      Box({
        flexDirection: 'row',
        gap: 1,
        children: [
          Text({ color: categoryColor(cat), dimColor: isFree, children: '■' }),
          Text({ dimColor: isDeferred || isFree, children: truncate(cat.name, labelWidth) }),
        ],
      }),
      Box({
        flexDirection: 'row',
        gap: 1,
        children: [
          Text({ dimColor: isDeferred || isFree, children: tokenText }),
          Text({ dimColor: true, children: pctText }),
        ],
      }),
    ],
  })
}

function renderSection(
  ui: SurfaceElements,
  section: DetailSection,
  isExpanded: boolean,
  onToggle: (id: SectionId) => void,
  cols: number,
) {
  const { Box, Text, Button } = ui
  const arrow = isExpanded ? '▾' : '▸'
  const countText = String(section.count)
  const maxLabel = Math.max(8, cols - countText.length - 4)
  const titleText = truncate(section.title, maxLabel)

  const headerRow = Box({
    flexDirection: 'row',
    justifyContent: 'space-between',
    children: [
      Button({
        key: `section-${section.id}`,
        label: `${arrow} ${titleText}`,
        plain: true,
        onPress: () => onToggle(section.id),
      }),
      Text({ dimColor: true, children: countText }),
    ],
  })

  if (!isExpanded) {
    return headerRow
  }

  const detailRows = []
  if (section.subtitle) {
    detailRows.push(Text({ dimColor: true, children: `  ${section.subtitle}` }))
  }

  const itemLabelWidth = Math.max(8, cols - TOKENS_COL - 4)
  for (const item of section.items) {
    const labelWithMeta = item.meta ? `${item.label} (${item.meta})` : item.label
    detailRows.push(
      Box({
        flexDirection: 'row',
        justifyContent: 'space-between',
        paddingLeft: 2,
        children: [
          Text({ dimColor: true, children: truncate(labelWithMeta, itemLabelWidth) }),
          Text({ dimColor: true, children: padLeft(formatTokens(item.tokens), TOKENS_COL) }),
        ],
      }),
    )
  }

  return Box({
    flexDirection: 'column',
    children: [headerRow, ...detailRows],
  })
}

function renderFooter(
  ui: SurfaceElements,
  model: ContextPaneModel,
  actions: ContextPaneActions,
) {
  const { Box, Text, Button } = ui
  const statusText = model.isLoading
    ? `Refreshing (${model.mode})…`
    : model.updatedAt !== null
      ? `Updated ${formatClock(model.updatedAt)} · ${model.mode}`
      : 'Send a message to refresh.'

  return Box({
    flexDirection: 'column',
    marginTop: 1,
    children: [
      Text({ dimColor: true, children: statusText }),
      Box({
        flexDirection: 'row',
        gap: 2,
        children: [
          Button({
            key: 'refresh',
            label: 'Refresh',
            hotkey: 'r',
            plain: true,
            onPress: actions.onRefreshSummary,
          }),
          Button({
            key: 'exact',
            label: 'Exact',
            hotkey: 'f',
            plain: true,
            onPress: actions.onRefreshFull,
          }),
          Button({
            key: 'close',
            label: 'Close',
            hotkey: 'q',
            plain: true,
            role: 'dismiss',
            onPress: actions.onClose,
          }),
        ],
      }),
    ],
  })
}
