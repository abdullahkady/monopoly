import type { ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useConnection } from '../../../core';
import { Icon } from './Icon';
import { Toasts } from './Toasts';
import '../styles/global.css';
import styles from './Shell.module.css';

/** Root of every modern screen: activates the theme tokens, toasts and the connection banner. */
export function Shell({ children, className, connection = true }: { children: ReactNode; className?: string; connection?: boolean }) {
  return (
    <div data-modern-root className={[styles.shell, className].filter(Boolean).join(' ')}>
      {connection && <ConnectionBanner />}
      <Toasts />
      {children}
    </div>
  );
}

export function ConnectionBanner() {
  const { status } = useConnection();
  const show = status === 'reconnecting' || status === 'offline';
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          className={styles.banner}
          role="status"
          initial={{ y: -40, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -40, opacity: 0 }}
        >
          <Icon name="wifiOff" size={16} />
          {status === 'offline' ? "Can't reach the server — retrying…" : 'Connection lost — reconnecting…'}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
