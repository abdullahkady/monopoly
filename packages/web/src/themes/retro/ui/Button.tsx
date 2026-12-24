import { forwardRef, useState, type ButtonHTMLAttributes, type MouseEvent, type ReactNode } from 'react';
import { Icon, type IconName } from './Icon';
import styles from './Button.module.css';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'soft';

export interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'> {
  variant?: ButtonVariant;
  size?: 'sm' | 'md' | 'lg';
  block?: boolean;
  icon?: IconName;
  iconRight?: IconName;
  /** Secondary line under the label (e.g. "Cash after: $1,200"). */
  hint?: ReactNode;
  /** May return a promise; the button shows a spinner and ignores taps until it settles. */
  onClick?: (e: MouseEvent<HTMLButtonElement>) => unknown;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', block, icon, iconRight, hint, className, children, onClick, disabled, type = 'button', ...rest },
  ref,
) {
  const [pending, setPending] = useState(false);
  const handle = async (e: MouseEvent<HTMLButtonElement>) => {
    if (pending || !onClick) return;
    const r = onClick(e);
    if (r instanceof Promise) {
      setPending(true);
      try {
        await r;
      } finally {
        setPending(false);
      }
    }
  };
  const cls = [styles.btn, styles[variant], styles[size], block && styles.block, hint && styles.withHint, className]
    .filter(Boolean)
    .join(' ');
  return (
    <button ref={ref} type={type} className={cls} onClick={handle} disabled={disabled || pending} aria-busy={pending || undefined} {...rest}>
      {pending ? <span className={styles.spinner} aria-hidden /> : icon && <Icon name={icon} size={size === 'sm' ? 16 : 18} />}
      {(children || hint) && (
        <span className={styles.label}>
          {children}
          {hint && <span className={styles.hint}>{hint}</span>}
        </span>
      )}
      {iconRight && <Icon name={iconRight} size={size === 'sm' ? 16 : 18} />}
    </button>
  );
});

export function IconButton({
  icon,
  label,
  variant = 'ghost',
  size = 'md',
  badge,
  className,
  ...rest
}: Omit<ButtonProps, 'children' | 'icon'> & { icon: IconName; label: string; badge?: number }) {
  return (
    <Button
      {...rest}
      variant={variant}
      size={size}
      icon={icon}
      aria-label={label}
      title={label}
      className={[styles.iconOnly, className].filter(Boolean).join(' ')}
    >
      {badge ? <span className={styles.badge}>{badge}</span> : null}
    </Button>
  );
}
