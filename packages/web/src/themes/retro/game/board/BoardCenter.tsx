import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { formatMoney, useDice, useEventFeed, useGame, type CardView, type DeckId } from '../../../../core';
import { Logo } from '../../ui/Logo';
import { TokenAvatar } from '../../ui/TokenAvatar';
import { CardBack, DECK_NAMES } from '../cards/Cards';
import { CardModal } from '../dialogs/CardReveal';
import { HousePiece } from './art';
import { Dice } from './Dice';
import styles from './BoardCenter.module.css';

/** Board centre as printed: the diagonal title banner between the two card decks; dice and a turn slip on top. */
export function BoardCenter({ code }: { code: string }) {
  const g = useGame(code);
  const dice = useDice(code);
  const [latest] = useEventFeed(code, { limit: 1, hide: ['TURN_STARTED'] });
  const [replay, setReplay] = useState<CardView | null>(null);
  const game = g.game;

  const lastByDeck = useMemo(() => {
    const out: Partial<Record<DeckId, CardView>> = {};
    if (!game) return out;
    for (let i = game.log.length - 1; i >= 0 && !(out.chance && out.communityChest); i--) {
      const e = game.log[i]!;
      if (e.type === 'CARD_DRAWN' && !out[e.deck]) {
        out[e.deck] = { id: e.id, deck: e.deck, text: e.text, player: game.players.find((p) => p.id === e.player) ?? null };
      }
    }
    return out;
  }, [game]);

  if (!game) return null;
  const current = g.finished ? g.winner : g.currentPlayer;
  const pot = game.rules.freeParking === 'pot' ? game.freeParkingPot : null;

  const deck = (id: DeckId) => {
    const last = lastByDeck[id];
    return (
      <button
        type="button"
        className={styles.deckSpot}
        data-deck={id}
        disabled={!last}
        onClick={() => last && setReplay(last)}
        aria-label={last ? `${DECK_NAMES[id]}: show the last card drawn` : `${DECK_NAMES[id]} deck`}
        title={last ? `Last ${DECK_NAMES[id]} card: ${last.text}` : DECK_NAMES[id]}
      >
        <span className={styles.deckStack}>
          <CardBack deck={id} className={styles.deckCard} />
        </span>
      </button>
    );
  };

  return (
    <div className={styles.center}>
      {deck('communityChest')}
      {deck('chance')}

      <div className={styles.logo}>
        <Logo fluid />
      </div>

      <div className={styles.slip} aria-live="polite">
        {current && (
          <span className={styles.turn}>
            <TokenAvatar token={current.token} color={current.color} size={18} />
            <span className={styles.turnText}>
              <strong>{current.name}</strong>
              <span>{g.finished ? 'wins!' : g.paused ? 'paused' : 'to play'}</span>
            </span>
          </span>
        )}
        <AnimatePresence mode="wait" initial={false}>
          {latest && (
            <motion.span
              key={latest.id}
              className={styles.latest}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2 }}
            >
              {latest.text}
            </motion.span>
          )}
        </AnimatePresence>
      </div>

      <div className={styles.diceZone}>
        <Dice dice={dice.dice} rolling={dice.rolling} rollId={dice.rollId} isDouble={dice.isDouble} />
        <span className={styles.bank} title="Houses and hotels left in the bank">
          <HousePiece className={styles.bankHouse} />
          {game.bank.houses}
          <HousePiece hotel className={styles.bankHotel} />
          {game.bank.hotels}
          {pot !== null && <span className={styles.pot}>· Pot {formatMoney(pot)}</span>}
        </span>
      </div>

      <CardModal card={replay} onClose={() => setReplay(null)} hint="Last card drawn · tap to close" />
    </div>
  );
}
