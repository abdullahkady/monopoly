import { tokenInfo, type TokenId } from '../../../core';
import styles from './TokenAvatar.module.css';

/** A player's die-cast pewter token on a bevelled coin, rimmed in the player's colour. */
export function TokenAvatar({
  token,
  color,
  size = 36,
  ring,
  dimmed,
  title,
}: {
  token: TokenId;
  color: string;
  size?: number;
  /** Highlight ring (e.g. whose turn it is). */
  ring?: boolean;
  dimmed?: boolean;
  title?: string;
}) {
  const info = tokenInfo(token);
  return (
    <span
      className={styles.avatar}
      data-ring={ring || undefined}
      data-dimmed={dimmed || undefined}
      style={{ width: size, height: size, fontSize: size * 0.54, ['--c' as string]: color }}
      title={title ?? info.label}
      role="img"
      aria-label={title ?? info.label}
    >
      <span className={styles.glyph} aria-hidden>
        {info.emoji}
      </span>
    </span>
  );
}
