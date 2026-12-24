import { useEffect, useId, useRef, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { Icon } from './Icon';
import styles from './controls.module.css';

export function Switch({
  checked,
  onChange,
  label,
  description,
  disabled,
}: {
  checked: boolean;
  onChange(v: boolean): void;
  label: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <label className={styles.switchRow} htmlFor={id} data-disabled={disabled || undefined}>
      <span className={styles.switchText}>
        <span className={styles.switchLabel}>{label}</span>
        {description && <span className={styles.description}>{description}</span>}
      </span>
      <input
        id={id}
        type="checkbox"
        role="switch"
        className={styles.switchInput}
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className={styles.switchTrack} aria-hidden>
        <span className={styles.switchThumb} />
      </span>
    </label>
  );
}

export function Field({ label, hint, children, htmlFor }: { label: ReactNode; hint?: ReactNode; children: ReactNode; htmlFor?: string }) {
  return (
    <div className={styles.field}>
      <label className={styles.fieldLabel} htmlFor={htmlFor}>
        {label}
      </label>
      {children}
      {hint && <span className={styles.description}>{hint}</span>}
    </div>
  );
}

export function TextInput(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={[styles.input, props.className].filter(Boolean).join(' ')} />;
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
  disabled,
}: {
  value: T;
  options: { value: T; label: ReactNode }[];
  onChange(v: T): void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <div className={styles.segmented} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          className={styles.segment}
          data-active={o.value === value || undefined}
          disabled={disabled}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/**
 * Number input with -/+ buttons. The value is committed (clamped) on blur/Enter and immediately for
 * the buttons. `onInput`, if given, also receives every valid value while typing (range-clamped),
 * so drafts can update live; the parent decides whether to debounce remote updates.
 * Outside changes of `value` replace the text unless the user has typed since the last commit;
 * changing `resync` always replaces it (e.g. after the server refused the typed value).
 */
export function Stepper({
  value,
  onCommit,
  onInput,
  min = 0,
  max = Number.MAX_SAFE_INTEGER,
  step = 1,
  label,
  prefix,
  suffix,
  disabled,
  format,
  resync,
}: {
  value: number;
  onCommit(v: number): void;
  onInput?(v: number): void;
  min?: number;
  max?: number;
  step?: number;
  label: string;
  prefix?: string;
  suffix?: string;
  disabled?: boolean;
  /** Display transform for the input (e.g. 0.1 → 10 for percentages); `parse` reverses it. */
  format?: { toInput(v: number): number; fromInput(v: number): number };
  resync?: number;
}) {
  const shown = format ? format.toInput(value) : value;
  const [draft, setDraft] = useState(String(shown));
  /** The user typed something that hasn't been committed yet. */
  const editing = useRef(false);
  const lastResync = useRef(resync);
  useEffect(() => {
    if (lastResync.current !== resync) {
      lastResync.current = resync;
      editing.current = false;
    }
    if (!editing.current) setDraft(String(shown));
  }, [shown, resync]);
  const clamp = (n: number) => Math.min(max, Math.max(min, n));
  const parse = (raw: string) => {
    const n = Number(raw);
    return Number.isFinite(n) && raw.trim() !== '' ? clamp(format ? format.fromInput(n) : n) : null;
  };
  const commit = (raw: string) => {
    editing.current = false;
    const next = parse(raw);
    if (next === null) return setDraft(String(shown));
    setDraft(String(format ? format.toInput(next) : next));
    if (next !== value || onInput) onCommit(next);
  };
  const bump = (dir: 1 | -1) => {
    const next = clamp(Number((value + dir * step).toFixed(6)));
    if (next !== value) onCommit(next);
  };
  return (
    <div className={styles.stepper} data-disabled={disabled || undefined}>
      <button type="button" className={styles.stepBtn} onClick={() => bump(-1)} disabled={disabled || value <= min} aria-label={`Decrease ${label}`}>
        <Icon name="minus" size={16} />
      </button>
      <span className={styles.stepValue}>
        {prefix && <span className={styles.affix}>{prefix}</span>}
        <input
          className={styles.stepInput}
          inputMode="decimal"
          aria-label={label}
          value={draft}
          disabled={disabled}
          onChange={(e) => {
            editing.current = true;
            setDraft(e.target.value);
            const next = onInput ? parse(e.target.value) : null;
            if (next !== null) onInput?.(next);
          }}
          onBlur={(e) => commit(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commit((e.target as HTMLInputElement).value);
          }}
          style={{ width: `${Math.max(1, draft.length) + 1}ch` }}
        />
        {suffix && <span className={styles.affix}>{suffix}</span>}
      </span>
      <button type="button" className={styles.stepBtn} onClick={() => bump(1)} disabled={disabled || value >= max} aria-label={`Increase ${label}`}>
        <Icon name="plus" size={16} />
      </button>
    </div>
  );
}

export function Spinner({ size = 18 }: { size?: number }) {
  return <span className={styles.spinner} style={{ width: size, height: size }} role="status" aria-label="Loading" />;
}

export function Card({ children, className, as: Tag = 'section' }: { children: ReactNode; className?: string; as?: 'section' | 'div' | 'article' }) {
  return <Tag className={[styles.card, className].filter(Boolean).join(' ')}>{children}</Tag>;
}

export function Badge({ children, tone = 'neutral', title }: { children: ReactNode; tone?: 'neutral' | 'accent' | 'danger' | 'warn' | 'info'; title?: string }) {
  return (
    <span className={styles.badge} data-tone={tone} title={title}>
      {children}
    </span>
  );
}
