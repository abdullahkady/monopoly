import { useId, useState, type FormEvent } from 'react';
import { normalizeRoomCode, useAppNavigation } from '../../../core';
import { Button } from '../ui/Button';
import { Card, TextInput } from '../ui/controls';
import { Icon } from '../ui/Icon';
import styles from './HomeCards.module.css';

export function JoinCard() {
  const nav = useAppNavigation();
  const [code, setCode] = useState('');
  const id = useId();
  const valid = normalizeRoomCode(code);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (valid) nav.goToRoom(valid);
  };

  return (
    <Card className={styles.card}>
      <div className={styles.cardHead}>
        <span className={styles.cardIcon} data-tone="info">
          <Icon name="users" />
        </span>
        <div>
          <h2 className={styles.cardTitle}>Join a game</h2>
          <p className={styles.cardSub}>Got a 5-letter room code or link from a friend?</p>
        </div>
      </div>
      <form className={styles.joinRow} onSubmit={submit}>
        <label htmlFor={id} className={styles.srOnly}>
          Room code
        </label>
        <TextInput
          id={id}
          className={styles.codeInput}
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 5))}
          placeholder="ABCDE"
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          inputMode="text"
          enterKeyHint="go"
        />
        <Button type="submit" variant="primary" disabled={!valid}>
          Join
        </Button>
      </form>
    </Card>
  );
}
