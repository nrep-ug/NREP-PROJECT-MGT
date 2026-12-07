'use client';

import { CollapseToggle, useCollapse } from './Collapsible';
import styles from './WorkspaceUI.module.css';

/**
 * collapseId: inside a CollapseProvider, the card can be collapsed; a
 * collapsed card shows only its header and is left out when printing.
 */
export default function SectionCard({ title, description, action, children, flush = false, className = '', collapseId }) {
  const collapse = useCollapse(title ? collapseId : null);
  const collapsed = Boolean(collapse?.collapsed);
  return (
    <section className={`${styles.sectionCard} ${className}`} data-collapsed={collapsed || undefined}>
      {(title || description || action) && (
        <div className={styles.sectionHeader}>
          <div>
            {title && <h2 className={styles.sectionTitle}>{title}</h2>}
            {description && !collapsed && <p className={styles.sectionDescription}>{description}</p>}
          </div>
          {(action || collapse) && (
            <div className="d-flex align-items-start gap-2">
              {!collapsed && action}
              <CollapseToggle state={collapse} label={title} />
            </div>
          )}
        </div>
      )}
      {!collapsed && <div className={flush ? styles.sectionBodyFlush : styles.sectionBody}>{children}</div>}
    </section>
  );
}
