import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Comment, Sent } from '../types'

const NAME = 'batch-comments'

// Change the tag when a comment's fields change: it declines what an earlier
// version stored, which outlives a reload.
const comments = atom({ plugin: 'batch-comments', key: 'comments' } as const, [], {
  shape: 'comments-1',
})
// The passage a comment is being written on; null while none is.
const draft = atom({ plugin: 'batch-comments', key: 'draft' } as const, null)
// What is typed in the comment field and not yet kept with Enter.
const draftNote = atom(
  { plugin: 'batch-comments', key: 'draftNote' } as const,
  '',
)
// The prompts that carried comments. The chat draws a prompt's row as typed,
// without what a hook put in front of it, so the row is redrawn from here.
const sent = atom({ plugin: 'batch-comments', key: 'sent' } as const, [], {
  shape: 'sent-1',
})
// Whether the band shows the comments one by one: shut until asked for.
const isListOpen = atom(
  { plugin: 'batch-comments', key: 'isListOpen' } as const,
  false,
)

const TEXTS = {
  ko: {
    menu: '댓글 달기',
    menuHint: '모아 두었다가 한 번에 보냅니다',
    notePlaceholder: '이 부분에 대한 댓글',
    save: '저장',
    cancel: '취소',
    waiting: (count: number) => `댓글 ${count}개 대기 중`,
    carried: (count: number) => `[함께 보낸 댓글 ${count}개]`,
    fromSelection: '선택한 부분에 댓글',
    noSelection: '먼저 답변에서 문장을 드래그로 선택하세요',
    list: '목록',
    fold: '접기',
    writing: '댓글 입력 중',
    send: '모두 보내기',
    empty: '아직 댓글이 없습니다. 답변에서 문장을 선택하고 우클릭 → 댓글 달기',
    remove: '삭제',
    clear: '모두 비우기',
    extraLabel: '추가 요청',
    extraPlaceholder: '비워 두고 엔터를 눌러도 됩니다',
    none: '보낼 댓글이 없습니다',
    kept: '전송되지 않아 댓글을 그대로 두었습니다',
    commandDescription: '쌓아 둔 댓글 목록 열기',
    opened: '입력창 위에 댓글 목록을 열었습니다.',
    header:
      '직전 답변의 각 부분에 단 댓글입니다. 하나씩 모두 반영해 답해 주세요.',
    note: '댓글',
    extra: '추가 요청',
  },
  en: {
    menu: 'Comment on this',
    menuHint: 'Kept until you send them all',
    notePlaceholder: 'Your comment on this passage',
    save: 'save',
    cancel: 'Cancel',
    waiting: (count: number) =>
      `${count} comment${count === 1 ? '' : 's'} waiting`,
    carried: (count: number) =>
      `[${count} comment${count === 1 ? '' : 's'} sent with this]`,
    fromSelection: 'Comment on selection',
    noSelection: 'Select a passage of a reply first',
    list: 'List',
    fold: 'Hide',
    writing: 'Commenting on',
    send: 'Send all',
    empty: 'No comments yet. Select a passage of a reply, right-click, Comment on this.',
    remove: 'Delete',
    clear: 'Clear all',
    extraLabel: 'Also',
    extraPlaceholder: 'Optional: Enter sends either way',
    none: 'No comments to send',
    kept: 'Not sent: your comments are kept',
    commandDescription: 'Open the list of comments waiting to be sent',
    opened: 'Comments list opened above the prompt.',
    header:
      'Comments on specific parts of your previous reply. Please address every one.',
    note: 'Comment',
    extra: 'Also',
  },
} as const

type Texts = (typeof TEXTS)[keyof typeof TEXTS]

// A prompt a person entered. Notifications, schedules and other sessions'
// messages pass through untouched, their comments still waiting.
const TYPED = new Set(['composer', 'bridge', 'sdk', 'unclassified'])

const nextId = (list: readonly Comment[]) =>
  `c${1 + Math.max(0, ...list.map(one => Number(one.id.slice(1)) || 0))}`

const brief = (text: string, columns: number) => {
  const line = text.replace(/\s+/g, ' ').trim()

  return `“${line.length > columns ? `${line.slice(0, columns - 1)}…` : line}”`
}

// What the row of a prompt that carried comments shows: the words typed, then
// each comment in one line.
const shownAs = (
  list: readonly Comment[],
  typed: string,
  t: Pick<Texts, 'carried'>,
) =>
  [
    typed.trim(),
    '',
    t.carried(list.length),
    ...list.map(
      (one, index) =>
        `${index + 1}. ${brief(one.quote, 60)} → ${one.note.replace(/\s+/g, ' ')}`,
    ),
  ].join('\n')

export const compose = (
  list: readonly Comment[],
  extra: string,
  t: Pick<Texts, 'header' | 'note' | 'extra'>,
) => {
  const lines: string[] = [t.header, '']

  list.forEach((one, index) => {
    const lead = `${index + 1}. `
    const pad = ' '.repeat(lead.length)
    one.quote.split('\n').forEach((line, row) => {
      lines.push(`${row === 0 ? lead : pad}> ${line}`)
    })
    lines.push(`${pad}${t.note}: ${one.note.replace(/\n/g, `\n${pad}`)}`)
  })

  if (extra.trim() !== '') {
    lines.push('', `${t.extra}: ${extra.trim()}`)
  }

  return lines.join('\n')
}

// Everything is drawn in the band above the prompt. A pane sits in the desktop
// app's side panel, which stays shut when a mod opens one, and its expanded
// seat takes the whole window: either way the reply being read is lost.
let bandId: string | undefined

const focusOn = async ($: EngineInterface, key: string) => {
  if (bandId === undefined) {
    return
  }

  try {
    await $.ui.focus({ requestId: bandId, key })
  } catch {
    // The keyboard is the person's to give: the field waits for a click.
  }
}

// Every comment a send carries: the kept ones, then the one still being
// written, so a send made before Enter in its field loses nothing.
const waiting = async ($: EngineInterface): Promise<readonly Comment[]> => {
  const list = await read($, comments)
  const quote = await read($, draft)
  const note = (await read($, draftNote)).trim()

  return quote !== null && note !== ''
    ? [...list, { id: nextId(list), quote, note }]
    : list
}

// After a send that carried `sent`: nothing of it waits any more.
const settle = async ($: EngineInterface, sent: readonly Comment[]) => {
  const kept = await read($, comments)

  if (sent.length > kept.length) {
    await update($, draft, () => null)
    await update($, draftNote, () => '')
  }

  await update($, comments, () => [])
  await update($, isListOpen, () => false)
}

const begin = async ($: EngineInterface, quote: string) => {
  await update($, isListOpen, () => false)
  await update($, draftNote, () => '')
  await update($, draft, () => quote)
  await focusOn($, 'note')
}

// The band's button: what the person last dragged over, with no right-click.
const beginFromSelection = async ($: EngineInterface, t: Texts) => {
  const selected = (await $.ui.selection())?.text.trim() ?? ''

  if (selected === '') {
    $.ui.toast(t.noSelection)

    return
  }

  await begin($, selected)
}

// Enter on the comment field keeps it; an empty one, or Cancel, drops it.
const keep = async ($: EngineInterface, value: string) => {
  const quote = await read($, draft)
  const note = value.trim()

  if (quote !== null && note !== '') {
    await update($, comments, list => [
      ...list,
      { id: nextId(list), quote, note },
    ])
  }

  await update($, draft, () => null)
  await update($, draftNote, () => '')
}

const showList = async ($: EngineInterface, isShown: boolean) => {
  await update($, draft, () => null)
  await update($, draftNote, () => '')
  await update($, isListOpen, () => isShown)

  if (isShown) {
    await focusOn($, 'extra')
  }
}

// What the person has typed in the chat's own box and not sent: it goes along
// with the comments, as it would had they pressed Enter there.
const readBox = async ($: EngineInterface) => {
  try {
    return (await $.prompt.read()).text.trim()
  } catch {
    return ''
  }
}

const sendAll = async ($: EngineInterface, t: Texts, extra: string) => {
  const list = await waiting($)

  if (list.length === 0) {
    $.ui.toast(t.none)

    return
  }

  const boxed = await readBox($)
  const sent = await $.prompt.submit({
    text: compose(list, [extra.trim(), boxed].filter(Boolean).join('\n'), t),
    asUser: true,
    consent: 'Pressed the control that sends all comments',
  })

  if ('drop' in sent) {
    $.ui.toast(t.kept)

    return
  }

  await settle($, list)

  if (boxed !== '') {
    // Sent: the box would otherwise still hold it, to be sent twice.
    try {
      await $.prompt.fill({ text: '', mode: 'replace' })
    } catch {
      // The draft stays in the box; nothing is lost.
    }
  }
}

export const register: Register = (on, options) => {
  const t: Texts = options.language === 'en' ? TEXTS.en : TEXTS.ko

  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'comments',
      description: t.commandDescription,
    })

    return next(e)
  })

  on('command.run', { command: 'comments' }, async $ => {
    await showList($, true)

    return { text: t.opened }
  })

  on('ui.render', { component: 'ContextMenu' }, ($, e, next) => {
    const selected = e.props.selection?.text.trim() ?? ''

    if (selected === '') {
      return next(e)
    }

    const { Button, Text } = $.ui.resolve(e)

    return (
      <Button key="comment" onPress={() => begin($, selected)}>
        {t.menu} <Text dimColor>{t.menuHint}</Text>
      </Button>
    )
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) {
      return next(e)
    }

    bandId = e.requestId

    const { Box, Button, Input, Text } = $.ui.resolve(e)
    const columns = Math.max(20, e.props.bodyColumns ?? 60)
    const quote = await read($, draft)

    // Writing a comment: the passage, and the field under it.
    if (quote !== null) {
      return (
        <Box flexDirection="column">
          <Text dimColor>
            {t.writing} {brief(quote, columns * 2)}
          </Text>
          <Input
            key="note"
            placeholder={t.notePlaceholder}
            submitLabel={t.save}
            autoFocus
            onInput={value => update($, draftNote, () => value)}
            onSubmit={value => keep($, value)}
          />
          <Box>
            <Button key="cancel" label={t.cancel} dimColor onPress={() => keep($, '')} />
          </Box>
        </Box>
      )
    }

    const list = await read($, comments)
    const isOpen = list.length > 0 && (await read($, isListOpen))
    const row = (
      <Box>
        <Button
          key="selection"
          label={t.fromSelection}
          onPress={() => beginFromSelection($, t)}
        />
        {list.length > 0 && <Text dimColor> · {t.waiting(list.length)} </Text>}
        {list.length > 0 && (
          <Button
            key="list"
            label={isOpen ? t.fold : t.list}
            onPress={() => showList($, !isOpen)}
          />
        )}
        {list.length > 0 && <Text> </Text>}
        {list.length > 0 && (
          <Button key="send" label={t.send} onPress={() => sendAll($, t, '')} />
        )}
      </Box>
    )

    if (!isOpen) {
      return row
    }

    return (
      <Box flexDirection="column">
        {list.map(one => (
          <Box flexDirection="column">
            <Text dimColor>{brief(one.quote, columns)}</Text>
            <Box>
              <Text>→ {one.note} </Text>
              <Button
                key={`delete-${one.id}`}
                label={t.remove}
                dimColor
                onPress={() =>
                  update($, comments, all => all.filter(c => c.id !== one.id))
                }
              />
            </Box>
          </Box>
        ))}
        <Input
          key="extra"
          label={t.extraLabel}
          placeholder={t.extraPlaceholder}
          submitLabel={t.send}
          autoFocus
          onSubmit={value => sendAll($, t, value)}
        />
        <Box>
          <Button
            key="clear"
            label={t.clear}
            dimColor
            onPress={() => update($, comments, () => [])}
          />
        </Box>
        {row}
      </Box>
    )
  })

  on('prompt.submit', async ($, e, next) => {
    if (e.command !== undefined || e.isMeta || !TYPED.has(e.origin.kind)) {
      return next(e)
    }

    const list = await waiting($)

    if (list.length === 0) {
      return next(e)
    }

    // Written before the prompt enters, so its row is drawn with the comments.
    const mark: Sent = { typed: e.text.trim(), shown: shownAs(list, e.text, t) }
    await update($, sent, all => [...all, mark].slice(-30))

    const entered = await next({ ...e, text: compose(list, e.text, t) })

    if ('drop' in entered) {
      await update($, sent, all => all.filter(one => one.shown !== mark.shown))
    } else {
      await settle($, list)
    }

    return entered
  })

  // The row of a prompt that carried comments: the chat shows the typed words
  // alone, so the comments are added to what it draws. The stored message,
  // which the model reads, already holds them.
  on('ui.render', { component: 'UserMessage' }, async ($, e, next) => {
    if (!TYPED.has(e.props.origin.kind)) {
      return next(e)
    }

    const typed = e.props.text.trim()
    const mark = (await read($, sent)).findLast(one => one.typed === typed)

    return mark === undefined
      ? next(e)
      : next({ ...e, props: { ...e.props, text: mark.shown } })
  })
}
