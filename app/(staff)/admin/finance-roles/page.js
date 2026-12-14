'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Form, Spinner, Table } from 'react-bootstrap';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import Toast, { useToast } from '@/components/Toast';
import EmptyState from '@/components/ui/EmptyState';
import {
  AdminDenied, AdminHeader, AdminLoading, AdminPage, Avatar, CardTitle, Notice, Pill, adminStyles as styles,
} from '@/components/admin/AdminUI';
import { authenticatedFetch } from '@/lib/apiClient';

const FINANCE_ROLE_OPTIONS = [
  { value: '', label: 'None' },
  { value: 'preparer', label: 'Finance Officer' },
  { value: 'approver', label: 'Finance Reviewer' },
];

/**
 * Admin governance surface for Finance access (Section Y). Admin manages
 * WHO holds these organization-scoped roles — never transactions themselves.
 * Reuses the same team-membership mechanism the rest of the app already
 * enforces (lib/serverAuth.js::requireAuthenticatedContext); no raw Appwrite
 * team IDs are shown, only the three governance roles that matter.
 */
export default function FinanceRoleManagementPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { toast, showToast, hideToast } = useToast();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [savingId, setSavingId] = useState(null);

  const load = useCallback(async () => {
    if (!user?.organizationId) return;
    setLoading(true);
    setError('');
    try {
      const response = await authenticatedFetch(`/api/admin/users?organizationId=${encodeURIComponent(user.organizationId)}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Users could not be loaded.');
      setUsers((data.users || []).filter((item) => item.userType !== 'client'));
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => { load(); }, [load]);

  const staff = useMemo(() => users.filter((item) => item.status === 'active'), [users]);

  const updateFinanceRole = async (person, financeRole) => {
    setSavingId(person.accountId);
    try {
      const response = await authenticatedFetch(`/api/admin/users/${person.accountId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isFinance: Boolean(financeRole), financeRole: financeRole || null }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Finance role could not be updated.');
      showToast(`Finance role updated for ${person.firstName} ${person.lastName}.`, 'success');
      await load();
    } catch (requestError) {
      showToast(requestError.message, 'danger');
    } finally {
      setSavingId(null);
    }
  };

  const toggleBudgetApprover = async (person, enabled) => {
    setSavingId(person.accountId);
    try {
      const response = await authenticatedFetch(`/api/admin/users/${person.accountId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ financeBudgetApprover: enabled }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Budget Approver access could not be updated.');
      showToast(`Budget Approver access ${enabled ? 'granted to' : 'removed from'} ${person.firstName} ${person.lastName}.`, 'success');
      await load();
    } catch (requestError) {
      showToast(requestError.message, 'danger');
    } finally {
      setSavingId(null);
    }
  };

  if (authLoading) return <AdminLoading user={user} />;
  if (!user?.isAdmin) return <AdminDenied user={user} />;

  return (
    <AdminPage user={user}>
      <Toast toast={toast} onClose={hideToast} />
      <AdminHeader
        icon="bi-shield-check"
        title="Finance Roles"
        description="Choose who holds Finance Officer, Finance Reviewer and Budget Approver access"
        backLabel="Back to Admin Dashboard"
        onBack={() => router.push('/admin')}
      />

      <Notice className="mb-3">
        These roles apply to your whole organization. To keep duties separate, a Finance Officer can never also be a Budget Approver.
      </Notice>

      {error && <Notice tone="danger" className="mb-3">{error}</Notice>}

      <section className={`${styles.card} ${styles.cardFlush}`}>
        <CardTitle
          icon="bi-people"
          title="Active Staff"
          description="Changes are saved as soon as you make them"
          action={!loading && <Pill tone="solid">{staff.length} staff</Pill>}
        />
        {loading ? <div className="text-center py-5 text-primary"><Spinner animation="border" /></div> : staff.length === 0 ? (
          <EmptyState icon="bi-people" title="No active staff" text="Active staff accounts will appear here." />
        ) : (
          <Table responsive className={styles.table}>
            <thead>
              <tr><th>User</th><th>Finance role</th><th>Budget Approver</th><th>Last updated</th></tr>
            </thead>
            <tbody>
              {staff.map((person) => {
                const isBudgetApprover = (person.financeRoles || []).includes('finance_budget_approver');
                const isSaving = savingId === person.accountId;
                return (
                  <tr key={person.$id}>
                    <td>
                      <div className={styles.person}>
                        <Avatar person={person} />
                        <div>
                          <div className={styles.personName}>{person.firstName} {person.lastName}</div>
                          <div className={styles.personMeta}>{person.email}</div>
                        </div>
                      </div>
                    </td>
                    <td style={{ minWidth: 190 }}>
                      <Form.Select
                        aria-label={`Finance role for ${person.firstName} ${person.lastName}`}
                        value={person.financeRole || ''}
                        disabled={isSaving}
                        onChange={(event) => updateFinanceRole(person, event.target.value)}
                      >
                        {FINANCE_ROLE_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                      </Form.Select>
                    </td>
                    <td>
                      <Form.Check
                        type="switch"
                        id={`approver-${person.$id}`}
                        checked={isBudgetApprover}
                        disabled={isSaving || person.financeRole === 'preparer'}
                        onChange={(event) => toggleBudgetApprover(person, event.target.checked)}
                        label={isBudgetApprover ? 'Yes' : 'No'}
                        title={person.financeRole === 'preparer' ? 'A Finance Officer cannot also be a Budget Approver.' : undefined}
                      />
                    </td>
                    <td className="text-muted">{person.$updatedAt ? new Date(person.$updatedAt).toLocaleDateString('en-GB') : '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </section>
    </AdminPage>
  );
}
