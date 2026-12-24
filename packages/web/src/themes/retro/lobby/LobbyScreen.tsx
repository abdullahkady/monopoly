import { useState } from 'react';
import {
  canStartGame,
  MAX_SEATS,
  useActions,
  useAppNavigation,
  useRoom,
  useRoomCode,
  useRoomRules,
  useSession,
} from '../../../core';
import { RuleEditor, RulesSummary } from '../rules/RuleEditor';
import { AppearanceButton } from '../ui/AppearanceMenu';
import { Button, IconButton } from '../ui/Button';
import { Badge, Card } from '../ui/controls';
import { Logo } from '../ui/Logo';
import { RoomGate } from '../ui/RoomGate';
import { Shell } from '../ui/Shell';
import { AddSeatBar } from './AddSeatBar';
import { SeatRow } from './SeatRow';
import { ShareBox } from './ShareBox';
import styles from './LobbyScreen.module.css';

export function LobbyScreen() {
  const code = useRoomCode();
  const view = useRoom(code);
  return (
    <Shell connection={!view.isLocal}>
      <RoomGate view={view}>
        <Lobby code={code} />
      </RoomGate>
    </Shell>
  );
}

function Lobby({ code }: { code: string }) {
  const { room, isHost } = useRoom(code);
  const { clientId } = useSession();
  const actions = useActions(code);
  const nav = useAppNavigation();
  const rules = useRoomRules(code);
  const [rulesOpen, setRulesOpen] = useState(false);
  if (!room || !rules) return null;

  const start = canStartGame(room, clientId);
  const full = room.seats.length >= MAX_SEATS;

  const leave = async () => {
    const res = await actions.leave();
    if (res.ok) nav.goHome();
  };

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <IconButton icon="chevronLeft" label="Home" onClick={nav.goHome} />
        <Logo size="xs" className={styles.logo} />
        <div className={styles.headText}>
          <h1 className={styles.title}>{room.name}</h1>
          <span className={styles.sub}>
            {room.isPublic ? 'Public room' : 'Private room'} · {room.members.filter((m) => m.connected).length} online
          </span>
        </div>
        <AppearanceButton />
      </header>

      <div className={styles.grid}>
        <div className={styles.main}>
          <ShareBox code={code} />

          <Card className={styles.section}>
            <div className={styles.sectionHead}>
              <h2 className={styles.sectionTitle}>Players</h2>
              <Badge tone={room.seats.length >= 2 ? 'accent' : 'neutral'}>
                {room.seats.length} / {MAX_SEATS}
              </Badge>
            </div>
            {room.seats.length === 0 ? (
              <p className={styles.empty}>No players yet. Add yourself, friends on this device, or bots.</p>
            ) : (
              <ul className={styles.seats}>
                {room.seats.map((seat) => (
                  <SeatRow key={seat.playerId} code={code} room={room} seat={seat} />
                ))}
              </ul>
            )}
            {!full && <AddSeatBar code={code} room={room} />}
          </Card>

          <Card className={styles.section}>
            <div className={styles.sectionHead}>
              <h2 className={styles.sectionTitle}>In the room</h2>
            </div>
            <ul className={styles.members}>
              {room.members.map((m) => (
                <li key={m.clientId} className={styles.member}>
                  <span className={styles.dot} data-online={m.connected || undefined} />
                  {m.displayName}
                  {m.clientId === clientId && <Badge>You</Badge>}
                  {m.clientId === room.hostClientId && <Badge tone="warn">Host</Badge>}
                </li>
              ))}
            </ul>
          </Card>
        </div>

        <Card className={`${styles.section} ${styles.rules}`}>
          <div className={styles.sectionHead}>
            <h2 className={styles.sectionTitle}>Rules</h2>
            {rules.isOfficial ? <Badge tone="accent">Official</Badge> : <Badge tone="warn">{rules.diffs.length} house {rules.diffs.length === 1 ? 'rule' : 'rules'}</Badge>}
          </div>
          {isHost ? (
            <>
              <p className={styles.hint}>You're the host — tweak any rule before starting.</p>
              <button type="button" className={styles.rulesToggle} onClick={() => setRulesOpen((o) => !o)} aria-expanded={rulesOpen}>
                {rulesOpen ? 'Hide rule editor' : 'Edit rules'}
              </button>
              {rulesOpen ? <RuleEditor editor={rules} /> : <RulesSummary editor={rules} onShowAll={() => setRulesOpen(true)} />}
            </>
          ) : (
            <RulesSummary editor={rules} />
          )}
        </Card>
      </div>

      <div className={styles.footer}>
        <div className={styles.footerInner}>
          <Button variant="ghost" icon="logOut" onClick={leave}>
            Leave
          </Button>
          {isHost ? (
            <Button variant="primary" size="lg" onClick={actions.start} disabled={!start.ok} icon="play" className={styles.startBtn}>
              {start.ok ? `Start game · ${room.seats.length} players` : start.reason}
            </Button>
          ) : (
            <span className={styles.waiting}>{start.reason}</span>
          )}
        </div>
      </div>
    </div>
  );
}
