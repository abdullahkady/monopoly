import { useState } from 'react';
import { seatPermissions, useActions, useSession, type RoomSnapshot, type Seat } from '../../../core';
import { Button, IconButton } from '../ui/Button';
import { Badge } from '../ui/controls';
import { TokenAvatar } from '../ui/TokenAvatar';
import { SeatEditor } from './SeatEditor';
import styles from './SeatRow.module.css';

export function controllerLabel(seat: Seat, room: RoomSnapshot, clientId: string | null) {
  const c = seat.controller;
  if (c.kind === 'bot') return <Badge tone="info">Bot</Badge>;
  if (c.kind === 'vacant') return <Badge tone="warn">Open seat</Badge>;
  if (c.clientId === clientId) return <Badge tone="accent">This device</Badge>;
  const member = room.members.find((m) => m.clientId === c.clientId);
  return (
    <Badge tone={seat.connected ? 'neutral' : 'danger'}>
      {seat.connected ? member?.displayName ?? 'Remote' : 'Offline'}
    </Badge>
  );
}

export function SeatRow({ code, room, seat }: { code: string; room: RoomSnapshot; seat: Seat }) {
  const { clientId } = useSession();
  const actions = useActions(code);
  const perms = seatPermissions(seat, room, clientId);
  const [editing, setEditing] = useState(false);

  return (
    <li className={styles.row} data-mine={perms.mine || undefined} style={{ ['--c' as string]: seat.color }}>
      <button
        type="button"
        className={styles.main}
        onClick={() => perms.canEdit && setEditing(true)}
        disabled={!perms.canEdit}
        aria-label={perms.canEdit ? `Edit ${seat.name}` : seat.name}
      >
        <TokenAvatar token={seat.token} color={seat.color} size={40} />
        <span className={styles.text}>
          <span className={styles.name}>{seat.name}</span>
          <span className={styles.meta}>{controllerLabel(seat, room, clientId)}</span>
        </span>
      </button>
      {perms.canTake && seat.controller.kind === 'vacant' && (
        <Button size="sm" variant="soft" onClick={() => actions.assignSeat(seat.playerId, { kind: 'me' })}>
          Take seat
        </Button>
      )}
      {perms.canRemove && <IconButton icon="trash" label={`Remove ${seat.name}`} size="sm" onClick={() => actions.removeSeat(seat.playerId)} />}
      <SeatEditor open={editing} onClose={() => setEditing(false)} code={code} room={room} seat={seat} />
    </li>
  );
}
