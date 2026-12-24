import { usePropertyActions, type GameStateView, type LegalActions, type PropertyActionKind } from '../../../../core';
import { Button, type ButtonProps } from '../../ui/Button';
import styles from './dialogs.module.css';

const LOOK: Record<PropertyActionKind, Pick<ButtonProps, 'variant' | 'icon'>> = {
  build: { variant: 'primary', icon: 'plus' },
  sell: { icon: 'minus' },
  mortgage: {},
  unmortgage: { variant: 'soft' },
};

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
  const options = usePropertyActions(code, game, legal, index);
  if (!options.length) return null;
  return (
    <div className={compact ? styles.actionsCompact : styles.actions}>
      {options.map((o) => (
        <Button key={o.kind} size={compact ? 'sm' : 'md'} {...LOOK[o.kind]} onClick={o.run}>
          {o.label}
        </Button>
      ))}
    </div>
  );
}
