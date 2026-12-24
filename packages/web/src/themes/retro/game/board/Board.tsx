import { useMemo } from 'react';
import { BOARD, boardGridTemplate, propertyOnOffer, useGame } from '../../../../core';
import { BoardCenter } from './BoardCenter';
import { BoardSpace, type SpaceVisual } from './BoardSpace';
import { TokenLayer } from './TokenLayer';
import styles from './Board.module.css';

export function Board({ code, onSelectSpace }: { code: string; onSelectSpace(index: number): void }) {
  const g = useGame(code);
  const game = g.game;

  const visuals = useMemo<SpaceVisual[]>(() => {
    if (!game) return [];
    const offer = propertyOnOffer(game)?.index ?? game.auction?.space ?? null;
    return BOARD.map((space) => {
      const property = game.properties[space.index] ?? null;
      const owner = property?.owner ? game.players.find((p) => p.id === property.owner) : undefined;
      return {
        space,
        property,
        ownerColor: owner?.color ?? null,
        ownerName: owner?.name ?? null,
        highlight: offer === space.index,
        pot: space.kind === 'freeParking' && game.rules.freeParking === 'pot' ? game.freeParkingPot : null,
        incomeTax: game.rules.incomeTaxAmount,
        luxuryTax: game.rules.luxuryTaxAmount,
        goSalary: game.rules.goSalary,
      };
    });
  }, [game]);

  const template = boardGridTemplate();
  return (
    <div className={styles.frame}>
      <div className={styles.grid} style={{ gridTemplateColumns: template, gridTemplateRows: template }}>
        {visuals.map((v) => (
          <BoardSpace key={v.space.index} v={v} onSelect={onSelectSpace} />
        ))}
        <BoardCenter code={code} />
      </div>
      <TokenLayer code={code} />
    </div>
  );
}
