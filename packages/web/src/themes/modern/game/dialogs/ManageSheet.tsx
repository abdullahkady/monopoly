import { formatMoney, useManageSheetModel } from '../../../../core';
import { AnimatedMoney } from '../../ui/AnimatedMoney';
import { Sheet } from '../../ui/Sheet';
import { PropertyActions } from './PropertyActions';
import styles from './dialogs.module.css';

export function ManageSheet({ code, open, onClose }: { code: string; open: boolean; onClose(): void }) {
  const m = useManageSheetModel(code);
  const { me, game, legal } = m;

  return (
    <Sheet open={open && !!me} onClose={onClose} title={me ? `${me.name}'s properties` : 'Properties'} subtitle={m.subtitle} size="md">
      {me && game && (
        <>
          <div className={styles.manageHead}>
            <div>
              <span className={styles.kicker}>Cash</span>
              <AnimatedMoney value={me.cash} className={styles.bigMoney} />
            </div>
            <div className={styles.bankStock}>
              <span>Bank</span>
              <strong>
                🏠 {game.bank.houses} · 🏨 {game.bank.hotels}
              </strong>
            </div>
          </div>
          {m.debt && (
            <div className={styles.debtNote}>
              Raise <strong>{formatMoney(m.debt.shortfall)}</strong> to pay {m.debt.to}.
            </div>
          )}
          {m.groups.length === 0 && <p className={styles.muted}>You don't own any property yet.</p>}
          <div className={styles.groups}>
            {m.groups.map((gr) => (
              <section key={gr.key} className={styles.group} style={{ ['--g' as string]: gr.color }}>
                <header className={styles.groupHead}>
                  <span className={styles.groupSwatch} />
                  {gr.label}
                  <span className={styles.groupCount}>
                    {gr.spaces.length}/{gr.total}
                  </span>
                </header>
                {gr.spaces.map(({ index, space, state }) => (
                  <div key={index} className={styles.propRow} data-mortgaged={state.mortgaged || undefined}>
                    <button type="button" className={styles.propName} onClick={() => m.openSpace(index)}>
                      {space.name}
                      <span className={styles.propMeta}>
                        {state.mortgaged
                          ? 'Mortgaged'
                          : state.houses === 5
                            ? '🏨 Hotel'
                            : state.houses > 0
                              ? '🏠'.repeat(state.houses)
                              : space.kind === 'street'
                                ? 'No buildings'
                                : ''}
                      </span>
                    </button>
                    {legal && <PropertyActions code={code} game={game} legal={legal} index={index} compact />}
                  </div>
                ))}
              </section>
            ))}
          </div>
        </>
      )}
    </Sheet>
  );
}
