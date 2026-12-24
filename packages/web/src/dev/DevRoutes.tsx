import { useEffect, useState, type CSSProperties } from 'react';
import { Link, Navigate, Route, Routes, useSearchParams } from 'react-router-dom';
import { RoomCodeProvider } from '../core';
import { DEV_ROOM_CODE, DEV_SCENARIOS, type DevScenario } from '../core/dev/fixtures';
import { startMockRoom } from '../core/dev/mockRoom';
import type { LazyTheme } from '../themes/registry';

/** Runs the dev mock room while mounted; remounts (fresh fixture) when the scenario changes. */
function MockRoom({ scenario, theme, screen }: { scenario: DevScenario; theme: LazyTheme; screen: 'game' | 'lobby' }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const mock = startMockRoom(scenario);
    setReady(true);
    return () => {
      setReady(false);
      mock.stop();
    };
  }, [scenario]);
  if (!ready) return null;
  const Screen = screen === 'lobby' ? theme.LobbyScreen : theme.GameScreen;
  return (
    <RoomCodeProvider code={DEV_ROOM_CODE}>
      <Screen />
    </RoomCodeProvider>
  );
}

const pickerStyle: CSSProperties = {
  position: 'fixed',
  left: 8,
  bottom: 'calc(8px + env(safe-area-inset-bottom))',
  zIndex: 1000,
  display: 'flex',
  gap: 6,
  alignItems: 'center',
  padding: '4px 6px',
  borderRadius: 8,
  background: 'rgba(0,0,0,0.75)',
  color: '#fff',
  font: '12px system-ui, sans-serif',
  opacity: 0.85,
};

function ScenarioPicker({ scenario, onChange }: { scenario: DevScenario; onChange(s: DevScenario): void }) {
  return (
    <div style={pickerStyle}>
      <span>DEV</span>
      <select value={scenario} onChange={(e) => onChange(e.target.value as DevScenario)} aria-label="Dev scenario" style={{ font: 'inherit' }}>
        {DEV_SCENARIOS.map((s) => (
          <option key={s.id} value={s.id}>
            {s.label}
          </option>
        ))}
      </select>
      <Link to="/" style={{ color: '#9cf' }}>
        home
      </Link>
    </div>
  );
}

function DevBoard({ theme }: { theme: LazyTheme }) {
  const [params, setParams] = useSearchParams();
  const raw = params.get('s');
  const scenario: DevScenario = DEV_SCENARIOS.some((s) => s.id === raw) ? (raw as DevScenario) : 'turn';
  const clean = params.get('clean') === '1';
  return (
    <>
      <MockRoom key={scenario} scenario={scenario} theme={theme} screen={scenario === 'lobby' ? 'lobby' : 'game'} />
      {!clean && (
        <ScenarioPicker
          scenario={scenario}
          onChange={(s) => {
            const next = new URLSearchParams(params);
            next.set('s', s);
            setParams(next);
          }}
        />
      )}
    </>
  );
}

/** Development-only routes (never bundled in production): /dev/board?s=<scenario>&clean=1 */
export default function DevRoutes({ theme }: { theme: LazyTheme }) {
  return (
    <Routes>
      <Route path="board" element={<DevBoard theme={theme} />} />
      <Route path="lobby" element={<Navigate to="/dev/board?s=lobby" replace />} />
      <Route path="*" element={<Navigate to="/dev/board" replace />} />
    </Routes>
  );
}
