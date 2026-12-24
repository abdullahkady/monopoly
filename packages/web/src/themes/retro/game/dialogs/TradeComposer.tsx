import { useEffect } from 'react';
import {
  formatMoney,
  groupColor,
  groupKeyOf,
  isSideEmpty,
  ownableSpace,
  useGame,
  useTradeBuilder,
  type Player,
  type PlayerId,
  type TradeBuilder,
  type TradeOffer,
  type TradeOfferSide,
  type TradeSide,
} from '../../../../core';
import { Banknote, DENOMINATIONS } from '../../ui/Banknotes';
import { Button } from '../../ui/Button';
import { Stepper } from '../../ui/controls';
import { Sheet } from '../../ui/Sheet';
import { TokenAvatar } from '../../ui/TokenAvatar';
import styles from './trade.module.css';

export function PropertyChip({ index, selected, mortgaged, onClick }: { index: number; selected?: boolean; mortgaged?: boolean; onClick?(): void }) {
  const space = ownableSpace(index);
  if (!space) return null;
  const Tag = onClick ? 'button' : 'span';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      className={styles.chip}
      data-testid={`trade-chip-${index}`}
      data-selected={selected || undefined}
      data-mortgaged={mortgaged || undefined}
      aria-pressed={onClick ? !!selected : undefined}
      style={{ ['--g' as string]: groupColor(groupKeyOf(space)) }}
      onClick={onClick}
    >
      {space.name}
      {mortgaged && <span className={styles.mTag}>M</span>}
    </Tag>
  );
}

/** Read-only summary of one side of a trade. */
export function TradeSideSummary({ side, mortgagedOf }: { side: TradeOfferSide; mortgagedOf(i: number): boolean }) {
  if (isSideEmpty(side)) return <span className={styles.nothing}>Nothing</span>;
  return (
    <div className={styles.summarySide}>
      {side.cash > 0 && (
        <span className={styles.cashChip}>
          <Banknote note={DENOMINATIONS.find((d) => d <= side.cash) ?? 1} size="xs" />
          {formatMoney(side.cash)}
        </span>
      )}
      {side.jailCards > 0 && <span className={styles.cashChip}>🎟 {side.jailCards} jail card{side.jailCards > 1 ? 's' : ''}</span>}
      {side.properties.map((i) => (
        <PropertyChip key={i} index={i} mortgaged={mortgagedOf(i)} />
      ))}
    </div>
  );
}

function SideEditor({ b, side, owner, mortgagedOf }: { b: TradeBuilder; side: TradeSide; owner: Player; mortgagedOf(i: number): boolean }) {
  const draft = b.draft[side];
  const props = side === 'give' ? b.limits.giveProperties : b.limits.receiveProperties;
  const maxCash = side === 'give' ? b.limits.giveCash : b.limits.receiveCash;
  const maxCards = side === 'give' ? b.limits.giveJailCards : b.limits.receiveJailCards;
  return (
    <section className={styles.side} style={{ ['--c' as string]: owner.color }}>
      <header className={styles.sideHead}>
        <TokenAvatar token={owner.token} color={owner.color} size={26} />
        <span>
          {side === 'give' ? 'You give' : `${owner.name} gives`}
          <span className={styles.sideCash}>has {formatMoney(owner.cash)}</span>
        </span>
      </header>
      <div className={styles.chips}>
        {props.length === 0 && <span className={styles.nothing}>No tradeable properties</span>}
        {props.map((i) => (
          <PropertyChip key={i} index={i} selected={draft.properties.includes(i)} mortgaged={mortgagedOf(i)} onClick={() => b.toggleProperty(side, i)} />
        ))}
      </div>
      <div className={styles.fields}>
        <label className={styles.fieldRow}>
          <span>Cash</span>
          <Stepper label={`${side} cash`} value={draft.cash} onCommit={(v) => b.setCash(side, v)} min={0} max={maxCash} step={10} prefix="$" />
        </label>
        {maxCards > 0 && (
          <label className={styles.fieldRow}>
            <span>Jail cards</span>
            <Stepper label={`${side} jail cards`} value={draft.jailCards} onCommit={(v) => b.setJailCards(side, v)} min={0} max={maxCards} />
          </label>
        )}
      </div>
    </section>
  );
}

export function TradeComposer({
  code,
  open,
  onClose,
  partner,
  counter,
}: {
  code: string;
  open: boolean;
  onClose(): void;
  partner?: PlayerId;
  counter?: TradeOffer;
}) {
  const g = useGame(code);
  const b = useTradeBuilder(code, g.controlledSeat?.playerId ?? null);
  const { reset, counter: startCounter } = b;

  useEffect(() => {
    if (!open) return;
    if (counter) startCounter(counter);
    else reset(partner ?? null);
    // Only when the sheet opens or its target changes, not on every builder update.
  }, [open, partner, counter?.id]);

  const game = g.game;
  const mortgagedOf = (i: number) => !!game?.properties[i]?.mortgaged;
  const me = b.me;

  const submit = async () => {
    const res = await b.submit();
    if (res.ok) onClose();
  };

  let body = null;
  let footer = null;
  if (me && b.step === 'partner') {
    body = (
      <div className={styles.partners}>
        {b.partners.map((p) => (
          <button key={p.id} type="button" className={styles.partner} onClick={() => b.setPartner(p.id)}>
            <TokenAvatar token={p.token} color={p.color} size={36} />
            <span className={styles.partnerName}>{p.name}</span>
            <span className={styles.partnerCash}>{formatMoney(p.cash)}</span>
          </button>
        ))}
      </div>
    );
  } else if (me && b.partner && b.step === 'compose') {
    body = (
      <>
        <div className={styles.columns}>
          <SideEditor b={b} side="give" owner={me} mortgagedOf={mortgagedOf} />
          <SideEditor b={b} side="receive" owner={b.partner} mortgagedOf={mortgagedOf} />
        </div>
        <p className={styles.footnote}>Properties in a colour group with buildings can't be traded until the buildings are sold.</p>
      </>
    );
    footer = (
      <>
        {!counter && <Button onClick={() => b.goto('partner')}>Back</Button>}
        <Button variant="primary" disabled={!b.canSubmit} onClick={() => b.goto('review')}>
          Review
        </Button>
      </>
    );
  } else if (me && b.partner && b.step === 'review') {
    body = (
      <div className={styles.review}>
        <div className={styles.reviewSide}>
          <span className={styles.reviewLabel}>{me.name} gives</span>
          <TradeSideSummary side={b.draft.give} mortgagedOf={mortgagedOf} />
        </div>
        <div className={styles.swap} aria-hidden>
          ⇅
        </div>
        <div className={styles.reviewSide}>
          <span className={styles.reviewLabel}>{b.partner.name} gives</span>
          <TradeSideSummary side={b.draft.receive} mortgagedOf={mortgagedOf} />
        </div>
        {b.errors.length > 0 && <p className={styles.error}>{b.errors[0]}</p>}
      </div>
    );
    footer = (
      <>
        <Button onClick={() => b.goto('compose')}>Edit</Button>
        <Button variant="primary" icon="trade" disabled={!b.canSubmit} onClick={submit}>
          {counter ? 'Send counter-offer' : 'Send offer'}
        </Button>
      </>
    );
  }

  const title = counter ? 'Counter-offer' : b.partner && b.step !== 'partner' ? `Trade with ${b.partner.name}` : 'Trade with…';
  return (
    <Sheet open={open && !!me} onClose={onClose} title={title} subtitle={me && g.isHotSeat ? `As ${me.name}` : undefined} size="lg" footer={footer}>
      {body}
      {b.step === 'compose' && b.errors.length > 0 && !(b.errors.length === 1 && b.errors[0] === 'Add something to the trade.') && (
        <p className={styles.error}>{b.errors[0]}</p>
      )}
    </Sheet>
  );
}
