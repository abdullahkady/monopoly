import { useShareLink } from '../../../core';
import { Button } from '../ui/Button';
import styles from './ShareBox.module.css';

export function ShareBox({ code }: { code: string }) {
  const m = useShareLink(code);

  return (
    <div className={styles.box}>
      <div className={styles.codeWrap}>
        <span className={styles.label}>Room code</span>
        <span className={styles.code} aria-label={code.split('').join(' ')}>
          {code}
        </span>
      </div>
      <div className={styles.actions}>
        <Button icon={m.copied ? 'check' : 'copy'} onClick={m.copy} size="sm" variant={m.copied ? 'soft' : 'secondary'}>
          {m.copied ? 'Copied' : 'Copy link'}
        </Button>
        {m.canShare && (
          <Button icon="share" onClick={m.share} size="sm" variant="primary">
            Share
          </Button>
        )}
      </div>
    </div>
  );
}
