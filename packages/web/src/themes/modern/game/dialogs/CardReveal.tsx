import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { useCardReveal, useReducedMotion } from '../../../../core';
import { TokenAvatar } from '../../ui/TokenAvatar';
import styles from './overlays.module.css';

const SHOW_MS = 5200;

/** Flips a freshly drawn Chance / Community Chest card onto the screen; tap or wait to dismiss. */
export function CardReveal({ code, suppressed }: { code: string; suppressed?: boolean }) {
  const { reveal, dismiss } = useCardReveal(code);
  const reduced = useReducedMotion();

  useEffect(() => {
    if (!reveal) return;
    const t = setTimeout(dismiss, SHOW_MS);
    return () => clearTimeout(t);
    // `dismiss` is recreated every render; the timer belongs to the card.
  }, [reveal?.id]);

  const card = !suppressed ? reveal : null;
  return createPortal(
    <AnimatePresence>
      {card && (
        <div className={styles.cardLayer} data-modern-root onClick={dismiss} role="presentation">
          <motion.div
            key={card.id}
            className={styles.card}
            data-deck={card.deck}
            role="alertdialog"
            aria-label={card.deck === 'chance' ? 'Chance card' : 'Community Chest card'}
            initial={reduced ? { opacity: 0 } : { opacity: 0, rotateY: 90, scale: 0.7, y: 40 }}
            animate={reduced ? { opacity: 1 } : { opacity: 1, rotateY: 0, scale: 1, y: 0 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.85, y: -30 }}
            transition={{ type: 'spring', stiffness: 260, damping: 24 }}
          >
            <span className={styles.cardDeck}>{card.deck === 'chance' ? 'Chance' : 'Community Chest'}</span>
            <span className={styles.cardGlyph} aria-hidden>
              {card.deck === 'chance' ? '?' : '🪙'}
            </span>
            <p className={styles.cardText}>{card.text}</p>
            {card.player && (
              <span className={styles.cardPlayer}>
                <TokenAvatar token={card.player.token} color={card.player.color} size={22} />
                {card.player.name}
              </span>
            )}
            <span className={styles.cardHint}>Tap to close</span>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
