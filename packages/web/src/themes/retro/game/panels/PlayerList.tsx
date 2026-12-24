import { AnimatePresence, motion } from 'motion/react';
import { usePlayerCardModel, usePlayerListModel, type Player, type SeatBadge, type Seat } from '../../../../core';
import { AnimatedMoney } from '../../ui/AnimatedMoney';
import { Button } from '../../ui/Button';
import { Badge } from '../../ui/controls';
import { TokenAvatar } from '../../ui/TokenAvatar';
import { CashFan } from '../../ui/Banknotes';
import { HousePiece } from '../board/art';
import { TakeSeatButton } from '../actions/TakeSeatButton';
import styles from './PlayerList.module.css';

export function PlayerList({ code }: { code: string }) {
  const m = usePlayerListModel(code);
  if (!m.ready) return null;
  return (
    <ul className={styles.list}>
      {m.players.map(({ player, seat, expanded, toggle }) => (
        <PlayerCard key={player.id} code={code} player={player} seat={seat} expanded={expanded} onToggle={toggle} />
      ))}
    </ul>
  );
}

function SeatBadges({ badges }: { badges: SeatBadge[] }) {
  return (
    <span className={styles.badges}>
      {badges.map((b) => (
        <Badge key={b.id} tone={b.tone} title={b.title}>
          {b.label}
        </Badge>
      ))}
    </span>
  );
}

function PlayerCard({
  code,
  player,
  seat,
  expanded,
  onToggle,
}: {
  code: string;
  player: Player;
  seat: Seat | null;
  expanded: boolean;
  onToggle(): void;
}) {
  const m = usePlayerCardModel(code, player, seat);

  return (
    <li
      className={styles.card}
      data-testid={`player-card-${player.id}`}
      data-cash={player.cash}
      data-worth={m.worth}
      data-current={m.current || undefined}
      data-bankrupt={player.bankrupt || undefined}
      style={{ ['--c' as string]: player.color }}
    >
      <button type="button" className={styles.head} onClick={onToggle} aria-expanded={expanded}>
        <TokenAvatar token={player.token} color={player.color} size={38} ring={m.current && !player.bankrupt} dimmed={player.bankrupt} />
        <span className={styles.info}>
          <span className={styles.name}>{player.name}</span>
          <SeatBadges badges={m.badges} />
        </span>
        <span className={styles.money}>
          <CashFan cash={player.cash} />
          <span className={styles.moneyText}>
            <AnimatedMoney value={player.cash} className={styles.cash} />
            <span className={styles.worth}>Worth ${m.worth.toLocaleString('en-US')}</span>
          </span>
        </span>
      </button>

      <div className={styles.strip} aria-hidden>
        {m.strip.map((group) => (
          <span key={group.key} className={styles.group}>
            {group.pips.map((pip) => (
              <span
                key={pip.index}
                className={styles.pip}
                data-owned={pip.owned || undefined}
                data-mortgaged={pip.mortgaged || undefined}
                style={pip.owned ? { background: group.color } : undefined}
              />
            ))}
          </span>
        ))}
      </div>

      {m.reclaim && (
        <div className={styles.takeover}>
          <TakeSeatButton code={code} takeover={m.reclaim} size="sm" variant="primary" icon="play" block />
        </div>
      )}

      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            className={styles.details}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
          >
            <div className={styles.detailsInner}>
              {m.groups.length === 0 ? (
                <p className={styles.none}>No properties yet.</p>
              ) : (
                m.groups.map((gr) => (
                  <div key={gr.key} className={styles.detailGroup}>
                    {gr.spaces.map(({ index, space, state }) => (
                      <button
                        key={index}
                        type="button"
                        className={styles.prop}
                        data-mortgaged={state.mortgaged || undefined}
                        style={{ ['--g' as string]: gr.color }}
                        onClick={() => m.openSpace(index)}
                      >
                        {space.name}
                        {state.houses > 0 && (
                          <span className={styles.houses} aria-label={state.houses === 5 ? 'hotel' : `${state.houses} houses`}>
                            {state.houses === 5 ? (
                              <HousePiece hotel data-hotel />
                            ) : (
                              Array.from({ length: state.houses }, (_, i) => <HousePiece key={i} />)
                            )}
                          </span>
                        )}
                        {state.mortgaged && <span className={styles.mTag}>M</span>}
                      </button>
                    ))}
                  </div>
                ))
              )}
              {m.canTrade && (
                <Button size="sm" variant="soft" icon="trade" onClick={m.proposeTrade}>
                  Propose a trade to {player.name}
                </Button>
              )}
              {m.takeover && !m.reclaim && <TakeSeatButton code={code} takeover={m.takeover} size="sm" variant="soft" icon="play" />}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </li>
  );
}
