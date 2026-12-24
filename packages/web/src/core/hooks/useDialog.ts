import { useEffect, useId, useRef, type RefObject } from 'react';

/** Selector for the element a dialog focuses when it opens (close buttons carry `data-close`). */
export const DIALOG_AUTOFOCUS = '[data-autofocus], input, select, textarea, button:not([data-close])';

export interface DialogOptions {
  open: boolean;
  /** Called on Escape when `dismissible`. */
  onDismiss?: () => void;
  dismissible: boolean;
}

export interface DialogBehaviour<T extends HTMLElement> {
  /** Attach to the dialog panel (role="dialog"). */
  panelRef: RefObject<T>;
  /** Use as the title's id and the panel's aria-labelledby. */
  titleId: string;
}

/**
 * Modal dialog behaviour without markup: focuses the first field (or the panel) once it has rendered,
 * closes on Escape when dismissible, and gives focus back to where it was when the dialog closes.
 */
export function useDialog<T extends HTMLElement = HTMLDivElement>({ open, onDismiss, dismissible }: DialogOptions): DialogBehaviour<T> {
  const titleId = useId();
  const panelRef = useRef<T>(null);
  // Callers often pass an inline onDismiss; re-running the focus effect on every render would steal focus.
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const t = setTimeout(() => {
      const panel = panelRef.current;
      // Someone already focused a field in the dialog; moving focus now would send their next key elsewhere.
      if (panel?.contains(document.activeElement)) return;
      const first = panel?.querySelector<HTMLElement>(DIALOG_AUTOFOCUS);
      (first ?? panel)?.focus({ preventScroll: true });
    }, 30);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && dismissible) {
        e.stopPropagation();
        onDismissRef.current?.();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(t);
      document.removeEventListener('keydown', onKey);
      previous?.focus?.({ preventScroll: true });
    };
  }, [open, dismissible]);

  return { panelRef, titleId };
}
