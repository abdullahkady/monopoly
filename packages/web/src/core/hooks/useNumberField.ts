import { useEffect, useRef, useState, type ChangeEvent, type FocusEvent, type KeyboardEvent } from 'react';
import { numberInputText, parseNumberInput, stepNumber, type NumberFormat } from '../numberField';

export interface NumberFieldOptions {
  value: number;
  onCommit(v: number): void;
  /** Receives every valid (range-clamped) value while typing, so drafts can update live. */
  onInput?(v: number): void;
  min?: number;
  max?: number;
  step?: number;
  format?: NumberFormat;
  /** Changing this always replaces the typed text with `value` (e.g. after the server refused it). */
  resync?: number;
}

export interface NumberField {
  /** Text currently in the input. */
  draft: string;
  /** Spread onto the <input>. */
  inputProps: {
    value: string;
    onChange(e: ChangeEvent<HTMLInputElement>): void;
    onBlur(e: FocusEvent<HTMLInputElement>): void;
    onKeyDown(e: KeyboardEvent<HTMLInputElement>): void;
  };
  decrement(): void;
  increment(): void;
  canDecrement: boolean;
  canIncrement: boolean;
}

/**
 * Number input with -/+ steps. The value is committed (clamped) on blur/Enter and immediately for the
 * steps. Outside changes of `value` replace the text unless the user has typed since the last commit.
 */
export function useNumberField({
  value,
  onCommit,
  onInput,
  min = 0,
  max = Number.MAX_SAFE_INTEGER,
  step = 1,
  format,
  resync,
}: NumberFieldOptions): NumberField {
  const range = { min, max };
  const shown = numberInputText(value, format);
  const [draft, setDraft] = useState(shown);
  /** The user typed something that hasn't been committed yet. */
  const editing = useRef(false);
  const lastResync = useRef(resync);
  useEffect(() => {
    if (lastResync.current !== resync) {
      lastResync.current = resync;
      editing.current = false;
    }
    if (!editing.current) setDraft(shown);
  }, [shown, resync]);

  const commit = (raw: string) => {
    editing.current = false;
    const next = parseNumberInput(raw, range, format);
    if (next === null) return setDraft(shown);
    setDraft(numberInputText(next, format));
    if (next !== value || onInput) onCommit(next);
  };
  const bump = (dir: 1 | -1) => {
    const next = stepNumber(value, dir, step, range);
    if (next !== value) onCommit(next);
  };

  return {
    draft,
    inputProps: {
      value: draft,
      onChange: (e) => {
        editing.current = true;
        setDraft(e.target.value);
        const next = onInput ? parseNumberInput(e.target.value, range, format) : null;
        if (next !== null) onInput?.(next);
      },
      onBlur: (e) => commit(e.target.value),
      onKeyDown: (e) => {
        if (e.key === 'Enter') commit(e.currentTarget.value);
      },
    },
    decrement: () => bump(-1),
    increment: () => bump(1),
    canDecrement: value > min,
    canIncrement: value < max,
  };
}
