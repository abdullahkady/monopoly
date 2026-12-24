import { useState } from 'react';
import { controlsSeat, suggestSeat, useActions, useSession, type RoomSnapshot } from '../../../core';
import { Button } from '../ui/Button';
import { AddPlayerSheet } from './AddPlayerSheet';
import styles from './AddSeatBar.module.css';

export function AddSeatBar({ code, room }: { code: string; room: RoomSnapshot }) {
  const { clientId, displayName } = useSession();
  const actions = useActions(code);
  const hasSeat = room.seats.some((s) => controlsSeat(s, clientId));
  const [adding, setAdding] = useState(false);

  const addHuman = () => {
    if (hasSeat) return setAdding(true);
    return actions.addSeat({ ...suggestSeat(room.seats, { bot: false, name: displayName }), bot: false });
  };
  const addBot = () => actions.addSeat({ ...suggestSeat(room.seats, { bot: true }), bot: true });

  return (
    <div className={styles.bar}>
      <Button variant={hasSeat ? 'secondary' : 'primary'} icon="user" onClick={addHuman} hint={hasSeat ? 'Hot-seat on this device' : undefined}>
        {hasSeat ? 'Add player here' : `Join as ${displayName.trim() || 'player'}`}
      </Button>
      <Button icon="bot" onClick={addBot} hint="Computer player">
        Add bot
      </Button>
      <AddPlayerSheet open={adding} onClose={() => setAdding(false)} code={code} room={room} />
    </div>
  );
}
