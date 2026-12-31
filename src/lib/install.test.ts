import { describe, expect, it } from 'vitest'
import { platformOf } from './install'

describe('platformOf', () => {
  it('riconosce iPhone e iPad (che si presenta come un Mac con schermo touch)', () => {
    expect(platformOf('Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1', 5)).toBe('iphone')
    expect(platformOf('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15', 5)).toBe('iphone')
  })
  it('riconosce Android', () => { expect(platformOf('Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/143.0.0.0 Mobile Safari/537.36', 5)).toBe('android') })
  it('tutto il resto è un computer, anche Windows con schermo touch', () => {
    expect(platformOf('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15', 0)).toBe('computer')
    expect(platformOf('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/143.0.0.0 Safari/537.36', 10)).toBe('computer')
  })
})
