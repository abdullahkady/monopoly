import { useId, useState, type ReactNode } from 'react';
import { useAppNavigation, useSession, type RoomView } from '../../../core';
import { Button } from './Button';
import { Card, Field, Spinner, TextInput } from './controls';
import { Logo } from './Logo';
import styles from './RoomGate.module.css';

/** Renders loading / name prompt / error / closed states for a room, or `children` when ready. */
export function RoomGate({ view, children }: { view: RoomView; children: ReactNode }) {
  const nav = useAppNavigation();
  if (view.status === 'ready' && view.room) return <>{children}</>;

  let content: ReactNode;
  switch (view.status) {
    case 'needs-name':
      content = <NamePrompt code={view.code} />;
      break;
    case 'error':
      content = (
        <>
          <h1 className={styles.title}>Couldn't join {view.code}</h1>
          <p className={styles.text}>{view.error}</p>
          <div className={styles.actions}>
            <Button onClick={view.retry} icon="refresh">
              Try again
            </Button>
            <Button variant="primary" onClick={nav.goHome} icon="home">
              Home
            </Button>
          </div>
        </>
      );
      break;
    case 'closed':
      content = (
        <>
          <h1 className={styles.title}>This room is closed</h1>
          <p className={styles.text}>{view.closedReason}</p>
          <Button variant="primary" onClick={nav.goHome} icon="home">
            Back to home
          </Button>
        </>
      );
      break;
    default:
      content = (
        <div className={styles.loading}>
          <Spinner size={28} />
          <span>{view.status === 'connecting' ? 'Connecting…' : `Joining ${view.code}…`}</span>
        </div>
      );
  }
  return (
    <div className={styles.page}>
      <Logo size="sm" />
      <Card className={styles.card}>{content}</Card>
    </div>
  );
}

function NamePrompt({ code }: { code: string }) {
  const { setDisplayName } = useSession();
  const [name, setName] = useState('');
  const id = useId();
  return (
    <form
      className={styles.form}
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) setDisplayName(name.trim());
      }}
    >
      <h1 className={styles.title}>Join room {code}</h1>
      <Field label="Your name" htmlFor={id} hint="Other players will see this.">
        <TextInput id={id} value={name} onChange={(e) => setName(e.target.value)} maxLength={24} autoFocus placeholder="e.g. Alex" />
      </Field>
      <Button type="submit" variant="primary" size="lg" block disabled={!name.trim()}>
        Join
      </Button>
    </form>
  );
}
