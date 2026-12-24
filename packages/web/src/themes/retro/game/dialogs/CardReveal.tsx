import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { useCardReveal, useReducedMotion, type CardView } from '../../../../core';
import { CardBack, CardFront, DECK_NAMES } from '../cards/Cards';
import styles from './overlays.module.css';

const SHOW_MS = 5600;

/** Modal playing card that flips from its back to its face (a plain fade with reduced motion). */
export function CardModal({ card, onClose, hint = 'Tap to close' }: { card: CardView | null; onClose(): void; hint?: string }) {
  const reduced = useReducedMotion();

  useEffect(() => {
    if (!card) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [card, onClose]);

  return createPortal(
    <AnimatePresence>
      {card && (
        <motion.div
          key={card.id}
          className={styles.cardLayer}
          data-retro-root
          onClick={onClose}
          role="presentation"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <motion.div
            className={styles.cardStage}
            role="alertdialog"
            aria-label={`${DECK_NAMES[card.deck]} card`}
            aria-describedby={`retro-card-${card.id}`}
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: 120, scale: 0.55, rotate: -8 }}
            animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1, rotate: 0 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: -40, scale: 0.9 }}
            transition={{ type: 'spring', stiffness: 240, damping: 24 }}
          >
            <motion.div
              className={styles.flipper}
              initial={reduced ? false : { rotateY: 180 }}
              animate={{ rotateY: 0 }}
              transition={{ delay: 0.25, duration: 0.75, ease: [0.3, 0.9, 0.3, 1] }}
            >
              <div className={styles.cardFace}>
                <CardFront deck={card.deck} text={card.text} player={card.player} className={styles.bigCard} />
                <span id={`retro-card-${card.id}`} className={styles.srOnly}>
                  {card.text}
                </span>
              </div>
              <div className={`${styles.cardFace} ${styles.cardBackFace}`} aria-hidden>
                <CardBack deck={card.deck} className={styles.bigCard} />
              </div>
            </motion.div>
            <span className={styles.cardHint}>{hint}</span>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

/** Flips a freshly drawn Chance / Community Chest card onto the screen; tap or wait to dismiss. */
export function CardReveal({ code, suppressed }: { code: string; suppressed?: boolean }) {
  const { reveal, dismiss } = useCardReveal(code);

  useEffect(() => {
    if (!reveal) return;
    const t = setTimeout(dismiss, SHOW_MS);
    return () => clearTimeout(t);
    // `dismiss` is recreated every render; the timer belongs to the card.
  }, [reveal?.id]);

  return <CardModal card={!suppressed ? reveal : null} onClose={dismiss} />;
}
