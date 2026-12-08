import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { HeadlineKind, SortRun, Sorted, Stage, Update } from '../types'

const PLUGIN = 'newsite-studio'
const PANE = 'newsite-board'
const TITLE = 'NewSite · לוח עבודה'
const CHEAP_MODEL = 'haiku'
const UPDATE_TOOL = 'board_update'

const STAGES: readonly { id: Stage; label: string }[] = [
  { id: 'plan', label: 'תכנון' },
  { id: 'build', label: 'בנייה' },
  { id: 'check', label: 'בדיקה' },
  { id: 'live', label: 'באוויר' },
]

// Rows that always show, even before their first update.
const SOURCES = ['שיחת תכנון', 'שיחת בנייה'] as const

const project = atom({ plugin: 'newsite-studio', key: 'project' } as const, 'דף ההרשמה שלי')
const stage = atom({ plugin: 'newsite-studio', key: 'stage' } as const, 'plan' as Stage)
const updates = atom({ plugin: 'newsite-studio', key: 'updates' } as const, [] as Update[], {
  shape: 'updates-1',
})
const lastSort = atom({ plugin: 'newsite-studio', key: 'lastSort' } as const, null as SortRun | null, {
  shape: 'sort-1',
})
const isSorting = atom({ plugin: 'newsite-studio', key: 'isSorting' } as const, false)
const draft = atom({ plugin: 'newsite-studio', key: 'draft' } as const, '')

// Prompts that ask only to sort headlines go to the cheap model instead.
const SORT_PROMPT = /^\s*(מיין|למיין|סווג)\s+(את\s+ה)?כותרות\s*[:：]?\s*/

// Where a person's own typed message comes from (terminal, phone/app, SDK host).
const PERSON_ORIGINS: readonly string[] = ['composer', 'bridge', 'sdk', 'unclassified']

const stageLabel = (id: Stage) => STAGES.find(s => s.id === id)?.label ?? id

function clockText(ms: number): string {
  try {
    return new Intl.DateTimeFormat('he-IL', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Jerusalem',
    }).format(ms)
  } catch {
    return new Date(ms).toISOString().slice(11, 16) + ' UTC'
  }
}

function splitHeadlines(text: string): string[] {
  return text
    .split('\n')
    .map(line => line.replace(/^\s*([-*•]|\d+[.)])\s*/, '').trim())
    .filter(line => line.length > 0)
    .slice(0, 100)
}

const SORT_SCHEMA = {
  type: 'object',
  properties: {
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          headline: { type: 'string' },
          kind: { type: 'string', enum: ['question', 'statement'] },
        },
        required: ['headline', 'kind'],
        additionalProperties: false,
      },
    },
  },
  required: ['items'],
  additionalProperties: false,
}

async function sortHeadlines($: EngineInterface, headlines: string[]): Promise<SortRun> {
  const at = await $.clock.now()
  const answer = await $.model.complete({
    model: CHEAP_MODEL,
    system:
      'You classify marketing headlines. For each headline decide if it is a question or a statement. ' +
      'Reply with JSON only: {"items":[{"headline":"<as given>","kind":"question"|"statement"}]}, same order as given.',
    prompt: headlines.map((h, i) => `${i + 1}. ${h}`).join('\n'),
    schema: SORT_SCHEMA,
    maxTokens: 4096,
    timeoutMs: 60_000,
  })
  const model = answer.model ?? CHEAP_MODEL

  if (!answer.isAnswered) {
    return { model, items: [], at, error: `המודל לא ענה (${answer.reason})` }
  }

  try {
    const start = answer.text.indexOf('{')
    const parsed = JSON.parse(answer.text.slice(start, answer.text.lastIndexOf('}') + 1)) as {
      items?: { headline?: unknown; kind?: unknown }[]
    }
    const items: Sorted[] = (parsed.items ?? []).map((item, i) => ({
      headline: typeof item.headline === 'string' ? item.headline : headlines[i] ?? '',
      kind: (item.kind === 'question' ? 'question' : 'statement') as HeadlineKind,
    }))

    return { model, items, at }
  } catch {
    return { model, items: [], at, error: 'התשובה של המודל לא הייתה תקינה. נסה שוב.' }
  }
}

function sortReport(run: SortRun): string {
  if (run.error) {
    return `מיון כותרות נכשל: ${run.error}`
  }
  const lines = run.items.map(i => `${i.kind === 'question' ? '❓ שאלה' : '❗ קביעה'} · ${i.headline}`)

  return [`מוין במודל הזול (${run.model}), בלי המודל הראשי:`, ...lines].join('\n')
}

async function runSort($: EngineInterface, text: string): Promise<SortRun | null> {
  const headlines = splitHeadlines(text)
  if (headlines.length === 0) {
    return null
  }
  await update($, isSorting, () => true)
  try {
    const run = await sortHeadlines($, headlines)
    await update($, lastSort, () => run)

    return run
  } finally {
    await update($, isSorting, () => false)
  }
}

async function addUpdate($: EngineInterface, source: string, text: string) {
  const at = await $.clock.now()
  await update($, updates, list => [...list, { source, text, at }].slice(-50))
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'board', description: 'פותח את לוח העבודה של NewSite' })
    await $.command.register({
      name: 'sort-headlines',
      description: 'ממיין כותרות לשאלות ולקביעות במודל זול (כותרת בכל שורה)',
    })
    await $.tool.register({
      name: UPDATE_TOOL,
      title: 'עדכון ללוח',
      description:
        'Post a short status update to the NewSite work board pane the person keeps beside the chat. ' +
        'Call it when you finish a task in a multi-step job (one short Hebrew sentence), naming the ' +
        'source (e.g. "שיחת תכנון", "שיחת בנייה", or "Claude"). Optionally set the project stage: ' +
        'plan, build, check or live.',
      inputSchema: {
        type: 'object',
        properties: {
          source: { type: 'string', description: 'Who reports: "שיחת תכנון", "שיחת בנייה" or "Claude"' },
          text: { type: 'string', description: 'One short sentence, Hebrew' },
          stage: { type: 'string', enum: ['plan', 'build', 'check', 'live'] },
        },
        required: ['source', 'text'],
      },
      isDeferred: false,
      isConcurrencySafe: true,
    })
    void $.ui.open({ id: PANE, title: TITLE })

    return next(e)
  })

  on('command.run', { command: 'board' }, async $ => {
    await $.ui.open({ id: PANE, title: TITLE })

    return { text: 'לוח העבודה פתוח.' }
  })

  on('command.run', { command: 'sort-headlines' }, async ($, e) => {
    const run = await runSort($, e.args)

    return { text: run ? sortReport(run) : 'אין כותרות למיין. כתוב כותרת בכל שורה אחרי הפקודה.' }
  })

  on('tool.run', { tool: `mcp__${PLUGIN}__${UPDATE_TOOL}` }, async ($, e) => {
    // The tool's arguments arrive on the event itself, beside `tool`.
    const input = e as unknown as { source?: unknown; text?: unknown; stage?: unknown }
    const source = typeof input.source === 'string' && input.source.trim() ? input.source.trim() : 'Claude'
    const text = typeof input.text === 'string' ? input.text.trim() : ''
    if (!text) {
      return { deny: 'text is empty' }
    }
    await addUpdate($, source, text)
    const next = STAGES.find(s => s.id === input.stage)
    if (next) {
      await update($, stage, () => next.id)
    }

    return { result: { ok: true }, content: [{ type: 'text', text: 'עודכן בלוח.' }] }
  })

  on('prompt.submit', async ($, e, next) => {
    if (e.command || e.isMeta || !PERSON_ORIGINS.includes(e.origin.kind) || !SORT_PROMPT.test(e.text)) {
      return next(e)
    }
    const run = await runSort($, e.text.replace(SORT_PROMPT, ''))
    if (!run) {
      return next(e)
    }
    $.ui.toast(run.error ? 'מיון הכותרות נכשל' : `מוין ב-${run.model}`)

    return { drop: sortReport(run) }
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button, Input } = $.ui.resolve(e)
    const name = await read($, project)
    const current = await read($, stage)
    const list = await read($, updates)
    const sorted = await read($, lastSort)
    const sorting = await read($, isSorting)
    const pending = await read($, draft)

    const sources = [...SOURCES, ...list.map(u => u.source).filter(s => !SOURCES.includes(s as never))]
    const latest = (source: string) => [...list].reverse().find(u => u.source === source)
    const uniqueSources = sources.filter((s, i) => sources.indexOf(s) === i)

    return (
      <Box flexDirection="column" gap={1}>
        <Box flexDirection="column">
          <Text bold>📋 {name}</Text>
          <Input
            key="project"
            label="שם הפרויקט"
            placeholder="למשל: קמפיין חנוכה"
            submitLabel="שמור"
            onSubmit={value => {
              if (value.trim()) {
                void update($, project, () => value.trim())
              }
            }}
          />
        </Box>

        <Box flexDirection="column">
          <Text bold>שלב</Text>
          {STAGES.map(s => (
            <Button
              key={`stage-${s.id}`}
              variant={s.id === current ? 'primary' : 'secondary'}
              onPress={() => update($, stage, () => s.id)}
            >
              {s.id === current ? '▶ ' : '   '}
              {s.label}
            </Button>
          ))}
        </Box>

        <Box flexDirection="column">
          <Text bold>עדכונים מהשיחות</Text>
          {uniqueSources.map(source => {
            const last = latest(source)

            return (
              <Text key={`src-${source}`} dimColor={!last}>
                {source}: {last ? `${last.text} (${clockText(last.at)})` : 'ממתין לעדכון'}
              </Text>
            )
          })}
        </Box>

        <Box flexDirection="column">
          <Text bold>מיון כותרות · מודל זול ({CHEAP_MODEL})</Text>
          <Input
            key="headlines"
            label="כותרות"
            placeholder="כותרת בכל שורה"
            rows={4}
            value={pending}
            submitLabel="מיין"
            onInput={value => void update($, draft, () => value)}
            onSubmit={value => void runSort($, value)}
          />
          <Button key="sort" variant="primary" onPress={() => void runSort($, pending)}>
            {sorting ? 'ממיין…' : 'מיין כותרות'}
          </Button>
          {sorted?.error && <Text color="error">{sorted.error}</Text>}
          {sorted && !sorted.error && (
            <Box flexDirection="column">
              {sorted.items.map((item, i) => (
                <Text key={`h-${i}`}>
                  {item.kind === 'question' ? '❓ שאלה' : '❗ קביעה'} · {item.headline}
                </Text>
              ))}
              <Text dimColor>
                ענה: {sorted.model} · {clockText(sorted.at)}
              </Text>
            </Box>
          )}
        </Box>
      </Box>
    )
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) {
      return next(e)
    }
    const { Box, Text } = $.ui.resolve(e)
    const name = await read($, project)
    const current = await read($, stage)
    const list = await read($, updates)
    const last = list[list.length - 1]

    return (
      <Box>
        <Text dimColor>
          📋 {name} · שלב: {stageLabel(current)}
          {last ? ` · ${last.source}: ${last.text} (${clockText(last.at)})` : ''}
        </Text>
      </Box>
    )
  })
}
