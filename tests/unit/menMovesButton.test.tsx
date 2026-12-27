// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { dictionaries } from '@/i18n/context'
import { I18nProvider } from '@/i18n/I18nProvider'
import { DANCES, TRICKS, onAsked, setDoing, type Act } from '@/lib/acts'
import { MenMoves } from '@/sections/MenMoves'

/** The button for what the person of /men can be asked to do. */

const { moves } = dictionaries.en.men
const asked: (readonly Act[])[] = []
const opened = vi.fn()
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

beforeEach(() => {
  asked.length = 0
  vi.stubGlobal('AudioContext', class {
    constructor() {
      opened()
    }
    resume = async () => {}
  })
  window.history.replaceState(null, '', '/men?lang=en')
  render(
    <I18nProvider>
      <MenMoves />
    </I18nProvider>,
  )
})
afterEach(() => {
  act(() => onAsked(null))
  cleanup()
  vi.unstubAllGlobals()
})
const come = () => act(() => onAsked((it) => void asked.push(it)))

it('is not there where nobody moves', () => {
  expect(screen.queryByRole('button')).toBeNull()
  come()
  expect(screen.getByRole('button', { name: moves.name }).getAttribute('aria-expanded')).toBe('false')
})

it('has everything there is to ask for, but not the finger, and goes out of the way when asked', () => {
  come()
  press(moves.name)
  const all = screen.getByRole('group', { name: moves.name })
  expect([...all.querySelectorAll('button')].map((it) => it.textContent)).toEqual([...DANCES, ...TRICKS].map((it) => moves.do[it]))
  press(moves.do.clap)
  expect(opened).not.toHaveBeenCalled()
  expect(screen.queryByRole('group')).toBeNull()
  expect(document.activeElement).toBe(screen.getByRole('button', { name: moves.name }))
  press(moves.name)
  press(moves.do.lazgi)
  // Within the press, or an iPhone lets nothing be heard of it.
  expect(opened).toHaveBeenCalledOnce()
  expect(asked).toEqual([['clap'], ['lazgi']])
})

it('ends a dance while there is one, and has whoever sits stand up', () => {
  come()
  act(() => setDoing({ act: 'polka' }))
  press(moves.stop)
  expect(asked).toEqual([[]])
  act(() => setDoing({ act: null, stands: 'sit' }))
  press(moves.name)
  expect(screen.queryByRole('button', { name: moves.do.sit })).toBeNull()
  press(moves.do.stand)
  expect(asked).toEqual([[], ['stand']])
})

it('is put away by Escape, or by a press on anything else', () => {
  come()
  press(moves.name)
  fireEvent.keyDown(document, { key: 'Escape' })
  expect(screen.queryByRole('group')).toBeNull()
  press(moves.name)
  fireEvent.pointerDown(document.body)
  expect(screen.queryByRole('group')).toBeNull()
})
