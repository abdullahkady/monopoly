import { useAddSeatBarModel, type RoomSnapshot } from '../../../core';
import { Button } from '../ui/Button';
import { AddPlayerSheet } from './AddPlayerSheet';
import styles from './AddSeatBar.module.css';

export function AddSeatBar({ code, room }: { code: string; room: RoomSnapshot }) {
  const m = useAddSeatBarModel(code, room);

  return (
    <div className={styles.bar}>
      <Button variant={m.hasSeat ? 'secondary' : 'primary'} icon="user" onClick={m.addHuman} hint={m.hasSeat ? 'Hot-seat on this device' : undefined}>
        {m.humanLabel}
      </Button>
      <Button icon="bot" onClick={m.addBot} hint="Computer player">
        Add bot
      </Button>
      <AddPlayerSheet open={m.adding} onClose={m.closeAdding} code={code} room={room} />
    </div>
  );
}
