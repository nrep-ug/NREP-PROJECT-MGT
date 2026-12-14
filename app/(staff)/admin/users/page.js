'use client';

import { useState, useEffect } from 'react';
import { Table, Button, Form, InputGroup, Spinner, Pagination } from 'react-bootstrap';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import { databases, Query, COLLECTIONS, DB_ID } from '@/lib/appwriteClient';
import EmptyState from '@/components/ui/EmptyState';
import Toast, { useToast } from '@/components/Toast';
import {
  AdminDenied, AdminHeader, AdminLoading, AdminPage, Avatar, CardTitle, Pill, UserStatusPill, UserTypePill, adminStyles as styles,
} from '@/components/admin/AdminUI';

export default function AdminUsersPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { toast, showToast, hideToast } = useToast();

  // Pagination and filter state
  const [page, setPage] = useState(1);
  const [limit] = useState(25);
  const [users, setUsers] = useState([]);
  const [totalUsers, setTotalUsers] = useState(0);
  const [loading, setLoading] = useState(true);

  // Filter state
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [userTypeFilter, setUserTypeFilter] = useState('');

  useEffect(() => {
    if (user?.isAdmin) {
      loadUsers();
    }
  }, [user, page, search, roleFilter, statusFilter, userTypeFilter]); // Reload when any filter changes

  const loadUsers = async () => {
    try {
      setLoading(true);
      const offset = (page - 1) * limit;

      const queries = [
        Query.limit(limit),
        Query.offset(offset),
        Query.orderAsc('firstName')
      ];

      // Apply filters
      if (search) {
        // Search across multiple fields if possible, or primary field
        // Note: Appwrite search only works on Fulltext indexed attributes
        queries.push(Query.search('firstName', search));
      }

      if (statusFilter) {
        queries.push(Query.equal('status', statusFilter));
      }

      if (userTypeFilter) {
        queries.push(Query.equal('userType', userTypeFilter));
      }

      if (roleFilter) {
        if (roleFilter === 'supervisor') {
          queries.push(Query.equal('isSupervisor', true));
        } else if (roleFilter === 'finance') {
          queries.push(Query.equal('isFinance', true));
        } else if (roleFilter === 'admin') {
          queries.push(Query.equal('isAdmin', true));
        }
      }

      const response = await databases.listDocuments(
        DB_ID,
        COLLECTIONS.USERS,
        queries
      );

      setUsers(response.documents);
      setTotalUsers(response.total);
    } catch (err) {
      console.error('Failed to load users:', err);
      showToast('Failed to load users', 'danger');
    } finally {
      setLoading(false);
    }
  };

  // A filtered list can be shorter than the page being viewed, so start again at page 1.
  const changeFilter = (setter, value) => {
    setter(value);
    setPage(1);
  };

  const clearFilters = () => {
    setSearch('');
    setRoleFilter('');
    setStatusFilter('');
    setUserTypeFilter('');
    setPage(1);
  };

  // Pagination
  const totalPages = Math.ceil(totalUsers / limit);
  // users array now only contains the current page

  const renderPaginationItems = () => {
    const items = [];
    const maxVisible = 5;
    let startPage = Math.max(1, page - Math.floor(maxVisible / 2));
    let endPage = Math.min(totalPages, startPage + maxVisible - 1);

    if (endPage - startPage < maxVisible - 1) {
      startPage = Math.max(1, endPage - maxVisible + 1);
    }

    if (startPage > 1) {
      items.push(<Pagination.First key="first" onClick={() => setPage(1)} />);
      items.push(<Pagination.Prev key="prev" onClick={() => setPage(page - 1)} disabled={page === 1} />);
    }

    for (let i = startPage; i <= endPage; i++) {
      items.push(
        <Pagination.Item key={i} active={i === page} onClick={() => setPage(i)}>
          {i}
        </Pagination.Item>
      );
    }

    if (endPage < totalPages) {
      items.push(<Pagination.Next key="next" onClick={() => setPage(page + 1)} disabled={page === totalPages} />);
      items.push(<Pagination.Last key="last" onClick={() => setPage(totalPages)} />);
    }

    return items;
  };

  if (authLoading) return <AdminLoading user={user} />;
  if (!user?.isAdmin) return <AdminDenied user={user} />;

  const hasFilters = Boolean(search || roleFilter || statusFilter || userTypeFilter);

  return (
    <AdminPage user={user}>
      <Toast toast={toast} onClose={hideToast} />

      <AdminHeader
        icon="bi-people"
        title="User Management"
        description="Manage system users, roles and permissions"
        backLabel="Back to Admin Dashboard"
        onBack={() => router.push('/admin')}
        actions={(
          <>
            <Button variant="secondary" onClick={() => loadUsers()} disabled={loading}>
              {loading ? <Spinner size="sm" animation="border" /> : <i className="bi bi-arrow-clockwise" aria-hidden="true" />}
              {loading ? 'Refreshing...' : 'Refresh'}
            </Button>
            <Button onClick={() => router.push('/admin/users/new')}>
              <i className="bi bi-person-plus" aria-hidden="true" />Create User
            </Button>
          </>
        )}
      />

      <section className={`${styles.card} ${styles.cardFlush}`}>
        <CardTitle
          icon="bi-list-ul"
          title="All Users"
          description={hasFilters ? 'Users matching your filters' : 'Everyone with an account'}
          action={<Pill tone="solid">{totalUsers.toLocaleString()} {totalUsers === 1 ? 'user' : 'users'}</Pill>}
        />

        <div className={styles.filters}>
          <InputGroup>
            <InputGroup.Text><i className="bi bi-search" aria-hidden="true" /></InputGroup.Text>
            <Form.Control
              type="search"
              aria-label="Search by first name"
              placeholder="Search by first name"
              value={search}
              onChange={(e) => changeFilter(setSearch, e.target.value)}
            />
          </InputGroup>
          <Form.Select aria-label="User type" value={userTypeFilter} onChange={(e) => changeFilter(setUserTypeFilter, e.target.value)}>
            <option value="">All types</option>
            <option value="staff">Staff</option>
            <option value="client">Client</option>
          </Form.Select>
          <Form.Select aria-label="Role" value={roleFilter} onChange={(e) => changeFilter(setRoleFilter, e.target.value)}>
            <option value="">All roles</option>
            <option value="admin">Admin</option>
            <option value="supervisor">Supervisor</option>
            <option value="finance">Finance</option>
          </Form.Select>
          <Form.Select aria-label="Status" value={statusFilter} onChange={(e) => changeFilter(setStatusFilter, e.target.value)}>
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="invited">Invited</option>
            <option value="inactive">Inactive</option>
            <option value="suspended">Suspended</option>
          </Form.Select>
          <Button variant="secondary" onClick={clearFilters} disabled={!hasFilters}>Clear</Button>
        </div>

        {loading && users.length === 0 ? (
          <div className="text-center py-5 text-primary">
            <Spinner animation="border" />
            <p className="mt-2 text-muted">Loading users...</p>
          </div>
        ) : users.length === 0 ? (
          <EmptyState
            icon="bi-people"
            title="No users found"
            text={hasFilters ? 'No users match your filters. Try changing or clearing them.' : 'Create the first user to get started.'}
            action={!hasFilters && (
              <Button onClick={() => router.push('/admin/users/new')}>
                <i className="bi bi-person-plus" aria-hidden="true" />Create First User
              </Button>
            )}
          />
        ) : (
          <>
            <Table responsive className={styles.table}>
              <thead>
                <tr><th>User</th><th>Email</th><th>Type</th><th>Roles</th><th>Status</th><th>Title</th><th><span className="visually-hidden">Actions</span></th></tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.$id}>
                    <td>
                      <div className={styles.person}>
                        <Avatar person={u} />
                        <div>
                          <div className={styles.personName}>{u.firstName} {u.otherNames} {u.lastName}</div>
                          <div className={styles.personMeta}>@{u.username}</div>
                        </div>
                      </div>
                    </td>
                    <td className="text-muted">{u.email}</td>
                    <td><UserTypePill type={u.userType} /></td>
                    <td>
                      <div className={styles.pillRow}>
                        {u.isAdmin && <Pill tone="solid">Admin</Pill>}
                        {u.isSupervisor && <Pill>Supervisor</Pill>}
                        {u.isFinance && <Pill>Finance</Pill>}
                        {!u.isAdmin && !u.isSupervisor && !u.isFinance && <span className="text-muted">—</span>}
                      </div>
                    </td>
                    <td><UserStatusPill status={u.status} /></td>
                    <td className="text-muted">{u.title || '—'}</td>
                    <td>
                      <div className="d-flex gap-2 justify-content-end">
                        <Button size="sm" variant="secondary" aria-label={`View ${u.firstName} ${u.lastName}`} title="View details" onClick={() => router.push(`/admin/users/${u.accountId}`)}>
                          <i className="bi bi-eye" aria-hidden="true" />
                        </Button>
                        <Button size="sm" variant="secondary" aria-label={`Edit ${u.firstName} ${u.lastName}`} onClick={() => router.push(`/admin/users/${u.accountId}/edit`)}>
                          <i className="bi bi-pencil" aria-hidden="true" />Edit
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>

            {totalPages > 1 && (
              <div className={styles.tableFooter}>
                <span>Showing {(page - 1) * limit + 1} to {Math.min(page * limit, totalUsers)} of {totalUsers} users</span>
                <Pagination size="sm" className="mb-0">{renderPaginationItems()}</Pagination>
              </div>
            )}
          </>
        )}
      </section>
    </AdminPage>
  );
}
