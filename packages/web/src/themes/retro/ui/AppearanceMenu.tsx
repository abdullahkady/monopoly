import { useState } from 'react';
import { useColorScheme, useThemePreference, type ColorSchemePreference } from '../../../core';
import { IconButton } from './Button';
import { Segmented } from './controls';
import { Icon } from './Icon';
import { Sheet } from './Sheet';
import styles from './AppearanceMenu.module.css';

/** Icon button that opens theme + light/dark settings for this device. */
export function AppearanceButton({ size = 'md' }: { size?: 'sm' | 'md' }) {
  const [open, setOpen] = useState(false);
  const { resolved } = useColorScheme();
  return (
    <>
      <IconButton icon={resolved === 'dark' ? 'moon' : 'sun'} label="Appearance" size={size} onClick={() => setOpen(true)} />
      <AppearanceSheet open={open} onClose={() => setOpen(false)} />
    </>
  );
}

export function AppearanceSheet({ open, onClose }: { open: boolean; onClose(): void }) {
  const { themeId, setThemeId, choices } = useThemePreference();
  const { preference, setPreference } = useColorScheme();
  return (
    <Sheet open={open} onClose={onClose} title="Appearance" subtitle="Only changes this device — switch any time, even mid-game." size="sm">
      <div className={styles.section}>
        <h3 className={styles.heading}>Mode</h3>
        <Segmented<ColorSchemePreference>
          label="Colour mode"
          value={preference}
          onChange={setPreference}
          options={[
            { value: 'light', label: 'Daylight' },
            { value: 'dark', label: 'Game night' },
            { value: 'system', label: 'Auto' },
          ]}
        />
      </div>
      <div className={styles.section}>
        <h3 className={styles.heading}>Theme</h3>
        <div className={styles.themes} role="radiogroup" aria-label="Theme">
          {choices.map((c) => (
            <button
              key={c.id}
              type="button"
              role="radio"
              aria-checked={c.id === themeId}
              className={styles.theme}
              data-active={c.id === themeId || undefined}
              onClick={() => setThemeId(c.id)}
            >
              <span className={styles.swatch} data-theme-swatch={c.id} aria-hidden />
              <span className={styles.themeText}>
                <strong>{c.name}</strong>
                <span>{c.description}</span>
              </span>
              {c.id === themeId && <Icon name="check" size={18} />}
            </button>
          ))}
        </div>
      </div>
    </Sheet>
  );
}
