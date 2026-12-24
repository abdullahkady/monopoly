import { AnimatePresence, motion } from 'motion/react';
import { useNotices } from '../../../core';
import { Icon, type IconName } from './Icon';
import styles from './Toasts.module.css';

const ICONS: Record<string, IconName> = { info: 'info', warn: 'alert', error: 'alert', success: 'check' };

export function Toasts() {
  const { notices, dismiss } = useNotices();
  return (
    <div className={styles.stack} aria-live="polite" aria-relevant="additions">
      <AnimatePresence initial={false}>
        {notices.map((n) => (
          <motion.div
            key={n.id}
            layout
            className={styles.toast}
            data-level={n.level}
            initial={{ opacity: 0, y: -16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.15 } }}
            transition={{ type: 'spring', stiffness: 500, damping: 34 }}
            role={n.level === 'error' || n.level === 'warn' ? 'alert' : 'status'}
          >
            <Icon name={ICONS[n.level] ?? 'info'} size={18} />
            <span className={styles.message}>{n.message}</span>
            <button type="button" className={styles.close} onClick={() => dismiss(n.id)} aria-label="Dismiss">
              <Icon name="close" size={16} />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
