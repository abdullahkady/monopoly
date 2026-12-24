import { useMenuModel } from '../../../../core';
import { AppearanceSheet } from '../../ui/AppearanceMenu';
import { Button } from '../../ui/Button';
import { useConfirm } from '../../ui/Confirm';
import { Sheet } from '../../ui/Sheet';
import { RuleEditor, RulesSummary } from '../../rules/RuleEditor';
import styles from './dialogs.module.css';

export function MenuSheet({ code, open, onClose }: { code: string; open: boolean; onClose(): void }) {
  const [confirmDialog, confirm] = useConfirm();
  const m = useMenuModel(code, onClose, ({ message, ...request }) => confirm({ ...request, body: message }));
  const { rules } = m;

  return (
    <>
      <Sheet open={open} onClose={onClose} title={m.roomName ?? 'Menu'} subtitle={`Room ${code}`} size="md">
        <div className={styles.menu}>
          {rules && (
            <section className={styles.menuSection}>
              <h3 className={styles.menuTitle}>House rules</h3>
              {m.editingRules && !rules.readOnly ? <RuleEditor editor={rules} /> : <RulesSummary editor={rules} />}
              {!rules.readOnly && (
                <Button size="sm" variant="ghost" onClick={m.toggleEditRules}>
                  {m.editingRules ? 'Done editing' : 'Edit rules (game is paused)'}
                </Button>
              )}
            </section>
          )}
          <section className={styles.menuSection}>
            <Button icon="palette" block onClick={() => m.setAppearanceOpen(true)}>
              Appearance
            </Button>
            {m.finished && (
              <Button icon="trophy" block onClick={m.openResults}>
                Final standings
              </Button>
            )}
            {m.resignable.map((r) => (
              <Button key={r.playerId} icon="flag" variant="ghost" block onClick={r.resign}>
                {r.label}
              </Button>
            ))}
            <Button icon="logOut" variant="ghost" block onClick={m.leave}>
              Leave room
            </Button>
            {m.isHost && (
              <Button icon="trash" variant="danger" block onClick={m.deleteRoom}>
                End game for everyone
              </Button>
            )}
          </section>
        </div>
      </Sheet>
      <AppearanceSheet open={m.appearanceOpen} onClose={() => m.setAppearanceOpen(false)} />
      {confirmDialog}
    </>
  );
}
