import { useEffect, useRef } from 'react'
import type { UseFormGuardOptions, UseFormGuardResult } from './types'

const DEFAULT_MESSAGE =
  'You have unsaved changes. Are you sure you want to leave?'

function normalizeOptions(
  isDirtyOrOptions: boolean | UseFormGuardOptions,
  baseOptions?: Omit<UseFormGuardOptions, 'isDirty'>,
): UseFormGuardOptions {
  if (typeof isDirtyOrOptions === 'boolean') {
    return { isDirty: isDirtyOrOptions, ...baseOptions }
  }
  return isDirtyOrOptions
}

/**
 * useFormGuard
 *
 * Framework-agnostic React hook that prevents accidental navigation
 * when a form has unsaved changes. Works with React Hook Form, Formik,
 * TanStack Form, or any plain boolean dirty state.
 *
 * Covers:
 * - Browser tab close / refresh (beforeunload)
 * - SPA navigation via history.pushState / replaceState (Next.js App Router, React Router, etc.)
 * - Browser back / forward buttons (popstate)
 *
 * @example
 * // With React Hook Form
 * const { formState: { isDirty } } = useForm()
 * useFormGuard(isDirty)
 *
 * @example
 * // With any boolean state
 * const [isDirty, setIsDirty] = useState(false)
 * useFormGuard(isDirty)
 *
 * @example
 * // With custom dialog
 * useFormGuard({ isDirty, onBlock: () => openConfirmModal() })
 */
export function useFormGuard(
  isDirty: boolean,
  options?: Omit<UseFormGuardOptions, 'isDirty'>,
): UseFormGuardResult
export function useFormGuard(options: UseFormGuardOptions): UseFormGuardResult
export function useFormGuard(
  isDirtyOrOptions: boolean | UseFormGuardOptions,
  baseOptions?: Omit<UseFormGuardOptions, 'isDirty'>,
): UseFormGuardResult {
  const {
    isDirty,
    message = DEFAULT_MESSAGE,
    onBlock,
    enabled = true,
  } = normalizeOptions(isDirtyOrOptions, baseOptions)

  const shouldBlock = enabled && isDirty

  // Use refs for the latest values inside event listeners (avoids stale closures)
  const shouldBlockRef = useRef(shouldBlock)
  const onBlockRef = useRef(onBlock)
  const messageRef = useRef(message)

  // Keep refs in sync with the latest render values
  shouldBlockRef.current = shouldBlock
  onBlockRef.current = onBlock
  messageRef.current = message

  // ─── 1. beforeunload: browser tab close / refresh ───────────────────────
  useEffect(() => {
    if (typeof window === 'undefined') return

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!shouldBlockRef.current) return
      // Standard way to trigger the browser's native "Leave site?" dialog.
      // Modern browsers ignore the custom returnValue string for security reasons.
      e.preventDefault()
      e.returnValue = messageRef.current
    }

    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, []) // Empty deps: event listener is stable; shouldBlockRef handles reactivity

  // ─── 2. SPA navigation: history.pushState / replaceState ─────────────────
  //
  // Intercepts programmatic navigation (router.push, <Link> clicks in Next.js,
  // react-router navigate(), etc.) by patching the History API.
  //
  // Note: For async custom dialogs (`onBlock`), navigation is held until
  // the promise resolves. The router will resume at the originally requested URL.
  useEffect(() => {
    if (typeof window === 'undefined') return

    const originalPushState = window.history.pushState
    const originalReplaceState = window.history.replaceState

    const createInterceptor = (
      original: typeof window.history.pushState,
    ): typeof window.history.pushState => {
      return function (
        this: History,
        data: unknown,
        unused: string,
        url?: string | URL | null,
      ) {
        if (!shouldBlockRef.current) {
          return original.call(window.history, data, unused, url)
        }

        const proceed = () => original.call(window.history, data, unused, url)

        if (onBlockRef.current) {
          onBlockRef.current().then((confirmed) => {
            if (confirmed) proceed()
          })
        } else {
          // Synchronous native confirm — works in all browsers
          if (window.confirm(messageRef.current)) {
            proceed()
          }
        }
      }
    }

    window.history.pushState = createInterceptor(originalPushState)
    window.history.replaceState = createInterceptor(originalReplaceState)

    return () => {
      window.history.pushState = originalPushState
      window.history.replaceState = originalReplaceState
    }
  }, []) // Empty deps: refs handle reactivity

  // ─── 3. popstate: browser back / forward button ──────────────────────────
  useEffect(() => {
    if (typeof window === 'undefined') return

    // Flag to prevent the re-entrant popstate fired by history.go(1)
    let isHandling = false

    const handlePopState = () => {
      if (!shouldBlockRef.current || isHandling) return

      isHandling = true

      // Immediately reverse the back-navigation so the URL stays current
      window.history.go(1)

      // Wait for go(1) to take effect, then show the dialog
      setTimeout(() => {
        isHandling = false

        const proceed = () => window.history.go(-1)

        if (onBlockRef.current) {
          onBlockRef.current().then((confirmed) => {
            if (confirmed) proceed()
          })
        } else {
          if (window.confirm(messageRef.current)) {
            proceed()
          }
        }
      }, 100)
    }

    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, []) // Empty deps: refs handle reactivity

  return { isBlocked: shouldBlock }
}
