import { useState } from 'react';
import { useActions, useAppNavigation, useGame, useRoom, useRoomRules } from '../../../../core';
import { AppearanceSheet } from '../../ui/AppearanceMenu';
import { Button } from '../../ui/Button';
import { useConfirm } from '../../ui/Confirm';
import { Sheet } from '../../ui/Sheet';
import { RuleEditor, RulesSummary } from '../../rules/RuleEditor';
import { useGameUi } from '../GameUi';
import styles from './dialogs.module.css';

export function MenuSheet({ code, open, onClose }: { code: string; open: boolean; onClose(): void }) {
  const view = useRoom(code);
  const g = useGame(code);
  const rules = useRoomRules(code);
  const actions = useActions(code);
  const nav = useAppNavigation();
  const ui = useGameUi();
  const [confirmDialog, confirm] = useConfirm();
  const [appearance, setAppearance] = useState(false);
  const [editRules, setEditRules] = useState(false);
  const playing = !!g.game && !g.finished;
  const mine = g.mySeats.filter((s) => !g.player(s.playerId)?.bankrupt);

  const leave = async () => {
    const ok =
      !playing ||
      mine.length === 0 ||
      (await confirm({
        title: 'Leave the game?',
        body: 'Your seats become vacant. Anyone in the room (or you, if you come back) can take them over.',
        confirmLabel: 'Leave',
        danger: true,
      }));
    if (!ok) return;
    await actions.leave();
    nav.goHome();
  };

  const resign = async (playerId: string, name: string) => {
    const ok = await confirm({
      title: mine.length > 1 ? `Resign ${name}?` : 'Resign from the game?',
      body: 'All properties go back to the bank and the player is out of the game.',
      confirmLabel: 'Resign',
      danger: true,
    });
    if (ok) {
      await actions.resign(playerId);
      onClose();
    }
  };

  const deleteRoom = async () => {
    const ok = await confirm({ title: 'End the game for everyone?', body: 'The room is closed and everyone is sent home.', confirmLabel: 'End game', danger: true });
    if (ok) {
      await actions.deleteRoom();
      nav.goHome();
    }
  };

  return (
    <>
      <Sheet open={open} onClose={onClose} title={view.room?.name ?? 'Menu'} subtitle={`Room ${code}`} size="md">
        <div className={styles.menu}>
          {rules && (
            <section className={styles.menuSection}>
              <h3 className={styles.menuTitle}>House rules</h3>
              {editRules && !rules.readOnly ? <RuleEditor editor={rules} /> : <RulesSummary editor={rules} />}
              {!rules.readOnly && (
                <Button size="sm" variant="ghost" onClick={() => setEditRules((v) => !v)}>
                  {editRules ? 'Done editing' : 'Edit rules (game is paused)'}
                </Button>
              )}
            </section>
          )}
          <section className={styles.menuSection}>
            <Button icon="palette" block onClick={() => setAppearance(true)}>
              Appearance
            </Button>
            {g.finished && (
              <Button icon="trophy" block onClick={() => ui.open({ kind: 'results' })}>
                Final standings
              </Button>
            )}
            {playing &&
              mine.map((s) => (
                <Button key={s.playerId} icon="flag" variant="ghost" block onClick={() => resign(s.playerId, s.name)}>
                  Resign{mine.length > 1 ? ` ${s.name}` : ''}
                </Button>
              ))}
            <Button icon="logOut" variant="ghost" block onClick={leave}>
              Leave room
            </Button>
            {view.isHost && (
              <Button icon="trash" variant="danger" block onClick={deleteRoom}>
                End game for everyone
              </Button>
            )}
          </section>
        </div>
      </Sheet>
      <AppearanceSheet open={appearance} onClose={() => setAppearance(false)} />
      {confirmDialog}
    </>
  );
}
