import {
  buildingSellValue,
  formatMoney,
  ownableSpace,
  unmortgageCost,
  useActions,
  type GameStateView,
  type LegalActions,
} from '../../../../core';
import { Button } from '../../ui/Button';
import styles from './dialogs.module.css';

/** Build / sell / mortgage / unmortgage buttons for one property, shown only when legal. */
export function PropertyActions({
  code,
  game,
  legal,
  index,
  compact,
}: {
  code: string;
  game: GameStateView;
  legal: LegalActions;
  index: number;
  compact?: boolean;
}) {
  const actions = useActions(code);
  const space = ownableSpace(index);
  if (!space) return null;
  const me = legal.player;
  const size = compact ? 'sm' : 'md';
  const houses = game.properties[index]?.houses ?? 0;
  const items = [
    legal.buildable.includes(index) && (
      <Button key="b" size={size} variant="primary" icon="plus" onClick={() => actions.build(me, index)}>
        {houses === 4 ? 'Hotel' : 'House'} {space.kind === 'street' && formatMoney(space.houseCost)}
      </Button>
    ),
    legal.sellable.includes(index) && (
      <Button key="s" size={size} icon="minus" onClick={() => actions.sell(me, index)}>
        Sell +{formatMoney(buildingSellValue(game, index))}
      </Button>
    ),
    legal.mortgageable.includes(index) && (
      <Button key="m" size={size} onClick={() => actions.mortgage(me, index)}>
        Mortgage +{formatMoney(space.mortgage)}
      </Button>
    ),
    legal.unmortgageable.includes(index) && (
      <Button key="u" size={size} variant="soft" onClick={() => actions.unmortgage(me, index)}>
        Unmortgage −{formatMoney(unmortgageCost(game, index))}
      </Button>
    ),
  ].filter(Boolean);
  if (!items.length) return null;
  return <div className={compact ? styles.actionsCompact : styles.actions}>{items}</div>;
}
