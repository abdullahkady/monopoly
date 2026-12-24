import { lazy, Suspense, useEffect } from 'react';
import { Navigate, Route, Routes, useParams } from 'react-router-dom';
import { normalizeRoomCode, RoomCodeProvider, useColorScheme, useThemePreference } from './core';
import { useCoreStore } from './core/store';
import { getTheme, type LazyTheme } from './themes/registry';

const DevRoutes = import.meta.env.DEV ? lazy(() => import('./dev/DevRoutes')) : null;

function BootSplash() {
  return (
    <div className="boot-splash" role="status">
      Loading…
    </div>
  );
}

function RoomRoute({ theme }: { theme: LazyTheme }) {
  const params = useParams();
  const code = normalizeRoomCode(params.code ?? '');
  const status = useCoreStore((s) => (code ? s.rooms[code]?.status : undefined));
  if (!code) return <Navigate to="/" replace />;
  const inGame = status === 'playing' || status === 'finished';
  return (
    <RoomCodeProvider code={code} key={code}>
      {inGame ? <theme.GameScreen /> : <theme.LobbyScreen />}
    </RoomCodeProvider>
  );
}

export function App() {
  const { themeId } = useThemePreference();
  const { resolved } = useColorScheme();
  const theme = getTheme(themeId);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = themeId;
    root.dataset.scheme = resolved;
    root.style.colorScheme = resolved;
  }, [themeId, resolved]);

  return (
    <Suspense fallback={<BootSplash />}>
      <Routes>
        <Route path="/" element={<theme.HomeScreen />} />
        <Route path="/room/:code" element={<RoomRoute theme={theme} />} />
        {DevRoutes && <Route path="/dev/*" element={<DevRoutes theme={theme} />} />}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
