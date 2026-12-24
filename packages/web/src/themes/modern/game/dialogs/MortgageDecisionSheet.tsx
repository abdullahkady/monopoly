import { formatMoney, useMortgageDecisionModel } from '../../../../core';
import { Button } from '../../ui/Button';
import { Sheet } from '../../ui/Sheet';
import { TitleDeed } from './TitleDeed';
import styles from './dialogs.module.css';

/** A seat of mine received a mortgaged property and must decide: lift the mortgage now or keep it. */
export function MortgageDecisionSheet({ code }: { code: string }) {
  const m = useMortgageDecisionModel(code);
  return (
    <Sheet open={m.open} title="Mortgaged property" size="sm" dismissible={false}>
      {m.open && m.space && (
        <>
          <p className={styles.lead}>
            {m.lead} <strong>{m.space.name}</strong>, which is mortgaged.
          </p>
          <TitleDeed space={m.space} property={m.property} doubleRent={m.doubleRent} />
          <div className={styles.choice}>
            <Button variant="primary" size="lg" disabled={!m.canUnmortgage} onClick={m.unmortgage} hint={m.unmortgageHint}>
              Unmortgage now · {formatMoney(m.cost)}
            </Button>
            <Button size="lg" onClick={m.keep} hint={m.keepHint}>
              Keep mortgaged{m.fee ? ` · ${formatMoney(m.fee)}` : ''}
            </Button>
          </div>
        </>
      )}
    </Sheet>
  );
}
