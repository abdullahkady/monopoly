import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { IconButton } from './Button';
import styles from './Sheet.module.css';

export interface SheetProps {
  open: boolean;
  onClose?: () => void;
  title?: ReactNode;
  subtitle?: ReactNode;
  /** Replaces the default header (title + close button). */
  header?: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
  /** Backdrop tap / Escape close the sheet (default true when onClose is given). */
  dismissible?: boolean;
  /** Extra class for the panel. */
  className?: string;
  /** data-testid of the panel. */
  testId?: string;
  children?: ReactNode;
}

/** Modal dialog: a bottom sheet on phones, a centred card on wider screens. */
export function Sheet({ open, onClose, title, subtitle, header, footer, size = 'md', dismissible, className, testId, children }: SheetProps) {
  const canDismiss = (dismissible ?? true) && !!onClose;
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  // Callers often pass an inline onClose; re-running the focus effect on every render would steal focus.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const t = setTimeout(() => {
      const first = panel.current?.querySelector<HTMLElement>('[data-autofocus], input, select, textarea, button:not([data-close])');
      (first ?? panel.current)?.focus({ preventScroll: true });
    }, 30);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && canDismiss) {
        e.stopPropagation();
        onCloseRef.current?.();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(t);
      document.removeEventListener('keydown', onKey);
      previous?.focus?.({ preventScroll: true });
    };
  }, [open, canDismiss]);

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className={styles.layer} data-modern-root>
          <motion.div
            className={styles.backdrop}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={canDismiss ? onClose : undefined}
          />
          <motion.div
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-labelledby={title ? titleId : undefined}
            tabIndex={-1}
            className={[styles.panel, styles[size], className].filter(Boolean).join(' ')}
            data-testid={testId}
            initial={{ opacity: 0, y: 48, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 48, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 420, damping: 36 }}
          >
            <div className={styles.grabber} aria-hidden />
            {header ??
              ((title || onClose) && (
                <header className={styles.header}>
                  <div className={styles.titles}>
                    {title && (
                      <h2 id={titleId} className={styles.title}>
                        {title}
                      </h2>
                    )}
                    {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
                  </div>
                  {onClose && canDismiss && <IconButton icon="close" label="Close" onClick={onClose} size="sm" data-close />}
                </header>
              ))}
            <div className={styles.body}>{children}</div>
            {footer && <footer className={styles.footer}>{footer}</footer>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
