import {
  formatMoney,
  groupColor,
  groupKeyOf,
  isSideEmpty,
  ownableSpace,
  useTradeComposerModel,
  type PlayerId,
  type TradeOffer,
  type TradeOfferSide,
  type TradeSideEditor,
} from '../../../../core';
import { Button } from '../../ui/Button';
import { Stepper } from '../../ui/controls';
import { Sheet } from '../../ui/Sheet';
import { TokenAvatar } from '../../ui/TokenAvatar';
import { Banknote, DENOMINATIONS } from '../../ui/Banknotes';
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

function SideEditor({ e, mortgagedOf }: { e: TradeSideEditor; mortgagedOf(i: number): boolean }) {
  const { owner, side } = e;
  return (
    <section className={styles.side} style={{ ['--c' as string]: owner.color }}>
      <header className={styles.sideHead}>
        <TokenAvatar token={owner.token} color={owner.color} size={26} />
        <span>
          {e.heading}
          <span className={styles.sideCash}>has {formatMoney(owner.cash)}</span>
        </span>
      </header>
      <div className={styles.chips}>
        {e.properties.length === 0 && <span className={styles.nothing}>No tradeable properties</span>}
        {e.properties.map((i) => (
          <PropertyChip key={i} index={i} selected={e.selected(i)} mortgaged={mortgagedOf(i)} onClick={() => e.toggle(i)} />
        ))}
      </div>
      <div className={styles.fields}>
        <label className={styles.fieldRow}>
          <span>Cash</span>
          <Stepper label={`${side} cash`} value={e.cash} onCommit={e.setCash} min={0} max={e.maxCash} step={10} prefix="$" />
        </label>
        {e.maxJailCards > 0 && (
          <label className={styles.fieldRow}>
            <span>Jail cards</span>
            <Stepper label={`${side} jail cards`} value={e.jailCards} onCommit={e.setJailCards} min={0} max={e.maxJailCards} />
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
  const m = useTradeComposerModel(code, { open, onClose, partner, counter });
  const { b, mortgagedOf } = m;
  const me = b.me;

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
  } else if (m.sides) {
    body = (
      <>
        <div className={styles.columns}>
          <SideEditor e={m.sides[0]} mortgagedOf={mortgagedOf} />
          <SideEditor e={m.sides[1]} mortgagedOf={mortgagedOf} />
        </div>
        <p className={styles.footnote}>Properties in a colour group with buildings can't be traded until the buildings are sold.</p>
      </>
    );
    footer = (
      <>
        {!m.isCounter && <Button onClick={() => b.goto('partner')}>Back</Button>}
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
        <Button variant="primary" icon="trade" disabled={!b.canSubmit} onClick={m.submit}>
          {m.isCounter ? 'Send counter-offer' : 'Send offer'}
        </Button>
      </>
    );
  }

  return (
    <Sheet open={m.open} onClose={onClose} title={m.title} subtitle={m.subtitle} size="lg" footer={footer}>
      {body}
      {m.composeError && <p className={styles.error}>{m.composeError}</p>}
    </Sheet>
  );
}
