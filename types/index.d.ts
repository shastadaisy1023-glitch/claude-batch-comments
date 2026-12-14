export type Comment = { id: string; quote: string; note: string }
// A prompt that carried comments: as typed, and as its row shows it.
export type Sent = { typed: string; shown: string }

declare module 'claude-code' {
  interface PluginState {
    'batch-comments': {
      comments: Shaped<Comment[]>
      draft: string | null
      draftNote: string
      isListOpen: boolean
      sent: Shaped<Sent[]>
    }
  }
}
