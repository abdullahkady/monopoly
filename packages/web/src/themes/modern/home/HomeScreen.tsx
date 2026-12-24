import { useId } from 'react';
import { useConnection, useSession } from '../../../core';
import { AppearanceButton } from '../ui/AppearanceMenu';
import { Card, Field, TextInput } from '../ui/controls';
import { Logo } from '../ui/Logo';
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
          <Logo size="sm" />
          <AppearanceButton />
        </header>

        <section className={styles.hero}>
          <h1 className={styles.title}>Monopoly night, anywhere.</h1>
          <p className={styles.lead}>Play the classic board game with friends — pass one phone around, or everyone on their own device. Bots fill empty seats.</p>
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

        <footer className={styles.footer}>Classic US board · Official rules by default · House rules optional</footer>
      </div>
    </Shell>
  );
}
