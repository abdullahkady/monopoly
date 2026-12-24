import { useLobbyModel, useRoom, useRoomCode } from '../../../core';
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
  const m = useLobbyModel(code);
  if (!m) return null;
  const { room, rules } = m;

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <IconButton icon="chevronLeft" label="Home" onClick={m.goHome} />
        <Logo size="xs" className={styles.logo} />
        <div className={styles.headText}>
          <h1 className={styles.title}>{room.name}</h1>
          <span className={styles.sub}>{m.subtitle}</span>
        </div>
        <AppearanceButton />
      </header>

      <div className={styles.grid}>
        <div className={styles.main}>
          <ShareBox code={code} />

          <Card className={styles.section}>
            <div className={styles.sectionHead}>
              <h2 className={styles.sectionTitle}>Players</h2>
              <Badge tone={m.enoughSeats ? 'accent' : 'neutral'}>{m.seatCount}</Badge>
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
            {!m.full && <AddSeatBar code={code} room={room} />}
          </Card>

          <Card className={styles.section}>
            <div className={styles.sectionHead}>
              <h2 className={styles.sectionTitle}>In the room</h2>
            </div>
            <ul className={styles.members}>
              {m.members.map(({ member, isMe, isHost }) => (
                <li key={member.clientId} className={styles.member}>
                  <span className={styles.dot} data-online={member.connected || undefined} />
                  {member.displayName}
                  {isMe && <Badge>You</Badge>}
                  {isHost && <Badge tone="warn">Host</Badge>}
                </li>
              ))}
            </ul>
          </Card>
        </div>

        <Card className={`${styles.section} ${styles.rules}`}>
          <div className={styles.sectionHead}>
            <h2 className={styles.sectionTitle}>Rules</h2>
            <Badge tone={m.rulesBadge.tone}>{m.rulesBadge.label}</Badge>
          </div>
          {m.isHost ? (
            <>
              <p className={styles.hint}>You're the host — tweak any rule before starting.</p>
              <button type="button" className={styles.rulesToggle} onClick={m.toggleRules} aria-expanded={m.rulesOpen}>
                {m.rulesOpen ? 'Hide rule editor' : 'Edit rules'}
              </button>
              {m.rulesOpen ? <RuleEditor editor={rules} /> : <RulesSummary editor={rules} onShowAll={m.showRules} />}
            </>
          ) : (
            <RulesSummary editor={rules} />
          )}
        </Card>
      </div>

      <div className={styles.footer}>
        <div className={styles.footerInner}>
          <Button variant="ghost" icon="logOut" onClick={m.leave}>
            Leave
          </Button>
          {m.isHost ? (
            <Button variant="primary" size="lg" onClick={m.start} disabled={!m.canStart} icon="play" className={styles.startBtn}>
              {m.startLabel}
            </Button>
          ) : (
            <span className={styles.waiting}>{m.startLabel}</span>
          )}
        </div>
      </div>
    </div>
  );
}
