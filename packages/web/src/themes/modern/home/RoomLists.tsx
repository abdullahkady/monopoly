import { Link } from 'react-router-dom';
import { formatRelativeTime, useRecentRooms, useRoomList, type RoomSummary } from '../../../core';
import { IconButton } from '../ui/Button';
import { Badge, Card, Spinner } from '../ui/controls';
import { Icon } from '../ui/Icon';
import styles from './HomeCards.module.css';

function statusBadge(status: RoomSummary['status'] | 'unknown', paused?: boolean) {
  if (paused) return <Badge tone="warn">Paused</Badge>;
  if (status === 'playing') return <Badge tone="accent">Playing</Badge>;
  if (status === 'finished') return <Badge>Finished</Badge>;
  if (status === 'lobby') return <Badge tone="info">Lobby</Badge>;
  return null;
}

export function RecentRooms() {
  const { recent, remove } = useRecentRooms();
  if (!recent.length) return null;
  return (
    <Card className={styles.card}>
      <h2 className={styles.listTitle}>Your rooms</h2>
      <ul className={styles.list}>
        {recent.slice(0, 6).map((r) => (
          <li key={r.code} className={styles.listItem}>
            <Link to={`/room/${r.code}`} className={styles.roomLink}>
              <span className={styles.roomCode}>{r.code}</span>
              <span className={styles.roomText}>
                <span className={styles.roomName}>{r.name}</span>
                <span className={styles.roomMeta}>Visited {formatRelativeTime(r.lastVisited)}</span>
              </span>
              {statusBadge(r.status)}
              <Icon name="chevronRight" size={18} className={styles.chev} />
            </Link>
            <IconButton icon="close" label={`Forget ${r.name}`} size="sm" onClick={() => remove(r.code)} />
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function PublicRooms() {
  const { rooms, loading, error, refresh } = useRoomList();
  const { recent } = useRecentRooms();
  const mine = new Set(recent.map((r) => r.code));
  const list = rooms.filter((r) => !mine.has(r.code) && r.status !== 'finished');
  return (
    <Card className={styles.card}>
      <div className={styles.listHead}>
        <h2 className={styles.listTitle}>Open rooms</h2>
        <IconButton icon="refresh" label="Refresh" size="sm" onClick={refresh} />
      </div>
      {loading ? (
        <div className={styles.empty}>
          <Spinner /> Looking for games…
        </div>
      ) : error ? (
        <div className={styles.empty}>{error}</div>
      ) : list.length === 0 ? (
        <div className={styles.empty}>No public games right now — create one!</div>
      ) : (
        <ul className={styles.list}>
          {list.map((r) => (
            <li key={r.code} className={styles.listItem}>
              <Link to={`/room/${r.code}`} className={styles.roomLink}>
                <span className={styles.roomCode}>{r.code}</span>
                <span className={styles.roomText}>
                  <span className={styles.roomName}>{r.name}</span>
                  <span className={styles.roomMeta}>
                    {r.playerCount} player{r.playerCount === 1 ? '' : 's'}
                    {r.vacantSeats > 0 && ` · ${r.vacantSeats} open seat${r.vacantSeats === 1 ? '' : 's'}`}
                    {` · ${formatRelativeTime(r.updatedAt)}`}
                  </span>
                </span>
                {statusBadge(r.status, r.paused)}
                <Icon name="chevronRight" size={18} className={styles.chev} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
