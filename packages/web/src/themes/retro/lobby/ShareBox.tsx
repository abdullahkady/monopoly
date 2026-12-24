import { useState } from 'react';
import { roomUrl, useNotices } from '../../../core';
import { Button } from '../ui/Button';
import styles from './ShareBox.module.css';

export function ShareBox({ code }: { code: string }) {
  const { push } = useNotices();
  const [copied, setCopied] = useState(false);
  const url = roomUrl(code);
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      push({ level: 'warn', message: `Copy failed — the link is ${url}` });
    }
  };

  const share = async () => {
    try {
      await navigator.share({ title: 'Join my Monopoly game', text: `Room code ${code}`, url });
    } catch {
      // User cancelled the share sheet.
    }
  };

  return (
    <div className={styles.box}>
      <div className={styles.codeWrap}>
        <span className={styles.label}>Room code</span>
        <span className={styles.code} aria-label={code.split('').join(' ')}>
          {code}
        </span>
      </div>
      <div className={styles.actions}>
        <Button icon={copied ? 'check' : 'copy'} onClick={copy} size="sm" variant={copied ? 'soft' : 'secondary'}>
          {copied ? 'Copied' : 'Copy link'}
        </Button>
        {canShare && (
          <Button icon="share" onClick={share} size="sm" variant="primary">
            Share
          </Button>
        )}
      </div>
    </div>
  );
}
