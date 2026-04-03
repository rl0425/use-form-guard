import { renderHook, act } from '@testing-library/react'
import { vi, describe, it, expect, beforeEach } from 'vitest'
import { useFormGuard } from '../src/useFormGuard'

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fireBeforeUnload() {
  // Real browsers dispatch `beforeunload` as a cancelable event.
  // jsdom defaults to cancelable:false, so we must set it explicitly
  // to allow `e.preventDefault()` to flip `defaultPrevented`.
  const event = new Event('beforeunload', { cancelable: true }) as BeforeUnloadEvent
  Object.defineProperty(event, 'returnValue', { writable: true, value: '' })
  window.dispatchEvent(event)
  return event
}

function firePushState(url = '/new-route') {
  window.history.pushState({}, '', url)
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('useFormGuard', () => {
  beforeEach(() => {
    // Navigate to a clean path before each test
    window.history.pushState({}, '', '/')
  })

  // ── Return value ────────────────────────────────────────────────────────────

  describe('isBlocked', () => {
    it('is true when isDirty=true and enabled=true (default)', () => {
      const { result } = renderHook(() => useFormGuard(true))
      expect(result.current.isBlocked).toBe(true)
    })

    it('is false when isDirty=false', () => {
      const { result } = renderHook(() => useFormGuard(false))
      expect(result.current.isBlocked).toBe(false)
    })

    it('is false when enabled=false even if isDirty=true', () => {
      const { result } = renderHook(() =>
        useFormGuard({ isDirty: true, enabled: false }),
      )
      expect(result.current.isBlocked).toBe(false)
    })

    it('reacts to isDirty changes', () => {
      let isDirty = false
      const { result, rerender } = renderHook(() => useFormGuard(isDirty))

      expect(result.current.isBlocked).toBe(false)

      isDirty = true
      rerender()
      expect(result.current.isBlocked).toBe(true)

      isDirty = false
      rerender()
      expect(result.current.isBlocked).toBe(false)
    })
  })

  // ── beforeunload ────────────────────────────────────────────────────────────

  describe('beforeunload', () => {
    it('calls preventDefault and sets returnValue when isDirty=true', () => {
      renderHook(() => useFormGuard(true))

      const event = fireBeforeUnload()

      expect(event.defaultPrevented).toBe(true)
      expect(event.returnValue).not.toBe('')
    })

    it('does NOT call preventDefault when isDirty=false', () => {
      renderHook(() => useFormGuard(false))

      const event = fireBeforeUnload()

      expect(event.defaultPrevented).toBe(false)
    })

    it('does NOT call preventDefault when enabled=false', () => {
      renderHook(() => useFormGuard({ isDirty: true, enabled: false }))

      const event = fireBeforeUnload()

      expect(event.defaultPrevented).toBe(false)
    })

    it('uses the custom message as returnValue', () => {
      const message = 'Custom leave message'
      renderHook(() => useFormGuard({ isDirty: true, message }))

      const event = fireBeforeUnload()

      expect(event.returnValue).toBe(message)
    })

    it('removes the listener on unmount', () => {
      const { unmount } = renderHook(() => useFormGuard(true))
      unmount()

      const event = fireBeforeUnload()

      expect(event.defaultPrevented).toBe(false)
    })

    it('reacts to isDirty becoming true after mount', () => {
      let isDirty = false
      const { rerender } = renderHook(() => useFormGuard(isDirty))

      // Initially not dirty
      expect(fireBeforeUnload().defaultPrevented).toBe(false)

      isDirty = true
      rerender()

      // Now dirty
      expect(fireBeforeUnload().defaultPrevented).toBe(true)
    })

    it('reacts to isDirty becoming false after mount', () => {
      let isDirty = true
      const { rerender } = renderHook(() => useFormGuard(isDirty))

      // Initially dirty
      expect(fireBeforeUnload().defaultPrevented).toBe(true)

      isDirty = false
      rerender()

      // No longer dirty
      expect(fireBeforeUnload().defaultPrevented).toBe(false)
    })
  })

  // ── pushState interception ──────────────────────────────────────────────────

  describe('history.pushState interception', () => {
    it('shows window.confirm when isDirty=true and navigation is attempted', () => {
      const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true)
      renderHook(() => useFormGuard(true))

      firePushState('/about')

      expect(confirmSpy).toHaveBeenCalledOnce()
    })

    it('does NOT show window.confirm when isDirty=false', () => {
      const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true)
      renderHook(() => useFormGuard(false))

      firePushState('/about')

      expect(confirmSpy).not.toHaveBeenCalled()
    })

    it('allows navigation when user confirms', () => {
      vi.spyOn(window, 'confirm').mockReturnValue(true)
      renderHook(() => useFormGuard(true))

      firePushState('/about')

      expect(window.location.pathname).toBe('/about')
    })

    it('blocks navigation when user cancels', () => {
      vi.spyOn(window, 'confirm').mockReturnValue(false)
      renderHook(() => useFormGuard(true))
      const initialPath = window.location.pathname

      firePushState('/about')

      expect(window.location.pathname).toBe(initialPath)
    })

    it('does NOT intercept when enabled=false', () => {
      const confirmSpy = vi.spyOn(window, 'confirm')
      renderHook(() => useFormGuard({ isDirty: true, enabled: false }))

      firePushState('/about')

      expect(confirmSpy).not.toHaveBeenCalled()
      expect(window.location.pathname).toBe('/about')
    })

    it('restores original pushState on unmount', () => {
      const original = window.history.pushState
      const { unmount } = renderHook(() => useFormGuard(true))

      unmount()

      expect(window.history.pushState).toBe(original)
    })

    it('reacts to isDirty change: stops blocking after isDirty becomes false', () => {
      const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true)
      let isDirty = true
      const { rerender } = renderHook(() => useFormGuard(isDirty))

      firePushState('/first')
      expect(confirmSpy).toHaveBeenCalledOnce()

      confirmSpy.mockClear()

      isDirty = false
      rerender()

      firePushState('/second')
      expect(confirmSpy).not.toHaveBeenCalled()
    })
  })

  // ── replaceState interception ───────────────────────────────────────────────

  describe('history.replaceState interception', () => {
    it('shows window.confirm when isDirty=true', () => {
      const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true)
      renderHook(() => useFormGuard(true))

      window.history.replaceState({}, '', '/replaced')

      expect(confirmSpy).toHaveBeenCalledOnce()
    })

    it('restores original replaceState on unmount', () => {
      const original = window.history.replaceState
      const { unmount } = renderHook(() => useFormGuard(true))

      unmount()

      expect(window.history.replaceState).toBe(original)
    })
  })

  // ── Custom onBlock ──────────────────────────────────────────────────────────

  describe('custom onBlock callback', () => {
    it('calls onBlock instead of window.confirm for pushState', async () => {
      const confirmSpy = vi.spyOn(window, 'confirm')
      const onBlock = vi.fn().mockResolvedValue(true)

      renderHook(() => useFormGuard({ isDirty: true, onBlock }))

      firePushState('/about')

      // onBlock is async — wait for the microtask
      await vi.waitFor(() => expect(onBlock).toHaveBeenCalledOnce())
      expect(confirmSpy).not.toHaveBeenCalled()
    })

    it('allows navigation when onBlock resolves true', async () => {
      const onBlock = vi.fn().mockResolvedValue(true)
      renderHook(() => useFormGuard({ isDirty: true, onBlock }))

      firePushState('/about')

      await vi.waitFor(() => expect(window.location.pathname).toBe('/about'))
    })

    it('blocks navigation when onBlock resolves false', async () => {
      const onBlock = vi.fn().mockResolvedValue(false)
      renderHook(() => useFormGuard({ isDirty: true, onBlock }))
      const initialPath = window.location.pathname

      firePushState('/about')

      // Give the promise time to settle
      await new Promise((r) => setTimeout(r, 10))
      expect(window.location.pathname).toBe(initialPath)
    })

    it('also calls onBlock for beforeunload (not applicable — beforeunload uses native dialog)', () => {
      // beforeunload ALWAYS uses the native browser dialog regardless of onBlock.
      // This test documents that behavior.
      const onBlock = vi.fn().mockResolvedValue(true)
      renderHook(() => useFormGuard({ isDirty: true, onBlock }))

      const event = fireBeforeUnload()

      // beforeunload is prevented natively
      expect(event.defaultPrevented).toBe(true)
      // onBlock is NOT called for beforeunload
      expect(onBlock).not.toHaveBeenCalled()
    })
  })

  // ── Object-form overload ────────────────────────────────────────────────────

  describe('object options overload', () => {
    it('accepts { isDirty } as first argument', () => {
      const { result } = renderHook(() => useFormGuard({ isDirty: true }))
      expect(result.current.isBlocked).toBe(true)
    })

    it('accepts { isDirty, enabled }', () => {
      const { result } = renderHook(() =>
        useFormGuard({ isDirty: true, enabled: false }),
      )
      expect(result.current.isBlocked).toBe(false)
    })

    it('accepts { isDirty, message }', () => {
      const message = 'Custom message'
      renderHook(() => useFormGuard({ isDirty: true, message }))

      const event = fireBeforeUnload()
      expect(event.returnValue).toBe(message)
    })
  })
})
