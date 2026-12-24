import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  netWorth,
  PROPERTY_GROUP_ORDER,
  groupColor,
  groupSpaces,
  propertiesByGroup,
  useGame,
  useLegal,
  useSeatTakeovers,
  type Player,
  type Seat,
} from '../../../../core';
import { AnimatedMoney } from '../../ui/AnimatedMoney';
import { CashFan } from '../../ui/Banknotes';
import { HousePiece } from '../board/art';
import { Button } from '../../ui/Button';
import { Badge } from '../../ui/controls';
import { TokenAvatar } from '../../ui/TokenAvatar';
import { TakeSeatButton } from '../actions/TakeSeatButton';
import { useGameUi } from '../GameUi';
import styles from './PlayerList.module.css';

export function PlayerList({ code }: { code: string }) {
  const g = useGame(code);
  const [expanded, setExpanded] = useState<string | null>(null);
  if (!g.game) return null;
  const ordered = [...g.players.filter((p) => !p.bankrupt), ...g.players.filter((p) => p.bankrupt)];
  return (
    <ul className={styles.list}>
      {ordered.map((p) => (
        <PlayerCard
          key={p.id}
          code={code}
          player={p}
          seat={g.seat(p.id)}
          expanded={expanded === p.id}
          onToggle={() => setExpanded((e) => (e === p.id ? null : p.id))}
        />
      ))}
    </ul>
  );
}

function SeatBadges({ player, seat, mine, current }: { player: Player; seat: Seat | null; mine: boolean; current: boolean }) {
  return (
    <span className={styles.badges}>
      {current && !player.bankrupt && <Badge tone="accent">Turn</Badge>}
      {mine && <Badge>You</Badge>}
      {seat?.controller.kind === 'bot' && <Badge tone="info">Bot</Badge>}
      {seat?.controller.kind === 'vacant' && <Badge tone="warn">Open seat</Badge>}
      {seat?.controller.kind === 'human' && !seat.connected && <Badge tone="danger">Offline</Badge>}
      {player.inJail && <Badge tone="warn">In jail</Badge>}
      {player.bankrupt && <Badge tone="danger">Bankrupt</Badge>}
      {player.jailCards.length > 0 && (
        <Badge title="Get Out of Jail Free cards">🎟 {player.jailCards.length}</Badge>
      )}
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
  const g = useGame(code);
  const ui = useGameUi();
  const legal = useLegal(code, g.controlledSeat?.playerId);
  const game = g.game!;
  const current = !g.finished && g.currentPlayer?.id === player.id;
  const mine = g.myPlayerIds.includes(player.id);
  const worth = netWorth(game, player.id);
  const groups = propertiesByGroup(game, player.id);
  const canTrade = !!legal?.canProposeTrade && !mine && !player.bankrupt && g.controlledSeat?.playerId !== player.id;
  const takeover = useSeatTakeovers(code).forSeat(player.id);
  const reclaim = takeover?.reason === 'reclaim' ? takeover : null;

  return (
    <li
      className={styles.card}
      data-testid={`player-card-${player.id}`}
      data-cash={player.cash}
      data-worth={worth}
      data-current={current || undefined}
      data-bankrupt={player.bankrupt || undefined}
      style={{ ['--c' as string]: player.color }}
    >
      <button type="button" className={styles.head} onClick={onToggle} aria-expanded={expanded}>
        <TokenAvatar token={player.token} color={player.color} size={38} ring={current && !player.bankrupt} dimmed={player.bankrupt} />
        <span className={styles.info}>
          <span className={styles.name}>{player.name}</span>
          <SeatBadges player={player} seat={seat} mine={mine} current={current} />
        </span>
        <span className={styles.money}>
          <CashFan cash={player.cash} />
          <span className={styles.moneyText}>
            <AnimatedMoney value={player.cash} className={styles.cash} />
            <span className={styles.worth}>Worth ${worth.toLocaleString('en-US')}</span>
          </span>
        </span>
      </button>

      <div className={styles.strip} aria-hidden>
        {PROPERTY_GROUP_ORDER.map((key) => {
          const owned = groups.find((gr) => gr.key === key);
          return (
            <span key={key} className={styles.group}>
              {groupSpaces(key).map((i) => {
                const s = owned?.spaces.find((x) => x.index === i);
                return (
                  <span
                    key={i}
                    className={styles.pip}
                    data-owned={!!s || undefined}
                    data-mortgaged={s?.state.mortgaged || undefined}
                    style={s ? { background: groupColor(key) } : undefined}
                  />
                );
              })}
            </span>
          );
        })}
      </div>

      {reclaim && (
        <div className={styles.takeover}>
          <TakeSeatButton code={code} takeover={reclaim} size="sm" variant="primary" icon="play" block />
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
              {groups.length === 0 ? (
                <p className={styles.none}>No properties yet.</p>
              ) : (
                groups.map((gr) => (
                  <div key={gr.key} className={styles.detailGroup}>
                    {gr.spaces.map(({ index, space, state }) => (
                      <button
                        key={index}
                        type="button"
                        className={styles.prop}
                        data-mortgaged={state.mortgaged || undefined}
                        style={{ ['--g' as string]: gr.color }}
                        onClick={() => ui.open({ kind: 'space', index })}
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
              {canTrade && (
                <Button size="sm" variant="soft" icon="trade" onClick={() => ui.open({ kind: 'trade', partner: player.id })}>
                  Propose a trade to {player.name}
                </Button>
              )}
              {takeover && !reclaim && <TakeSeatButton code={code} takeover={takeover} size="sm" variant="soft" icon="play" />}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </li>
  );
}
