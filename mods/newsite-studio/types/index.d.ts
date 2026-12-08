export type Stage = 'plan' | 'build' | 'check' | 'live'
export type Update = { source: string; text: string; at: number }
export type HeadlineKind = 'question' | 'statement'
export type Sorted = { headline: string; kind: HeadlineKind }
export type SortRun = { model: string; items: Sorted[]; at: number; error?: string }

declare module 'claude-code' {
  interface PluginState {
    'newsite-studio': {
      project: string
      stage: Stage
      updates: Shaped<Update[]>
      lastSort: Shaped<SortRun | null>
      isSorting: boolean
      draft: string
    }
  }
}
