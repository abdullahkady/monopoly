import {
  formatMoney,
  GROUP_COLORS,
  useManageTradeModel,
  useTurnActionsModel,
  type LegalActions,
  type Player,
} from '../../../../core';
import { Button } from '../../ui/Button';
import { useAskConfirm } from '../../ui/Confirm';
import styles from './ActionBar.module.css';

/** The decision buttons for the seat the game is waiting on. */
export function TurnActions({ code, legal, player }: { code: string; legal: LegalActions; player: Player }) {
  const [confirmDialog, ask] = useAskConfirm();
  const m = useTurnActionsModel(code, legal, player, ask);
  const d = m.decision;

  switch (d.kind) {
    case 'debt':
      return (
        <div className={styles.stack}>
          <div className={styles.notice} data-tone="danger">
            <strong>
              You owe {formatMoney(d.amount)} to {d.to}
            </strong>
            <span>{d.advice}</span>
          </div>
          <div className={styles.row}>
            <Button variant="primary" size="lg" disabled={!d.canPay} onClick={m.payDebt}>
              Pay {formatMoney(d.amount)}
            </Button>
            {d.canRaiseCash && (
              <Button size="lg" icon="bank" onClick={m.raiseCash}>
                Raise cash
              </Button>
            )}
          </div>
          {d.canDeclareBankruptcy && (
            <Button variant="ghost" size="sm" onClick={m.declareBankruptcy}>
              Declare bankruptcy
            </Button>
          )}
          {confirmDialog}
        </div>
      );

    case 'auction':
      return null;

    case 'mortgage-decisions':
      return <p className={styles.hint}>Decide what to do with the mortgaged property you received.</p>;

    case 'income-tax':
      return (
        <div className={styles.stack}>
          <p className={styles.hint}>Income Tax: pay a flat amount or a percentage of your net worth.</p>
          <div className={styles.row}>
            <Button variant={d.cheaper === 'flat' ? 'primary' : 'secondary'} size="lg" onClick={() => m.payIncomeTax('flat')}>
              Pay {formatMoney(d.flat)}
            </Button>
            <Button
              variant={d.cheaper === 'percent' ? 'primary' : 'secondary'}
              size="lg"
              onClick={() => m.payIncomeTax('percent')}
              hint={d.percentHint}
            >
              Pay {formatMoney(d.percent)}
            </Button>
          </div>
        </div>
      );

    case 'buy':
      return (
        <div className={styles.stack}>
          <button type="button" className={styles.offer} onClick={m.openOffer}>
            <span className={styles.offerDeed}>
              <span
                className={styles.offerSwatch}
                style={{ ['--g' as string]: d.offer?.space.kind === 'street' ? GROUP_COLORS[d.offer.space.group] : '#fffefa' }}
                aria-hidden
              />
              <span>{d.offer ? d.offer.space.name : 'This property'} is for sale</span>
            </span>
            <span className={styles.offerLink}>Title deed ›</span>
          </button>
          <div className={styles.row}>
            <Button variant="primary" size="lg" disabled={!d.canBuy} onClick={m.buy} hint={d.buyHint}>
              Buy {formatMoney(d.price)}
            </Button>
            {d.canDecline && (
              <Button size="lg" onClick={m.decline} hint={d.declineHint}>
                {d.declineLabel}
              </Button>
            )}
          </div>
        </div>
      );

    case 'turn':
      return (
        <div className={styles.stack}>
          {d.jailNote && <p className={styles.hint}>{d.jailNote}</p>}
          <div className={styles.row}>
            {d.canRoll && (
              <Button variant="primary" size="lg" icon="dice" onClick={m.roll}>
                {d.rollLabel}
              </Button>
            )}
            {d.canPayJailFine && (
              <Button size="lg" onClick={m.payJailFine}>
                Pay {formatMoney(d.jailFine)}
              </Button>
            )}
            {d.canUseJailCard && (
              <Button size="lg" onClick={m.playJailCard}>
                Use card
              </Button>
            )}
            {d.canEndTurn && (
              <Button variant={d.canRoll ? 'secondary' : 'primary'} size="lg" iconRight="arrowRight" onClick={m.endTurn}>
                End turn
              </Button>
            )}
          </div>
        </div>
      );
  }
}

/** Always-available management buttons for the controlled seat. */
export function ManageTradeRow({ code, legal }: { code: string; legal: LegalActions }) {
  const m = useManageTradeModel(code, legal);
  if (m.hidden) return null;
  return (
    <div className={styles.secondary}>
      {m.showManage && (
        <Button size="sm" variant="soft" icon="house" onClick={m.openManage}>
          Manage
          {m.canBuild && <span className={styles.dot} aria-label="can build" />}
        </Button>
      )}
      {m.showTrade && (
        <Button size="sm" variant="soft" icon="trade" onClick={m.openTrade}>
          Trade
        </Button>
      )}
    </div>
  );
}
