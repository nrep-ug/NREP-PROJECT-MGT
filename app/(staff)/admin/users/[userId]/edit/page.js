'use client';

import { useState, useEffect } from 'react';
import { Form, Button, Row, Col, Spinner } from 'react-bootstrap';
import { useRouter, useParams } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import { databases, Query, COLLECTIONS, DB_ID } from '@/lib/appwriteClient';
import EmptyState from '@/components/ui/EmptyState';
import Toast, { useToast } from '@/components/Toast';
import { authenticatedFetch } from '@/lib/apiClient';
import {
  AdminDenied, AdminHeader, AdminLoading, AdminPage, Avatar, CardTitle, Notice, Pill, UserStatusPill, UserTypePill, adminStyles as styles,
} from '@/components/admin/AdminUI';

export default function EditUserPage() {
  const router = useRouter();
  const params = useParams();
  const { userId } = params;
  const { user, loading: authLoading } = useAuth();
  const { toast, showToast, hideToast } = useToast();

  // Form state
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [userData, setUserData] = useState(null);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [otherNames, setOtherNames] = useState('');
  const [status, setStatus] = useState('active');
  const [title, setTitle] = useState('');
  const [department, setDepartment] = useState('');
  const [isAdmin, setIsAdmin] = useState(false);
  const [isSupervisor, setIsSupervisor] = useState(false);
  const [isFinance, setIsFinance] = useState(false);
  const [financeRole, setFinanceRole] = useState(null);
  const [supervisorId, setSupervisorId] = useState('');
  const [clientOrganizationIds, setClientOrganizationIds] = useState([]);
  const [projectIds, setProjectIds] = useState([]);
  const [clientOrganizations, setClientOrganizations] = useState([]);
  const [projects, setProjects] = useState([]);
  const [supervisors, setSupervisors] = useState([]);
  const [userRole, setUserRole] = useState(null); // 'staff' or 'client'

  useEffect(() => {
    if (user?.isAdmin && userId) {
      loadUserData();
      // Load both orgs and projects potentially needed
      loadClientData();
      loadSupervisors();
    }
  }, [user, userId]);

  const loadSupervisors = async () => {
    try {
      const response = await databases.listDocuments(
        DB_ID,
        COLLECTIONS.USERS,
        [
          Query.equal('isSupervisor', true),
          Query.orderAsc('firstName')
        ]
      );
      setSupervisors(response.documents || []);
    } catch (err) {
      console.error('Failed to load supervisors:', err);
    }
  };

  const loadUserData = async () => {
    try {
      setLoading(true);
      // Get user from database
      const userDocs = await databases.listDocuments(
        DB_ID,
        COLLECTIONS.USERS,
        [Query.equal('accountId', userId), Query.limit(1)]
      );

      if (userDocs.documents.length === 0) {
        showToast('User not found', 'danger');
        router.push('/admin/users');
        return;
      }

      const userDoc = userDocs.documents[0];
      setUserData(userDoc);

      // Populate form fields
      setFirstName(userDoc.firstName || '');
      setLastName(userDoc.lastName || '');
      setOtherNames(userDoc.otherNames || '');
      setStatus(userDoc.status || 'active');
      setTitle(userDoc.title || '');
      setDepartment(userDoc.department || '');
      setIsAdmin(userDoc.isAdmin || false);
      setIsSupervisor(userDoc.isSupervisor || false);
      setIsFinance(userDoc.isFinance || false);
      setFinanceRole(userDoc.financeRole || null);
      setSupervisorId(userDoc.supervisorId || '');
      setClientOrganizationIds(userDoc.clientOrganizationIds || []);
      setProjectIds(userDoc.projectIds || []);

      // Determine user role from role array
      // role is now an array: ['staff'], ['staff', 'admin'], or ['client']
      const roleArray = userDoc.role || [];
      if (roleArray.includes('client')) {
        setUserRole('client');
      } else if (roleArray.includes('staff')) {
        setUserRole('staff');
      } else {
        setUserRole(null);
      }
    } catch (err) {
      console.error('Failed to load user data:', err);
      showToast('Failed to load user data', 'danger');
    } finally {
      setLoading(false);
    }
  };

  const loadClientData = async () => {
    try {
      const requesterId = user?.accountId || user?.authUser?.$id;

      // Fetch Organizations
      const orgsResponse = await authenticatedFetch('/api/admin/organizations?type=client');
      if (orgsResponse.ok) {
        const data = await orgsResponse.json();
        setClientOrganizations(data.organizations || []);
      }

      // Fetch Projects (for the admin's organization scope)
      // Note: We'll filter these later based on selected client orgs if needed, 
      // or simply show projects that belong to the selected client orgs.
      // Fetching all projects for now might be heavy if there are many, 
      // but for filtering purposes we need them available.
      // Better approach: Fetch projects where organizationId == admin's org (already doing this for scoped access)
      const projectsResponse = await authenticatedFetch(`/api/projects?organizationId=${user.organizationId}&requesterId=${requesterId}`);
      if (projectsResponse.ok) {
        const data = await projectsResponse.json();
        setProjects(data.projects || []);
      }

    } catch (err) {
      console.error('Failed to load client data:', err);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!firstName.trim() || !lastName.trim()) {
      showToast('First name and last name are required', 'warning');
      return;
    }
    if (isFinance && !financeRole) {
      showToast('Choose Finance Officer or Finance Reviewer.', 'warning');
      return;
    }

    setSaving(true);
    try {
      const updateData = {
        role: userRole,
        firstName,
        lastName,
        otherNames,
        status,
        title
      };

      if (userRole === 'staff') {
        updateData.department = department;
        updateData.isAdmin = isAdmin;
        updateData.isSupervisor = isSupervisor;
        updateData.isFinance = isFinance;
        updateData.financeRole = isFinance ? financeRole : null;
        updateData.supervisorId = supervisorId;
      } else if (userRole === 'client') {
        updateData.clientOrganizationIds = clientOrganizationIds;
        updateData.projectIds = projectIds;
      }

      const response = await authenticatedFetch(`/api/admin/users/${userId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updateData)
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to update user');
      }

      showToast('User updated successfully!', 'success');

      // Wait a moment then redirect back to users list
      setTimeout(() => {
        router.push('/admin/users');
      }, 1500);
    } catch (err) {
      showToast(err.message || 'Failed to update user', 'danger');
      setSaving(false);
    }
  };

  if (authLoading || (user?.isAdmin && loading)) return <AdminLoading user={user} message="Loading user data..." />;
  if (!user?.isAdmin) return <AdminDenied user={user} />;

  if (!userData) {
    return (
      <AdminPage user={user}>
        <section className={styles.card}>
          <EmptyState
            icon="bi-person-x"
            title="User not found"
            text="The requested user could not be found."
            action={<Button onClick={() => router.push('/admin/users')}>Back to Users</Button>}
          />
        </section>
      </AdminPage>
    );
  }

  return (
    <AdminPage user={user}>
      <Toast toast={toast} onClose={hideToast} />

      <AdminHeader
        icon="bi-pencil-square"
        title="Edit User"
        description="Update user details, roles and permissions"
        backLabel="Back to Users"
        onBack={() => router.push('/admin/users')}
      />

      <Row className="g-3 align-items-start">
        <Col lg={4} xl={3}>
          <section className={`${styles.card} text-center mb-3`}>
            <Avatar person={userData} large />
            <h2 className="h5 fw-bold mt-3 mb-1">{userData.firstName} {userData.lastName}</h2>
            <p className="text-muted small mb-3">@{userData.username}</p>
            <div className={`${styles.pillRow} justify-content-center mb-3`}>
              <UserStatusPill status={userData.status} />
              {userRole && <UserTypePill type={userRole} />}
              {isAdmin && userRole === 'staff' && <Pill tone="solid">Admin</Pill>}
            </div>
            <div className="text-muted small text-break"><i className="bi bi-envelope me-2" aria-hidden="true" />{userData.email}</div>
          </section>
          <Notice title="About roles">
            <p className="mb-2"><strong>Staff</strong> always keep the staff label. Making someone an administrator adds the admin label; removing it takes only that label away.</p>
            <p className="mb-0"><strong>Clients</strong> have only the client label.</p>
          </Notice>
        </Col>

        <Col lg={8} xl={9}>
          <section className={styles.card}>
            <CardTitle icon="bi-person-lines-fill" title="User Details" />
              <Form onSubmit={handleSubmit}>
                <Row>
                  <Col md={6}>
                    <Form.Group className="mb-3">
                      <Form.Label>
                        First Name <span className="text-danger">*</span>
                      </Form.Label>
                      <Form.Control
                        type="text"
                        value={firstName}
                        onChange={(e) => setFirstName(e.target.value)}
                        disabled={saving}
                        required
                      />
                    </Form.Group>
                  </Col>
                  <Col md={6}>
                    <Form.Group className="mb-3">
                      <Form.Label>
                        Last Name <span className="text-danger">*</span>
                      </Form.Label>
                      <Form.Control
                        type="text"
                        value={lastName}
                        onChange={(e) => setLastName(e.target.value)}
                        disabled={saving}
                        required
                      />
                    </Form.Group>
                  </Col>
                </Row>

                <Form.Group className="mb-3">
                  <Form.Label>Other Names</Form.Label>
                  <Form.Control
                    type="text"
                    value={otherNames}
                    onChange={(e) => setOtherNames(e.target.value)}
                    disabled={saving}
                    placeholder="Middle names or other names"
                  />
                </Form.Group>

                <Row>
                  <Col md={6}>
                    <Form.Group className="mb-3">
                      <Form.Label>Status</Form.Label>
                      <Form.Select
                        value={status}
                        onChange={(e) => setStatus(e.target.value)}
                        disabled={saving}
                      >
                        <option value="active">Active</option>
                        <option value="inactive">Inactive</option>
                        <option value="invited">Invited</option>
                        <option value="suspended">Suspended</option>
                      </Form.Select>
                      <Form.Text className="text-muted">
                        Control user&apos;s account status
                      </Form.Text>
                    </Form.Group>
                  </Col>
                  <Col md={6}>
                    <Form.Group className="mb-3">
                      <Form.Label>Title</Form.Label>
                      <Form.Control
                        type="text"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        disabled={saving}
                        placeholder="e.g., Senior Developer, Project Manager"
                      />
                    </Form.Group>
                  </Col>
                </Row>

                {/* Staff-specific fields */}
                {userRole === 'staff' && (
                  <>
                    <Form.Group className="mb-3">
                      <Form.Label>Department</Form.Label>
                      <Form.Control
                        type="text"
                        value={department}
                        onChange={(e) => setDepartment(e.target.value)}
                        disabled={saving}
                        placeholder="e.g., Engineering, Finance, HR"
                      />
                    </Form.Group>

                    <div className={styles.formSection}>
                      <CardTitle icon="bi-shield-check" title="Roles & Permissions" description="What this person can do in the system" />
                      <div className={`${styles.tile} mb-3`}>
                        <Form.Group className="mb-0">
                          <Form.Check
                            type="checkbox"
                            id="is-admin"
                            label={
                              <span>
                                <i className="bi bi-shield-lock me-2"></i>
                                <strong>System Administrator</strong>
                              </span>
                            }
                            checked={isAdmin}
                            onChange={(e) => setIsAdmin(e.target.checked)}
                            disabled={saving}
                          />
                          <Form.Text className="text-muted d-block mt-2" style={{ marginLeft: '1.6rem' }}>
                            Administrators have full access to all system features.
                          </Form.Text>
                        </Form.Group>
                      </div>

                        <Row className="g-3">
                          <Col md={12}>
                            <Form.Group className="mb-3">
                              <Form.Label>Assign Supervisor</Form.Label>
                              <Form.Select
                                value={supervisorId}
                                onChange={(e) => setSupervisorId(e.target.value)}
                              >
                                <option value="">Select Supervisor</option>
                                {supervisors.map(supervisor => (
                                  <option key={supervisor.$id} value={supervisor.accountId}>
                                    {supervisor.firstName} {supervisor.lastName}
                                  </option>
                                ))}
                              </Form.Select>
                              <Form.Text className="text-muted">
                                Optional. Assign a supervisor to manage this user&apos;s timesheets and approvals.
                              </Form.Text>
                            </Form.Group>
                          </Col>
                          <Col md={6}>
                            <div className={styles.tile}>
                            <Form.Check
                              type="checkbox"
                              id="isSupervisor"
                              label={
                                <span>
                                  <strong>Supervisor</strong>
                                </span>
                              }
                              checked={isSupervisor}
                              onChange={(e) => setIsSupervisor(e.target.checked)}
                              disabled={saving}
                              className="mb-1"
                            />
                            <small className="text-muted d-block ps-4">Can view timesheets of supervised staff.</small>
                            </div>
                          </Col>
                          <Col md={6}>
                            <div className={styles.tile}>
                            <Form.Check
                              type="checkbox"
                              id="isFinance"
                              label={
                                <span>
                                  <strong>Finance</strong>
                                </span>
                              }
                              checked={isFinance}
                              onChange={(e) => {
                                setIsFinance(e.target.checked);
                                setFinanceRole(e.target.checked ? (financeRole || 'preparer') : null);
                              }}
                              disabled={saving}
                              className="mb-1"
                            />
                            <small className="text-muted d-block ps-4">Assign a controlled Finance Officer or Reviewer role.</small>
                            {isFinance && (
                              <div className="ps-4 pt-2">
                                <Form.Label className="small mb-1">Finance role</Form.Label>
                                <Form.Select
                                  value={financeRole || ''}
                                  onChange={(e) => setFinanceRole(e.target.value || null)}
                                  disabled={saving}
                                >
                                  <option value="">Choose a role</option>
                                  <option value="preparer">Finance Officer (creates and submits)</option>
                                  <option value="approver">Finance Reviewer (reviews and decides)</option>
                                </Form.Select>
                                <small className="text-muted d-block mt-1">Roles are organization-scoped and enforced by the Finance API.</small>
                              </div>
                            )}
                            </div>
                          </Col>
                        </Row>
                    </div>
                  </>
                )}

                {/* Client-specific fields */}
                {userRole === 'client' && (
                  <div className={styles.formSection}>
                    <CardTitle icon="bi-building" title="Client Access" description="The organizations and projects this user can see" />
                    <Form.Group className="mb-4">
                      <Form.Label>Client Organizations</Form.Label>
                      <div className={styles.pickList}>
                          {clientOrganizations.length === 0 ? (
                            <div className="text-center text-muted py-3">
                              <i className="bi bi-building" style={{ fontSize: '1.5rem', opacity: 0.3 }}></i>
                              <p className="mb-0 mt-2 small">No client organizations found</p>
                            </div>
                          ) : (
                            clientOrganizations.map(org => (
                              <Form.Check
                                key={org.$id}
                                type="checkbox"
                                id={`org-${org.$id}`}
                                label={
                                  <div>
                                    <div className="fw-medium">{org.name}</div>
                                  </div>
                                }
                                checked={clientOrganizationIds.includes(org.$id)}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setClientOrganizationIds([...clientOrganizationIds, org.$id]);
                                  } else {
                                    const newIds = clientOrganizationIds.filter(id => id !== org.$id);
                                    setClientOrganizationIds(newIds);
                                    // Deselect projects belonging to this org? 
                                    // Optional enhancement: Currently we keep projects selected but they won't show
                                  }
                                }}
                                disabled={saving}
                                className="mb-2"
                              />
                            ))
                          )}
                        </div>
                      <Form.Text className="text-muted">
                        Select organizations this user represents.
                      </Form.Text>
                    </Form.Group>

                    <Form.Group className="mb-3">
                      <Form.Label>Project Access</Form.Label>
                      <div className={styles.pickList}>
                          {clientOrganizationIds.length === 0 ? (
                            <div className="text-center text-muted py-4">
                              <i className="bi bi-arrow-up-circle" style={{ fontSize: '1.5rem', opacity: 0.3 }}></i>
                              <p className="mb-0 mt-2 small">Select a client organization above to view projects</p>
                            </div>
                          ) : (
                            <>
                              {projects
                                .filter(p => p.clientId && clientOrganizationIds.includes(p.clientId))
                                .length === 0 ? (
                                <div className="text-center text-muted py-3">
                                  <p className="mb-0 small">No projects found for selected organizations</p>
                                </div>
                              ) : (
                                projects
                                  .filter(p => p.clientId && clientOrganizationIds.includes(p.clientId))
                                  .map(project => (
                                    <Form.Check
                                      key={project.$id}
                                      type="checkbox"
                                      id={`proj-${project.$id}`}
                                      label={
                                        <div>
                                          <div className="fw-medium">{project.name}</div>
                                          <div className="d-flex gap-2 small text-muted">
                                            <span>{project.code}</span>
                                            <span>•</span>
                                            <span>{clientOrganizations.find(c => c.$id === project.clientId)?.name}</span>
                                          </div>
                                        </div>
                                      }
                                      checked={projectIds.includes(project.$id)}
                                      onChange={(e) => {
                                        if (e.target.checked) {
                                          setProjectIds([...projectIds, project.$id]);
                                        } else {
                                          setProjectIds(projectIds.filter(id => id !== project.$id));
                                        }
                                      }}
                                      disabled={saving}
                                      className="mb-3 pb-2 border-bottom"
                                    />
                                  ))
                              )
                              }
                            </>
                          )}
                        </div>
                      <Form.Text className="text-muted">
                        Select specific projects this user can access.
                      </Form.Text>
                    </Form.Group>
                  </div>
                )}

                <div className={styles.actions}>
                  <Button variant="secondary" onClick={() => router.push('/admin/users')} disabled={saving}>Cancel</Button>
                  <Button type="submit" disabled={saving || !firstName.trim() || !lastName.trim()}>
                    {saving ? <Spinner size="sm" animation="border" /> : <i className="bi bi-check-circle" aria-hidden="true" />}
                    {saving ? 'Saving Changes...' : 'Save Changes'}
                  </Button>
                </div>
              </Form>
          </section>
        </Col>
      </Row>
    </AdminPage>
  );
}
