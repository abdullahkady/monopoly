import { useSeatRowModel, type RoomSnapshot, type Seat } from '../../../core';
import { Button, IconButton } from '../ui/Button';
import { Badge } from '../ui/controls';
import { TokenAvatar } from '../ui/TokenAvatar';
import { SeatEditor } from './SeatEditor';
import styles from './SeatRow.module.css';

export function SeatRow({ code, room, seat }: { code: string; room: RoomSnapshot; seat: Seat }) {
  const m = useSeatRowModel(code, room, seat);
  const { perms } = m;

  return (
    <li className={styles.row} data-mine={perms.mine || undefined} style={{ ['--c' as string]: seat.color }}>
      <button
        type="button"
        className={styles.main}
        onClick={m.startEditing}
        disabled={!perms.canEdit}
        aria-label={perms.canEdit ? `Edit ${seat.name}` : seat.name}
      >
        <TokenAvatar token={seat.token} color={seat.color} size={40} />
        <span className={styles.text}>
          <span className={styles.name}>{seat.name}</span>
          <span className={styles.meta}>
            <Badge tone={m.controller.tone}>{m.controller.label}</Badge>
          </span>
        </span>
      </button>
      {m.canTakeOpenSeat && (
        <Button size="sm" variant="soft" onClick={m.take}>
          Take seat
        </Button>
      )}
      {perms.canRemove && <IconButton icon="trash" label={`Remove ${seat.name}`} size="sm" onClick={m.remove} />}
      <SeatEditor open={m.editing} onClose={m.stopEditing} code={code} room={room} seat={seat} />
    </li>
  );
}
