import { expect, test } from 'claude-code/testing'

const PANE = {
  plugin: 'newsite-studio',
  component: 'Pane',
  requestId: 'newsite-board',
  props: {
    title: 'NewSite · לוח עבודה',
    isFocused: false,
    bodyColumns: 60,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 40 },
    view: {},
  },
} as const

const USAGE = {
  input_tokens: 10,
  output_tokens: 10,
  cache_creation_input_tokens: 0,
  cache_read_input_tokens: 0,
}

test('a board update reaches the pane, on every surface', async ($, on) => {
  on('command.register', e => ({ value: { command: e.name } }))
  on('tool.register', e => ({ value: { tool: `mcp__newsite-studio__${e.name}` } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('clock.now', () => ({ value: 1_765_000_000_000 }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({
    tool: 'mcp__newsite-studio__board_update',
    source: 'שיחת בנייה',
    text: 'הטיוטה מוכנה',
    stage: 'check',
  })

  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect((await ui.find({ type: 'Text', text: /הטיוטה מוכנה/ }))?.text).toContain('שיחת בנייה')
    expect((await ui.find({ type: 'Text', text: /שיחת תכנון/ }))?.text).toContain('ממתין לעדכון')
    await ui.unmount()
  }
})

test('sorting headlines goes to the cheap model', async ($, on) => {
  const asked: string[] = []
  on('command.register', e => ({ value: { command: e.name } }))
  on('tool.register', e => ({ value: { tool: `mcp__newsite-studio__${e.name}` } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('clock.now', () => ({ value: 1_765_000_000_000 }))
  on('model.complete', (_, e) => {
    asked.push(e.model)

    return {
      value: {
      isAnswered: true,
      model: 'claude-haiku-test',
      usage: USAGE,
      text: JSON.stringify({
        items: [
          { headline: 'כמה זמן לוקח לחזור ללקוח?', kind: 'question' },
          { headline: 'כך חוזרים לכל לקוח תוך דקה.', kind: 'statement' },
        ],
      }),
      },
    }
  })

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const { text } = await $.command.run({
    command: 'sort-headlines',
    args: 'כמה זמן לוקח לחזור ללקוח?\nכך חוזרים לכל לקוח תוך דקה.',
  })

  expect(asked).toEqual(['haiku'])
  expect(text).toContain('❓ שאלה · כמה זמן לוקח לחזור ללקוח?')
  expect(text).toContain('❗ קביעה · כך חוזרים לכל לקוח תוך דקה.')
  expect(text).toContain('claude-haiku-test')
})
