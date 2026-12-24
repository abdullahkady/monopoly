import { useEffect } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { connect } from '../connection';
import { useCoreStore, type ConnectionStatus } from '../store';

export interface SessionInfo {
  /** This device's public id (null until the server issued one). */
  clientId: string | null;
  displayName: string;
  setDisplayName(name: string): void;
}

/** Identity of this device. */
export function useSession(): SessionInfo {
  return useCoreStore(
    useShallow((s) => ({ clientId: s.clientId, displayName: s.displayName, setDisplayName: s.setDisplayName })),
  );
}

export interface ConnectionInfo {
  status: ConnectionStatus;
  /** Connected to the server (or not needed, for local dev rooms). */
  online: boolean;
  /** Increments on every successful (re)connect. */
  epoch: number;
}

/** Socket connection status. Opens the connection on first use. */
export function useConnection(opts: { autoConnect?: boolean } = {}): ConnectionInfo {
  const autoConnect = opts.autoConnect ?? true;
  const status = useCoreStore((s) => s.connection);
  const epoch = useCoreStore((s) => s.connectEpoch);
  useEffect(() => {
    if (autoConnect) connect();
  }, [autoConnect]);
  return { status, online: status === 'connected', epoch };
}
