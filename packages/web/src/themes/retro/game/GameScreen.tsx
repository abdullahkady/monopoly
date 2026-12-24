import { useState } from 'react';
import { useRoom, useRoomCode } from '../../../core';
import { Segmented } from '../ui/controls';
import { RoomGate } from '../ui/RoomGate';
import { Shell } from '../ui/Shell';
import { ActionBar } from './actions/ActionBar';
import { Board } from './board/Board';
import { GameDialogs } from './dialogs/GameDialogs';
import { GameHeader } from './GameHeader';
import { GameUiProvider, useGameUi } from './GameUi';
import { EventLog } from './panels/EventLog';
import { PlayerList } from './panels/PlayerList';
import styles from './GameScreen.module.css';

export function GameScreen() {
  const code = useRoomCode();
  const view = useRoom(code);
  return (
    <Shell connection={!view.isLocal}>
      <RoomGate view={view}>
        <GameUiProvider code={code}>
          <GameLayout code={code} />
        </GameUiProvider>
      </RoomGate>
    </Shell>
  );
}

type Tab = 'players' | 'log';

function GameLayout({ code }: { code: string }) {
  const ui = useGameUi();
  const [tab, setTab] = useState<Tab>('players');
  return (
    <div className={styles.layout}>
      <GameHeader code={code} />
      <main className={styles.boardArea}>
        <div className={styles.boardBox}>
          <Board code={code} onSelectSpace={(index) => ui.open({ kind: 'space', index })} />
        </div>
      </main>
      <aside className={styles.side}>
        <div className={styles.actions}>
          <ActionBar code={code} />
        </div>
        <div className={styles.tabs}>
          <Segmented<Tab>
            label="Panel"
            value={tab}
            onChange={setTab}
            options={[
              { value: 'players', label: 'Players' },
              { value: 'log', label: 'Game log' },
            ]}
          />
        </div>
        <div className={styles.panel}>{tab === 'players' ? <PlayerList code={code} /> : <EventLog code={code} />}</div>
      </aside>
      <GameDialogs code={code} />
    </div>
  );
}
