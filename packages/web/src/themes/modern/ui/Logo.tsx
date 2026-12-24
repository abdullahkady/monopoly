import styles from './Logo.module.css';

/** The classic red "MONOPOLY" banner. */
export function Logo({ size = 'md', tilt }: { size?: 'sm' | 'md' | 'lg'; tilt?: boolean }) {
  return (
    <span className={[styles.logo, styles[size], tilt && styles.tilt].filter(Boolean).join(' ')} aria-label="Monopoly">
      <span aria-hidden>MONOPOLY</span>
    </span>
  );
}
