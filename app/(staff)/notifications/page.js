'use client';

/**
 * Notifications: what is waiting on the signed-in person and what happened to
 * what they sent (Finance approvals for now). Opening one marks it read and
 * goes to the record; the record itself checks the person may see it.
 */
import { useRouter } from 'next/navigation';
import { Alert, Button, Spinner } from 'react-bootstrap';
import AppLayout from '@/components/AppLayout';
import EmptyState from '@/components/ui/EmptyState';
import PageHeader from '@/components/ui/PageHeader';
import SectionCard from '@/components/ui/SectionCard';
import { useAuth } from '@/hooks/useAuth';
import { useMarkNotificationsRead, useNotifications } from '@/hooks/useNotifications';

const ICONS = {
  'finance.budgetLine': 'bi-wallet2',
  'finance.expenditure': 'bi-receipt',
  'finance.reallocation': 'bi-arrow-left-right',
  'finance.adjustment': 'bi-arrow-counterclockwise',
};

function when(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const minutes = Math.round((Date.now() - d.getTime()) / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 24 * 60) return `${Math.round(minutes / 60)} h ago`;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function NotificationsPage() {
  const { user } = useAuth();
  const router = useRouter();
  const query = useNotifications({ enabled: Boolean(user) });
  const markRead = useMarkNotificationsRead();
  const items = query.data?.items || [];
  const unread = query.data?.unread || 0;

  const open = async (n) => {
    if (!n.readAt) {
      try { await markRead.mutateAsync({ ids: [n.$id] }); } catch { /* still open it */ }
    }
    if (n.link) router.push(n.link);
  };

  return (
    <AppLayout user={user}>
      <PageHeader
        eyebrow="Inbox"
        title="Notifications"
        description="What is waiting for you, and what happened to what you sent. New ones are checked every minute."
        actions={unread > 0 && (
          <Button variant="secondary" onClick={() => markRead.mutate({ all: true })} disabled={markRead.isPending}>
            <i className="bi bi-check2-all me-1" aria-hidden="true" />Mark all read
          </Button>
        )}
      />
      {query.error && <Alert variant="danger">{query.error.message}</Alert>}
      {query.data && !query.data.ready && (
        <Alert variant="info">Notifications need one server step first: <code>npm run schema:notifications -- --apply</code>.</Alert>
      )}
      <SectionCard flush>
        {query.isLoading ? (
          <div className="text-center py-5"><Spinner animation="border" /></div>
        ) : items.length === 0 ? (
          <EmptyState icon="bi-bell" title="Nothing yet" text="When a budget or payment is sent to you for approval, or yours is approved or returned, it shows here." />
        ) : (
          <ul className="list-group list-group-flush">
            {items.map((n) => (
              <li key={n.$id} className={`list-group-item list-group-item-action d-flex gap-3 align-items-start ${n.readAt ? '' : 'bg-light'}`}>
                <i className={`bi ${ICONS[n.kind] || 'bi-bell'} fs-5 mt-1`} style={{ color: n.readAt ? '#6c757d' : '#054653' }} aria-hidden="true" />
                <button type="button" className="btn btn-link text-start text-reset text-decoration-none p-0 flex-grow-1" onClick={() => open(n)}>
                  <div className={n.readAt ? '' : 'fw-bold'}>
                    {!n.readAt && <span className="visually-hidden">Unread: </span>}{n.title}
                  </div>
                  {n.body && <div className="small text-muted">{n.body}</div>}
                </button>
                <span className="small text-muted text-nowrap">{when(n.createdAt)}</span>
                {!n.readAt && <span className="rounded-circle mt-2" style={{ width: 9, height: 9, background: '#14B8A6', flex: '0 0 auto' }} aria-hidden="true" />}
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
    </AppLayout>
  );
}
