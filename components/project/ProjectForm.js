import styles from './ProjectForm.module.css';

/** Back button and title card shared by the project and component forms. */
export function FormHeader({ icon, title, code, subtitle, backLabel, onBack }) {
  return (
    <>
      <button type="button" className={`${styles.secondary} mb-3`} onClick={onBack}>
        <i className="bi bi-arrow-left" aria-hidden="true" />{backLabel}
      </button>
      <header className={styles.header}>
        <span className={styles.headerIcon}><i className={`bi ${icon}`} aria-hidden="true" /></span>
        <div className={styles.headerText}>
          <h1 className={styles.title}>{title}</h1>
          <p className={styles.subtitle}>{code && <span className={styles.codeChip}>{code}</span>}{subtitle}</p>
        </div>
      </header>
    </>
  );
}

export function FormSectionTitle({ icon, children }) {
  return (
    <div className={styles.sectionTitle}>
      <span className={styles.sectionIcon}><i className={`bi ${icon}`} aria-hidden="true" /></span>
      <h2>{children}</h2>
    </div>
  );
}

export function FormActions({ onCancel, submitting, submitLabel, submittingLabel, submitIcon = 'bi-check-circle' }) {
  return (
    <div className={styles.actions}>
      <button type="button" className={styles.secondary} onClick={onCancel} disabled={submitting}>Cancel</button>
      <button type="submit" className={styles.primary} disabled={submitting}>
        {submitting
          ? <><span className="spinner-border spinner-border-sm" aria-hidden="true" />{submittingLabel}</>
          : <><i className={`bi ${submitIcon}`} aria-hidden="true" />{submitLabel}</>}
      </button>
    </div>
  );
}

export { styles as projectFormStyles };
