import { useId } from 'react';
import { GROUP_COLORS, GROUP_ORDER, useConnection, useSession } from '../../../core';
import { AppearanceButton } from '../ui/AppearanceMenu';
import { Banknote } from '../ui/Banknotes';
import { Card, Field, TextInput } from '../ui/controls';
import { Logo, Tycoon } from '../ui/Logo';
import { Shell } from '../ui/Shell';
import { CreateRoomCard } from './CreateRoomCard';
import { JoinCard } from './JoinCard';
import { PublicRooms, RecentRooms } from './RoomLists';
import styles from './HomeScreen.module.css';

export function HomeScreen() {
  useConnection();
  const { displayName, setDisplayName } = useSession();
  const nameId = useId();

  return (
    <Shell>
      <div className={styles.page}>
        <header className={styles.top}>
          <span className={styles.edition}>Home edition · Est. tonight</span>
          <AppearanceButton />
        </header>

        <section className={styles.lid}>
          <div className={styles.lidInner}>
            <p className={styles.kicker}>Property trading game</p>
            <h1 className={styles.logoWrap}>
              <Logo size="lg" fluid tilt />
              <span className={styles.srOnly}>Monopoly</span>
            </h1>
            <p className={styles.title}>Monopoly night, anywhere.</p>
            <p className={styles.lead}>
              Play the classic board game with friends — pass one phone around, or everyone on their own device. Bots fill empty seats.
            </p>
            <Tycoon className={styles.tycoon} />
            <div className={styles.notes} aria-hidden>
              <Banknote note={500} size="md" />
              <Banknote note={100} size="md" />
              <Banknote note={20} size="md" />
            </div>
          </div>
          <div className={styles.groups} aria-hidden>
            {GROUP_ORDER.map((g) => (
              <span key={g} style={{ background: GROUP_COLORS[g] }} />
            ))}
          </div>
        </section>

        <div className={styles.grid}>
          <div className={styles.col}>
            <Card className={styles.nameCard}>
              <Field label="Your name" htmlFor={nameId} hint="Shown to other players in your rooms.">
                <TextInput
                  id={nameId}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="e.g. Alex"
                  maxLength={24}
                  autoComplete="nickname"
                  enterKeyHint="done"
                />
              </Field>
            </Card>
            <CreateRoomCard />
          </div>
          <div className={styles.col}>
            <JoinCard />
            <RecentRooms />
            <PublicRooms />
          </div>
        </div>

        <footer className={styles.footer}>
          For 2 to 8 players · Classic US board · Official rules by default · House rules optional
        </footer>
      </div>
    </Shell>
  );
}
