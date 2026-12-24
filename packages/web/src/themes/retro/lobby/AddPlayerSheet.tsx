import { useId } from 'react';
import { useAddPlayerModel, type RoomSnapshot } from '../../../core';
import { Button } from '../ui/Button';
import { Field, TextInput } from '../ui/controls';
import { Sheet } from '../ui/Sheet';
import { ColorPicker, TokenPicker } from './SeatEditor';
import styles from './SeatEditor.module.css';

/** Hot-seat: asks for the new local player's name, token and colour before adding the seat. */
export function AddPlayerSheet({ open, onClose, code, room }: { open: boolean; onClose(): void; code: string; room: RoomSnapshot }) {
  const m = useAddPlayerModel(code, room, open, onClose);
  const nameId = useId();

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
          <Button variant="primary" icon="user" onClick={() => m.submit()} disabled={!m.canSubmit}>
            Add player
          </Button>
        </>
      }
    >
      <form className={styles.stack} onSubmit={m.submit}>
        <Field label="Name" htmlFor={nameId}>
          <TextInput
            id={nameId}
            data-autofocus
            value={m.name}
            maxLength={24}
            autoComplete="off"
            enterKeyHint="done"
            onChange={(e) => m.setName(e.target.value)}
            onFocus={m.onNameFocus}
          />
        </Field>
        <Field label="Token">
          <TokenPicker value={m.token} taken={m.takenTokens} onChange={m.setToken} />
        </Field>
        <Field label="Colour">
          <ColorPicker value={m.color} taken={m.takenColors} onChange={m.setColor} />
        </Field>
      </form>
    </Sheet>
  );
}
