import { useId } from 'react';
import { PLAYER_COLORS, TOKENS, useSeatEditorModel, type RoomSnapshot, type Seat } from '../../../core';
import { Button } from '../ui/Button';
import { Field, TextInput } from '../ui/controls';
import { Icon } from '../ui/Icon';
import { Sheet } from '../ui/Sheet';
import styles from './SeatEditor.module.css';

export function TokenPicker({ value, taken, onChange }: { value: string; taken: Set<string>; onChange(id: Seat['token']): void }) {
  return (
    <div className={styles.tokens} role="radiogroup" aria-label="Token">
      {TOKENS.map((t) => {
        const unavailable = taken.has(t.id) && t.id !== value;
        return (
          <button
            key={t.id}
            type="button"
            role="radio"
            aria-checked={t.id === value}
            aria-label={t.label}
            title={unavailable ? `${t.label} (taken)` : t.label}
            disabled={unavailable}
            className={styles.token}
            data-active={t.id === value || undefined}
            onClick={() => onChange(t.id)}
          >
            <span aria-hidden>{t.emoji}</span>
          </button>
        );
      })}
    </div>
  );
}

export function ColorPicker({ value, taken, onChange }: { value: string; taken: Set<string>; onChange(c: string): void }) {
  return (
    <div className={styles.colors} role="radiogroup" aria-label="Colour">
      {PLAYER_COLORS.map((c) => {
        const unavailable = taken.has(c.toLowerCase()) && c.toLowerCase() !== value.toLowerCase();
        const active = c.toLowerCase() === value.toLowerCase();
        return (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={`Colour ${c}${unavailable ? ' (taken)' : ''}`}
            disabled={unavailable}
            className={styles.color}
            data-active={active || undefined}
            style={{ ['--c' as string]: c }}
            onClick={() => onChange(c)}
          >
            {active && <Icon name="check" size={16} />}
          </button>
        );
      })}
    </div>
  );
}

export function SeatEditor({ open, onClose, code, room, seat }: { open: boolean; onClose(): void; code: string; room: RoomSnapshot; seat: Seat }) {
  const m = useSeatEditorModel(code, room, seat, open, onClose);
  const nameId = useId();

  return (
    <Sheet
      open={open}
      onClose={m.close}
      title="Edit player"
      size="sm"
      footer={
        <Button variant="primary" onClick={m.close}>
          Done
        </Button>
      }
    >
      <div className={styles.stack}>
        <Field label="Name" htmlFor={nameId}>
          <TextInput id={nameId} value={m.name} maxLength={24} onChange={(e) => m.setName(e.target.value)} onBlur={m.saveName} />
        </Field>
        <Field label="Token">
          <TokenPicker value={seat.token} taken={m.takenTokens} onChange={m.setToken} />
        </Field>
        <Field label="Colour">
          <ColorPicker value={seat.color} taken={m.takenColors} onChange={m.setColor} />
        </Field>
      </div>
    </Sheet>
  );
}
