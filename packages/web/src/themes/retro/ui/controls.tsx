import { useId, type InputHTMLAttributes, type ReactNode } from 'react';
import { useNumberField, type NumberFieldOptions } from '../../../core';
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

/** Number input with -/+ buttons (behaviour: `useNumberField`). */
export function Stepper({
  label,
  prefix,
  suffix,
  disabled,
  ...field
}: NumberFieldOptions & {
  label: string;
  prefix?: string;
  suffix?: string;
  disabled?: boolean;
}) {
  const f = useNumberField(field);
  return (
    <div className={styles.stepper} data-disabled={disabled || undefined}>
      <button type="button" className={styles.stepBtn} onClick={f.decrement} disabled={disabled || !f.canDecrement} aria-label={`Decrease ${label}`}>
        <Icon name="minus" size={16} />
      </button>
      <span className={styles.stepValue}>
        {prefix && <span className={styles.affix}>{prefix}</span>}
        <input
          className={styles.stepInput}
          inputMode="decimal"
          aria-label={label}
          disabled={disabled}
          {...f.inputProps}
          style={{ width: `${Math.max(1, f.draft.length) + 1}ch` }}
        />
        {suffix && <span className={styles.affix}>{suffix}</span>}
      </span>
      <button type="button" className={styles.stepBtn} onClick={f.increment} disabled={disabled || !f.canIncrement} aria-label={`Increase ${label}`}>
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
