export interface UseFormGuardOptions {
  /**
   * Whether the form has unsaved changes.
   * Works with React Hook Form, Formik, TanStack Form, or plain useState.
   */
  isDirty: boolean

  /**
   * Message shown in the confirmation dialog when the user tries to leave.
   * Note: Modern browsers do not display custom messages in the beforeunload dialog.
   * The message is used for the SPA navigation confirm() dialog.
   * @default 'You have unsaved changes. Are you sure you want to leave?'
   */
  message?: string

  /**
   * Custom async function to show a confirmation dialog.
   * Return `true` to allow navigation, `false` to prevent it.
   * If not provided, uses the browser's native `window.confirm()`.
   *
   * @example
   * onBlock: () => openMyModal().then(result => result === 'confirm')
   */
  onBlock?: () => Promise<boolean>

  /**
   * Whether the guard is active.
   * Set to `false` to temporarily disable without changing `isDirty`.
   * @default true
   */
  enabled?: boolean
}

export interface UseFormGuardResult {
  /**
   * Whether navigation is currently being guarded.
   * Equals `isDirty && enabled`.
   */
  isBlocked: boolean
}
