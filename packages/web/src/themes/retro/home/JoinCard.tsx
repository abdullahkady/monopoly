import { useId } from 'react';
import { useJoinCodeModel } from '../../../core';
import { Button } from '../ui/Button';
import { Card, TextInput } from '../ui/controls';
import { Icon } from '../ui/Icon';
import styles from './HomeCards.module.css';

export function JoinCard() {
  const m = useJoinCodeModel();
  const id = useId();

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
      <form className={styles.joinRow} onSubmit={m.submit}>
        <label htmlFor={id} className={styles.srOnly}>
          Room code
        </label>
        <TextInput
          id={id}
          className={styles.codeInput}
          value={m.code}
          onChange={(e) => m.setCode(e.target.value)}
          placeholder="ABCDE"
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          inputMode="text"
          enterKeyHint="go"
        />
        <Button type="submit" variant="primary" disabled={!m.valid}>
          Join
        </Button>
      </form>
    </Card>
  );
}
