import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { freeColors, freeTokens, suggestSeat, useActions, type RoomSnapshot } from '../../../core';
import { Button } from '../ui/Button';
import { Field, TextInput } from '../ui/controls';
import { Sheet } from '../ui/Sheet';
import { ColorPicker, TokenPicker } from './SeatEditor';
import styles from './SeatEditor.module.css';

/** Hot-seat: asks for the new local player's name, token and colour before adding the seat. */
export function AddPlayerSheet({ open, onClose, code, room }: { open: boolean; onClose(): void; code: string; room: RoomSnapshot }) {
  const actions = useActions(code);
  const nameId = useId();
  const [draft, setDraft] = useState(() => suggestSeat(room.seats, { bot: false }));
  const [busy, setBusy] = useState(false);
  const selectedOnce = useRef(false);

  useEffect(() => {
    if (!open) return;
    setDraft(suggestSeat(room.seats, { bot: false }));
    selectedOnce.current = false;
    // Only re-suggest when the sheet opens, not when seats change while it's open.
  }, [open]);

  const takenTokens = new Set<string>(room.seats.map((s) => s.token));
  const takenColors = new Set(room.seats.map((s) => s.color.toLowerCase()));
  // Someone else may grab the chosen token/colour while the sheet is open.
  const token = takenTokens.has(draft.token) ? (freeTokens(room.seats)[0] ?? draft.token) : draft.token;
  const color = takenColors.has(draft.color.toLowerCase()) ? (freeColors(room.seats)[0] ?? draft.color) : draft.color;
  const name = draft.name.trim();

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!name || busy) return;
    setBusy(true);
    try {
      const res = await actions.addSeat({ name, token, color, bot: false });
      if (res.ok) onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Add a player on this device"
      subtitle="Hot-seat: pass the device when it's their turn."
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" icon="user" onClick={() => submit()} disabled={!name || busy}>
            Add player
          </Button>
        </>
      }
    >
      <form className={styles.stack} onSubmit={submit}>
        <Field label="Name" htmlFor={nameId}>
          <TextInput
            id={nameId}
            data-autofocus
            value={draft.name}
            maxLength={24}
            autoComplete="off"
            enterKeyHint="done"
            onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
            onFocus={(e) => {
              if (selectedOnce.current) return;
              selectedOnce.current = true;
              e.currentTarget.select();
            }}
          />
        </Field>
        <Field label="Token">
          <TokenPicker value={token} taken={takenTokens} onChange={(t) => setDraft((d) => ({ ...d, token: t }))} />
        </Field>
        <Field label="Colour">
          <ColorPicker value={color} taken={takenColors} onChange={(c) => setDraft((d) => ({ ...d, color: c }))} />
        </Field>
      </form>
    </Sheet>
  );
}
