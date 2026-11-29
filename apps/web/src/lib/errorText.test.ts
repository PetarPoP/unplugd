import { describe, expect, it } from 'vitest'
import { FreePlayUnavailableError, NotConnectedError, NotEnoughUsdcError, ResultsPendingError } from './data/errors'
import { errorText } from './errorText'
import en from './i18n/en'
import hr from './i18n/hr'

describe('errorText', () => {
  it('translates the errors the app knows', () => {
    expect(errorText(new NotConnectedError(), hr)).toBe(hr.error.notConnected)
    expect(errorText(new NotEnoughUsdcError(), en)).toBe(en.error.notEnoughUsdc)
    expect(errorText(new FreePlayUnavailableError(), hr)).toBe(hr.error.freePlayUnavailable)
    expect(errorText(new ResultsPendingError(), en)).toBe('Results are still being recorded on-chain. Try again in a minute.')
    expect(errorText(new ResultsPendingError(), hr)).toBe(hr.error.resultsPending)
  })

  it('passes other errors through', () => {
    expect(errorText(new Error('Challenge has not started'), en)).toBe('Challenge has not started')
    expect(errorText('boom', en)).toBe('boom')
  })
})
