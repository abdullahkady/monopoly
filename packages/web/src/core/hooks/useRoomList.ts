import { useCallback, useEffect, useRef, useState } from 'react';
import type { RoomSummary } from '@monopoly/protocol';
import { listRooms } from '../roomApi';
import { useCoreStore } from '../store';

export interface RoomListView {
  /** Public rooms plus rooms this device is a member of, most recently updated first. */
  rooms: RoomSummary[];
  loading: boolean;
  error: string | null;
  refresh(): void;
}

/** Room browser. Refreshes on connect and every `intervalMs` while mounted. */
export function useRoomList(intervalMs = 8000): RoomListView {
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const epoch = useCoreStore((s) => s.connectEpoch);
  const alive = useRef(true);

  const refresh = useCallback(() => {
    void listRooms().then((res) => {
      if (!alive.current) return;
      setLoading(false);
      if (res.ok) {
        setRooms([...res.data].sort((a, b) => b.updatedAt - a.updatedAt));
        setError(null);
      } else {
        setError(res.error);
      }
    });
  }, []);

  useEffect(() => {
    alive.current = true;
    refresh();
    const t = setInterval(refresh, intervalMs);
    return () => {
      alive.current = false;
      clearInterval(t);
    };
  }, [refresh, intervalMs, epoch]);

  return { rooms, loading, error, refresh };
}
