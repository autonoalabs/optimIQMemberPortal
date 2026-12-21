import styles from './Loader.module.css';

export default function Loader({ label = 'Loading', fullscreen = true, compact = false, overlay = false }) {
  return (
    <div className={overlay ? styles.overlay : fullscreen ? styles.full : compact ? styles.compact : styles.inline} role="status" aria-live="polite">
      <div className={styles.orbit} aria-hidden="true">
        <span /><span /><span />
        <i className={styles.core} />
      </div>
      <p className={styles.label}>{label}<b>.</b><b>.</b><b>.</b></p>
      <div className={styles.bar} aria-hidden="true"><em /></div>
    </div>
  );
}
