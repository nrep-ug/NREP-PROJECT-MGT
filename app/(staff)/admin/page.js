'use client';

import Link from 'next/link';
import { Button, Col, Row } from 'react-bootstrap';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import { useAdminCounts } from '@/hooks/useAdmin';
import MetricCard from '@/components/ui/MetricCard';
import { AdminDenied, AdminHeader, AdminLoading, AdminPage, Pill, adminStyles as styles } from '@/components/admin/AdminUI';

const SECTIONS = [
  { href: '/admin/users', icon: 'bi-people', title: 'User Management', text: 'View all users, edit their details, and manage roles and permissions.' },
  { href: '/admin/finance-roles', icon: 'bi-shield-check', title: 'Finance Roles', text: 'Choose who holds Finance Officer, Finance Reviewer and Budget Approver access.' },
  { href: '/admin/system-setup', icon: 'bi-gear', title: 'System Setup', text: 'Check database collections and teams, and run the setup steps.' },
];

export default function AdminPanelPage() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const { data: counts, isLoading } = useAdminCounts(user?.isAdmin ? user.organizationId : null);

  if (loading) return <AdminLoading user={user} />;
  if (!user?.isAdmin) return <AdminDenied user={user} text="Only administrators can open the admin panel." />;

  const number = (value) => (isLoading ? '…' : value?.toLocaleString() ?? '—');
  const metrics = [
    { label: 'Total users', value: number(counts?.users), hint: `${number(counts?.staff)} staff · ${number(counts?.clients)} clients`, icon: 'bi-people' },
    { label: 'Active users', value: number(counts?.activeUsers), hint: 'Accounts with active status', icon: 'bi-person-check' },
    { label: 'Total projects', value: number(counts?.projects), hint: 'In your organization', icon: 'bi-folder' },
    { label: 'Active projects', value: number(counts?.activeProjects), hint: 'Currently running', icon: 'bi-folder-check' },
  ];

  return (
    <AdminPage user={user}>
      <AdminHeader
        icon="bi-shield-lock"
        title="Admin Dashboard"
        description="Users, roles and system settings"
        actions={<Button onClick={() => router.push('/admin/users/new')}><i className="bi bi-person-plus" aria-hidden="true" />Create User</Button>}
      />

      <Row className="g-3 mb-4">
        {metrics.map((metric) => <Col key={metric.label} sm={6} xl={3}><MetricCard {...metric} /></Col>)}
      </Row>

      <Row className="g-3">
        {SECTIONS.map((section) => (
          <Col key={section.href} md={6}>
            <Link href={section.href} className={`${styles.card} ${styles.linkCard}`}>
              <span className={styles.iconTile}><i className={`bi ${section.icon}`} aria-hidden="true" /></span>
              <div className={styles.linkCardText}><h3>{section.title}</h3><p>{section.text}</p></div>
              <i className="bi bi-chevron-right" aria-hidden="true" />
            </Link>
          </Col>
        ))}
        <Col md={6}>
          <div className={`${styles.card} ${styles.linkCard} ${styles.linkCardMuted}`}>
            <span className={styles.iconTile}><i className="bi bi-clock-history" aria-hidden="true" /></span>
            <div className={styles.linkCardText}><h3>Activity Logs</h3><p>System activity, audit trails and user actions.</p></div>
            <Pill tone="neutral">Coming soon</Pill>
          </div>
        </Col>
      </Row>
    </AdminPage>
  );
}
