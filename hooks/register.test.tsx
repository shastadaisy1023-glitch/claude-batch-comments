import { expect, test } from 'claude-code/testing'

const NAME = 'batch-comments'
const MENU = { plugin: NAME, surface: 'desktop', component: 'ContextMenu' } as const
const BAND = {
  plugin: NAME,
  surface: 'desktop',
  component: 'AbovePrompt',
  props: {
    bodyColumns: 60,
    scroll: { offset: 0, bodyRows: 20 },
    view: {},
    hasSurvey: false,
    isCollapsed: false,
    isWorking: false,
    maxRows: 20,
  },
} as const

// Each hook here stands for the engine beneath the mod.
const engine = (on: any, selected?: string, box = '') => {
  const seen = {
    filled: [] as string[],
    opened: [] as string[],
    sent: [] as string[],
    toasts: [] as string[],
  }
  on('ui.selection', () => ({
    value: selected === undefined ? undefined : { text: selected },
  }))
  // The mod draws in the band alone: a pane would sit in a side panel the
  // person may have shut, or take the whole window.
  on('ui.open', (_: unknown, e: { id: string }) => {
    seen.opened.push(e.id)

    return { value: { isPlaced: true } }
  })
  // The chat's own input box: what is typed there, and a write over it.
  on('prompt.read', () => ({ value: { text: box, cursor: box.length } }))
  on('prompt.fill', (_: unknown, e: { text: string }) => {
    seen.filled.push(e.text)

    return { isFilled: true, text: e.text, cursor: e.text.length }
  })
  on('ui.focus', () => ({ value: {} }))
  on('ui.toast', (_: unknown, e: { text: string }) => {
    seen.toasts.push(e.text)

    return { value: undefined }
  })
  on('prompt.submit', (_: unknown, e: { text: string }) => {
    seen.sent.push(e.text)

    return { text: e.text }
  })

  return seen
}

// One look at the band: mounted fresh, so it shows what the state now holds.
const band = async ($: any, act: (ui: any) => Promise<any>) => {
  const ui = await $.ui.mount(BAND)
  const answer = await act(ui)
  await ui.unmount()

  return answer
}

const comment = async ($: any, quote: string, note: string) => {
  const menu = await $.ui.mount({ ...MENU, props: { selection: { text: quote } } })
  await menu.press({ key: 'comment' })
  await menu.unmount()
  await band($, ui => ui.input({ key: 'note', text: note }))
}

const typed = (text: string) => ({
  text,
  wait: false,
  origin: { kind: 'composer' } as const,
})

test('a right-click with no selection adds no row', async $ => {
  const menu = await $.ui.mount({ ...MENU, props: {} })

  expect(await menu.find({ type: 'Button' })).toBeUndefined()
  await menu.unmount()
})

test('the row puts a comment field above the prompt, and Enter keeps the comment', async ($, on) => {
  const seen = engine(on)
  const menu = await $.ui.mount({ ...MENU, props: { selection: { text: 'first passage' } } })
  await menu.press({ key: 'comment' })
  await menu.unmount()

  const quoted = await band($, ui => ui.find({ type: 'Text', text: /first passage/ }))
  expect(quoted?.text).toMatch(/first passage/)
  await band($, ui => ui.input({ key: 'note', text: 'explain this' }))

  // Kept: the field is gone and the count shows.
  expect(await band($, ui => ui.find({ key: 'note' }))).toBeUndefined()
  expect((await band($, ui => ui.find({ type: 'Text', text: /1/ })))?.text).toMatch(/1/)
  expect(seen.opened).toEqual([])
})

test('the band button comments on the last selection, with no right-click', async ($, on) => {
  const seen = engine(on, '  dragged passage\n')
  await band($, ui => ui.press({ key: 'selection' }))

  const quoted = await band($, ui => ui.find({ type: 'Text', text: /dragged passage/ }))
  expect(quoted?.text).toMatch(/dragged passage/)
  expect(await band($, ui => ui.find({ key: 'note' }))).toBeDefined()
  expect(seen.opened).toEqual([])
})

test('the band button says so when nothing is selected', async ($, on) => {
  const seen = engine(on)
  await band($, ui => ui.press({ key: 'selection' }))

  expect(await band($, ui => ui.find({ key: 'note' }))).toBeUndefined()
  expect(seen.toasts.length).toBe(1)
})

test('cancel drops the comment being written', async ($, on) => {
  engine(on, 'dragged passage')
  await band($, ui => ui.press({ key: 'selection' }))
  await band($, ui => ui.press({ key: 'cancel' }))

  expect(await band($, ui => ui.find({ key: 'note' }))).toBeUndefined()
  expect(await band($, ui => ui.find({ key: 'send' }))).toBeUndefined()
})

test('with no comment waiting the band offers no send and a prompt is left alone', async ($, on) => {
  const seen = engine(on)

  expect(await band($, ui => ui.find({ key: 'send' }))).toBeUndefined()
  expect(await band($, ui => ui.find({ key: 'list' }))).toBeUndefined()

  await $.prompt.submit(typed('hello'))
  expect(seen.sent).toEqual(['hello'])
})

test('the next typed prompt carries every comment, once', { options: { language: 'en' } }, async ($, on) => {
  const seen = engine(on)
  await comment($, 'alpha\nbeta', 'why?')
  await comment($, 'gamma', 'shorter please')

  await $.prompt.submit(typed('and add an example'))
  await $.prompt.submit(typed('thanks'))

  expect(seen.sent).toEqual([
    [
      'Comments on specific parts of your previous reply. Please address every one.',
      '',
      '1. > alpha',
      '   > beta',
      '   Comment: why?',
      '2. > gamma',
      '   Comment: shorter please',
      '',
      'Also: and add an example',
    ].join('\n'),
    'thanks',
  ])
})

test('a slash command and a prompt nobody typed carry no comment', async ($, on) => {
  const seen = engine(on)
  await comment($, 'alpha', 'why?')

  await $.prompt.submit({ ...typed('/help'), command: { name: 'help', args: '' } })
  await $.prompt.submit({ text: 'done', wait: false, origin: { kind: 'task-notification' } })

  expect(seen.sent).toEqual(['/help', 'done'])
})

test('the list opens in the band; one comment is deleted, the rest sent by Enter', { options: { language: 'en' } }, async ($, on) => {
  const seen = engine(on)
  await comment($, 'alpha', 'why?')
  await comment($, 'gamma', 'shorter please')

  // Shut until asked for: nothing but one row stands over the prompt.
  expect(await band($, ui => ui.find({ key: 'delete-c1' }))).toBeUndefined()

  await band($, ui => ui.press({ key: 'list' }))
  expect((await band($, ui => ui.find({ type: 'Text', text: /why\?/ })))?.text).toMatch(/why\?/)
  await band($, ui => ui.press({ key: 'delete-c1' }))
  await band($, ui => ui.input({ key: 'extra', text: '' }))

  expect(seen.sent).toEqual([
    [
      'Comments on specific parts of your previous reply. Please address every one.',
      '',
      '1. > gamma',
      '   Comment: shorter please',
    ].join('\n'),
  ])
  expect(await band($, ui => ui.find({ key: 'send' }))).toBeUndefined()
  expect(await band($, ui => ui.find({ key: 'extra' }))).toBeUndefined()
  expect(seen.opened).toEqual([])
})

test('Send all takes the message waiting in the prompt box along, and empties the box', { options: { language: 'en' } }, async ($, on) => {
  const seen = engine(on, undefined, '  make it shorter  ')
  await comment($, 'alpha', 'why?')
  await band($, ui => ui.press({ key: 'send' }))

  expect(seen.sent).toEqual([
    [
      'Comments on specific parts of your previous reply. Please address every one.',
      '',
      '1. > alpha',
      '   Comment: why?',
      '',
      'Also: make it shorter',
    ].join('\n'),
  ])
  expect(seen.filled).toEqual([''])
})

test('Send all with an empty prompt box sends the comments alone and writes nothing', { options: { language: 'en' } }, async ($, on) => {
  const seen = engine(on)
  await comment($, 'alpha', 'why?')
  await band($, ui => ui.press({ key: 'send' }))

  expect(seen.sent.length).toBe(1)
  expect(seen.sent[0]).not.toMatch(/Also:/)
  expect(seen.filled).toEqual([])
})

test('a comment still being written goes along with a regular send', { options: { language: 'en' } }, async ($, on) => {
  const seen = engine(on)
  await comment($, 'alpha', 'why?')
  const menu = await $.ui.mount({ ...MENU, props: { selection: { text: 'gamma' } } })
  await menu.press({ key: 'comment' })
  await menu.unmount()
  // Typed in the comment field, Enter not pressed there.
  await band($, ui => ui.input({ key: 'note', text: 'shorter please', kind: 'change' }))

  await $.prompt.submit(typed('and add an example'))

  expect(seen.sent).toEqual([
    [
      'Comments on specific parts of your previous reply. Please address every one.',
      '',
      '1. > alpha',
      '   Comment: why?',
      '2. > gamma',
      '   Comment: shorter please',
      '',
      'Also: and add an example',
    ].join('\n'),
  ])
  expect(await band($, ui => ui.find({ key: 'note' }))).toBeUndefined()
  expect(await band($, ui => ui.find({ key: 'send' }))).toBeUndefined()
})

test('a comment field left empty holds nothing back from a regular send', async ($, on) => {
  const seen = engine(on, 'dragged passage')
  await band($, ui => ui.press({ key: 'selection' }))

  await $.prompt.submit(typed('hello'))

  expect(seen.sent).toEqual(['hello'])
})

test('the row of a regular send shows the comments it carried, and no other row does', { options: { language: 'en' } }, async ($, on) => {
  engine(on)
  // The engine's own drawing of a row: the text that reached it.
  on('ui.render', ($: any, e: any) => {
    const { Text } = $.ui.resolve(e)

    return <Text>{String(e.props.text)}</Text>
  })
  await comment($, 'alpha', 'why?')
  await $.prompt.submit(typed('and add an example'))

  const row = (text: string) => ({
    plugin: NAME,
    surface: 'desktop' as const,
    component: 'UserMessage' as const,
    requestId: `row:${text}`,
    props: { text, origin: { kind: 'composer' } as const, isExpanded: true },
  })
  const carried = await $.ui.mount(row('and add an example'))
  expect((await carried.find({ type: 'Text' }))?.text).toBe(
    ['and add an example', '', '[1 comment sent with this]', '1. “alpha” → why?'].join('\n'),
  )
  await carried.unmount()

  const plain = await $.ui.mount(row('thanks'))
  expect((await plain.find({ type: 'Text' }))?.text).toBe('thanks')
  await plain.unmount()
})
