'use client';

import { Modal, Spinner } from 'react-bootstrap';
import AppLayout from '@/components/AppLayout';
import EmptyState from '@/components/ui/EmptyState';
import styles from './AdminUI.module.css';

/** App frame plus the admin-only teal styling. */
export function AdminPage({ user, children }) {
  return <AppLayout user={user}><div className={styles.scope}>{children}</div></AppLayout>;
}

export function AdminLoading({ user, message = 'Loading...' }) {
  return (
    <AdminPage user={user}>
      <div className="text-center py-5 text-primary">
        <Spinner animation="border" />
        <p className="mt-2 text-muted">{message}</p>
      </div>
    </AdminPage>
  );
}

export function AdminDenied({ user, text = 'You need administrator access to open this page.' }) {
  return (
    <AdminPage user={user}>
      <section className={styles.card}><EmptyState icon="bi-shield-lock" title="Access denied" text={text} /></section>
    </AdminPage>
  );
}

export function AdminHeader({ icon, title, description, actions, backLabel, onBack }) {
  return (
    <>
      {onBack && (
        <button type="button" className="btn btn-secondary mb-3" onClick={onBack}>
          <i className="bi bi-arrow-left" aria-hidden="true" />{backLabel}
        </button>
      )}
      <header className={styles.header}>
        <span className={styles.headerIcon}><i className={`bi ${icon}`} aria-hidden="true" /></span>
        <div className={styles.headerText}>
          <h1 className={styles.title}>{title}</h1>
          {description && <p className={styles.subtitle}>{description}</p>}
        </div>
        {actions && <div className={styles.headerActions}>{actions}</div>}
      </header>
    </>
  );
}

export function CardTitle({ icon, title, description, action }) {
  return (
    <div className={styles.cardTitle}>
      <span className={styles.iconTile}><i className={`bi ${icon}`} aria-hidden="true" /></span>
      <div className={styles.cardTitleText}>
        <h2>{title}</h2>
        {description && <p>{description}</p>}
      </div>
      {action}
    </div>
  );
}

/** tone: teal (default) | solid | neutral | success | warning | danger */
export function Pill({ tone, icon, children }) {
  return <span className={styles.pill} data-tone={tone}>{icon && <i className={`bi ${icon}`} aria-hidden="true" />}{children}</span>;
}

const USER_STATUS = {
  active: ['success', 'bi-check-circle', 'Active'],
  invited: ['warning', 'bi-clock', 'Invited'],
  suspended: ['danger', 'bi-x-circle', 'Suspended'],
  inactive: ['neutral', 'bi-dash-circle', 'Inactive'],
};

export function UserStatusPill({ status }) {
  const [tone, icon, label] = USER_STATUS[status] || ['neutral', 'bi-dash-circle', status || 'Unknown'];
  return <Pill tone={tone} icon={icon}>{label}</Pill>;
}

export function UserTypePill({ type }) {
  return type === 'client'
    ? <Pill tone="neutral" icon="bi-person">Client</Pill>
    : <Pill icon="bi-briefcase">Staff</Pill>;
}

export function Avatar({ person, large = false }) {
  return (
    <span className={`${styles.avatar} ${large ? styles.avatarLarge : ''}`} aria-hidden="true">
      {person?.firstName?.[0]}{person?.lastName?.[0]}
    </span>
  );
}

const NOTICE_ICON = { info: 'bi-info-circle-fill', warning: 'bi-exclamation-triangle-fill', danger: 'bi-exclamation-octagon-fill' };

/** tone: info (default) | warning | danger */
export function Notice({ tone = 'info', title, children, className = '' }) {
  return (
    <div className={`${styles.notice} ${className}`} data-tone={tone}>
      <i className={`bi ${NOTICE_ICON[tone]}`} aria-hidden="true" />
      <div className={styles.noticeBody}>
        {title && <p className={styles.noticeTitle}>{title}</p>}
        {children}
      </div>
    </div>
  );
}

export function AdminModalHeader({ icon, title, tone }) {
  return (
    <Modal.Header closeButton closeVariant="white" className={styles.modalHeader} data-tone={tone}>
      <Modal.Title as="h2" className={styles.modalTitle}><i className={`bi ${icon}`} aria-hidden="true" />{title}</Modal.Title>
    </Modal.Header>
  );
}

export { styles as adminStyles };
