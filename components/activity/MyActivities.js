'use client';

import Link from 'next/link';
import { useMyActivities } from '@/hooks/useDashboard';
import SectionCard from '@/components/ui/SectionCard';
import { formatDate } from '@/lib/date';
import styles from './MyActivities.module.css';

const today = () => new Date().toISOString().slice(0, 10);

/** Dashboard → the open activities the signed-in person is responsible for. */
export default function MyActivities({ user }) {
  const { data: activities = [] } = useMyActivities(user);
  if (!activities.length) return null;
  return (
    <div className="mb-4">
      <SectionCard title="My activities" description="Activities you are responsible for. Open one to update it or log its participants.">
        <ul className={styles.list}>
          {activities.map((a) => {
            const late = a.dueDate && a.dueDate.slice(0, 10) < today();
            return (
              <li key={a.$id}>
                <Link href={`/projects/${a.projectId}/milestones/${a.$id}`}>
                  <span className={styles.code}>{a.activityCode || <i className="bi bi-flag" aria-hidden="true" />}</span>
                  <span className={styles.name}>{a.name}</span>
                  <span className={styles.due} data-late={late || undefined}>
                    {a.dueDate ? `${late ? 'Overdue: ' : 'Due '}${formatDate(a.dueDate)}` : 'No end date'}
                  </span>
                  <i className="bi bi-chevron-right" aria-hidden="true" />
                </Link>
              </li>
            );
          })}
        </ul>
      </SectionCard>
    </div>
  );
}
