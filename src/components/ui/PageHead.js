import styles from './ui.module.css';

export default function PageHead({ title, subtitle, readOnly }) {
  return (
    <>
      <header className={styles.pageHead}>
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </header>
      {readOnly && <div className={styles.readonly}>You have read-only access to this page.</div>}
    </>
  );
}
