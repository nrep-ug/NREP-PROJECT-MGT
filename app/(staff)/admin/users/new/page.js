'use client';

import { useState, useEffect } from 'react';
import { Form, Button, Row, Col, InputGroup, Modal, Spinner } from 'react-bootstrap';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import { databases, Query, COLLECTIONS, DB_ID } from '@/lib/appwriteClient';
import Toast, { useToast } from '@/components/Toast';
import { authenticatedFetch } from '@/lib/apiClient';
import {
  AdminDenied, AdminHeader, AdminLoading, AdminModalHeader, AdminPage, CardTitle, Notice, Pill, adminStyles as styles,
} from '@/components/admin/AdminUI';

const USER_TYPES = [
  {
    value: 'staff',
    icon: 'bi-briefcase',
    title: 'Staff Member',
    text: 'Internal team members who work on projects, track time, and manage tasks.',
    points: ['Internal access', 'Timesheets and tasks', 'Team collaboration'],
  },
  {
    value: 'client',
    icon: 'bi-person-badge',
    title: 'Client User',
    text: 'External stakeholders who need to view project progress and approve items.',
    points: ['External access', 'View progress', 'Limited scope'],
  },
];

const SYSTEM_ROLES = [
  { value: 'staff', title: 'Regular Staff', text: 'Standard access to assigned projects and tasks.' },
  { value: 'admin', title: 'Administrator', text: 'Full system access and configuration.' },
];

export default function NewUserPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { toast, showToast, hideToast } = useToast();

  const [formData, setFormData] = useState({
    email: '',
    username: '',
    firstName: '',
    lastName: '',
    otherNames: '',
    role: 'staff',
    userType: 'staff', // staff or client
    title: '',
    department: '',
    clientOrganizationIds: [],
    projectIds: [],
    sendEmail: true,
    isSupervisor: false,
    isFinance: false,
    financeRole: null,
    supervisorId: ''
  });

  const [clientOrganizations, setClientOrganizations] = useState([]);
  const [projects, setProjects] = useState([]);
  const [supervisors, setSupervisors] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [validationErrors, setValidationErrors] = useState({});
  const [createdUser, setCreatedUser] = useState(null);
  const [showInstructionModal, setShowInstructionModal] = useState(true);

  // Load client organizations, projects, and supervisors on mount
  useEffect(() => {
    if (user?.isAdmin) {
      loadData();
    }
  }, [user]);

  const loadData = async () => {
    try {
      const requesterId = user?.accountId || user?.authUser?.$id;

      // Parallel data fetching
      const [orgsRes, projectsRes, supervisorsRes] = await Promise.all([
        authenticatedFetch('/api/admin/organizations?type=client'),
        authenticatedFetch(`/api/projects?organizationId=${user.organizationId}&requesterId=${requesterId}`),
        databases.listDocuments(
          DB_ID,
          COLLECTIONS.USERS,
          [
            Query.equal('isSupervisor', true),
            Query.orderAsc('firstName')
          ]
        )
      ]);

      if (orgsRes.ok) {
        const data = await orgsRes.json();
        setClientOrganizations(data.organizations || []);
      }

      if (projectsRes.ok) {
        const data = await projectsRes.json();
        setProjects(data.projects || []);
      }

      setSupervisors(supervisorsRes.documents || []);

    } catch (error) {
      console.error('Failed to load form data:', error);
      showToast('Failed to load some form data', 'warning');
    }
  };

  // Check if user is admin
  if (!authLoading && user && !user.isAdmin) {
    return <AdminDenied user={user} text="Only administrators can create user accounts." />;
  }

  // Validate form
  const validateForm = () => {
    const errors = {};

    // Email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!formData.email || !emailRegex.test(formData.email)) {
      errors.email = 'Valid email is required';
    }

    // Username validation (alphanumeric and underscores only)
    const usernameRegex = /^[a-zA-Z0-9_]{3,30}$/;
    if (!formData.username || !usernameRegex.test(formData.username)) {
      errors.username = 'Username must be 3-30 characters (letters, numbers, underscores only)';
    }

    // Name validations
    if (!formData.firstName || formData.firstName.trim().length < 2) {
      errors.firstName = 'First name must be at least 2 characters';
    }

    if (!formData.lastName || formData.lastName.trim().length < 2) {
      errors.lastName = 'Last name must be at least 2 characters';
    }

    setValidationErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    // Validate form
    if (!validateForm()) {
      showToast('Please fix the validation errors', 'warning');
      return;
    }

    if (formData.isFinance && !formData.financeRole) {
      showToast('Choose Finance Officer or Finance Reviewer.', 'warning');
      return;
    }

    setSubmitting(true);
    setCreatedUser(null);

    try {
      // Convert role to array matching Appwrite labels
      let roleArray = [];
      if (formData.userType === 'staff') {
        if (formData.role === 'admin') {
          roleArray = ['staff', 'admin'];
        } else {
          roleArray = ['staff'];
        }
      } else {
        roleArray = ['client'];
      }

      const response = await authenticatedFetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formData,
          role: roleArray, // Send as array
          organizationId: user.organizationId
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to create user');
      }

      setCreatedUser(data);
      showToast(`User ${data.user.username} created successfully!`, 'success');

      // Reset form
      setFormData({
        email: '',
        username: '',
        firstName: '',
        lastName: '',
        otherNames: '',
        role: 'staff',
        userType: 'staff',
        title: '',
        department: '',
        clientOrganizationIds: [],
        projectIds: [],
        sendEmail: true,
        isSupervisor: false,
        isFinance: false,
        supervisorId: ''
      });
      setValidationErrors({});

    } catch (error) {
      showToast(error.message, 'danger');
    } finally {
      setSubmitting(false);
    }
  };

  // Copy password to clipboard
  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text).then(() => {
      showToast('Password copied to clipboard!', 'success');
    }).catch(() => {
      showToast('Failed to copy password', 'danger');
    });
  };

  // Toggle selection for multi-select
  const toggleArrayItem = (array, item) => {
    if (array.includes(item)) {
      return array.filter(i => i !== item);
    } else {
      return [...array, item];
    }
  };

  if (authLoading) return <AdminLoading user={user} />;

  const isStaff = formData.userType === 'staff';
  const set = (changes) => setFormData({ ...formData, ...changes });
  const availableProjects = projects.filter((p) => formData.clientOrganizationIds.includes(p.clientId));

  return (
    <AdminPage user={user}>
      <Toast toast={toast} onClose={hideToast} />

      {/* User type choice */}
      <Modal
        show={showInstructionModal}
        onHide={() => setShowInstructionModal(false)}
        backdrop="static"
        centered
        size="lg"
        contentClassName={styles.scope}
      >
        <AdminModalHeader icon="bi-person-plus" title="Select User Type" />
        <Modal.Body className="p-4">
          <p className="text-muted">Choose the type of account to create.</p>
          <Row className="g-3">
            {USER_TYPES.map((type) => (
              <Col key={type.value} md={6}>
                <button
                  type="button"
                  className={styles.option}
                  data-selected={formData.userType === type.value}
                  onClick={() => {
                    set(type.value === 'staff'
                      ? { userType: 'staff', role: 'staff', clientOrganizationIds: [], projectIds: [] }
                      : { userType: 'client', role: 'client', department: '' });
                    setShowInstructionModal(false);
                  }}
                >
                  <span className={styles.headerIcon}><i className={`bi ${type.icon}`} aria-hidden="true" /></span>
                  <span className={styles.optionTitle}>{type.title}</span>
                  <span className="text-muted small">{type.text}</span>
                  <span className={styles.optionList}>
                    {type.points.map((point) => (
                      <span key={point} className="d-block"><i className="bi bi-check-circle-fill" aria-hidden="true" />{point}</span>
                    ))}
                  </span>
                </button>
              </Col>
            ))}
          </Row>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={() => router.push('/admin')}>Cancel</Button>
        </Modal.Footer>
      </Modal>

      <AdminHeader
        icon="bi-person-plus"
        title="Create New User"
        description="Add a new staff member or client to your system"
        backLabel="Back to Admin Dashboard"
        onBack={() => router.push('/admin')}
      />

      {createdUser && createdUser.temporaryPassword ? (
        <section className={styles.card}>
          <CardTitle
            icon="bi-check-lg"
            title="User created successfully"
            description="The account is ready to use"
            action={<Pill tone="success" icon="bi-check-circle">Created</Pill>}
          />
          <Row className="g-4">
            <Col md={6}>
              <dl className="mb-0">
                <div className={styles.detail}><dt>Name</dt><dd>{createdUser.user.name}</dd></div>
                <div className={styles.detail}><dt>Email</dt><dd>{createdUser.user.email}</dd></div>
                <div className={styles.detail}><dt>Username</dt><dd>@{createdUser.user.username}</dd></div>
                <div className={styles.detail}><dt>Role</dt><dd className="text-capitalize">{[].concat(createdUser.user.role || []).join(', ')}</dd></div>
              </dl>
            </Col>
            <Col md={6}>
              <Notice tone="warning" title="Copy this temporary password now">
                <p className="mb-2">It will not be shown again. Share it with the user securely.</p>
                <InputGroup>
                  <Form.Control
                    type="text"
                    aria-label="Temporary password"
                    value={createdUser.temporaryPassword}
                    readOnly
                    className="font-monospace fw-bold bg-white"
                  />
                  <Button onClick={() => copyToClipboard(createdUser.temporaryPassword)}>
                    <i className="bi bi-clipboard" aria-hidden="true" />Copy
                  </Button>
                </InputGroup>
              </Notice>
            </Col>
          </Row>
          <div className={styles.actions}>
            <Button variant="secondary" onClick={() => router.push('/admin')}>Back to Admin</Button>
            <Button onClick={() => setCreatedUser(null)}>
              <i className="bi bi-person-plus" aria-hidden="true" />Create Another User
            </Button>
          </div>
        </section>
      ) : (
        <Row className="g-3 align-items-start">
          <Col lg={8}>
            <section className={styles.card}>
              <CardTitle
                icon={isStaff ? 'bi-briefcase' : 'bi-person-badge'}
                title={isStaff ? 'Staff Account' : 'Client Account'}
                description={isStaff ? 'Fill in the details for the new staff member.' : 'Set up access for an external client user.'}
                action={<Button variant="secondary" size="sm" onClick={() => setShowInstructionModal(true)}>Change Type</Button>}
              />
              <Form onSubmit={handleSubmit}>
                <div className={styles.formSection}>
                  <CardTitle icon="bi-person" title="Personal Information" />
                  <Row className="g-3">
                    <Col md={6}>
                      <Form.Group controlId="firstName">
                        <Form.Label>First Name <span className="text-danger">*</span></Form.Label>
                        <Form.Control
                          type="text"
                          value={formData.firstName}
                          onChange={(e) => set({ firstName: e.target.value })}
                          required
                          placeholder="e.g. John"
                          isInvalid={!!validationErrors.firstName}
                        />
                        <Form.Control.Feedback type="invalid">{validationErrors.firstName}</Form.Control.Feedback>
                      </Form.Group>
                    </Col>
                    <Col md={6}>
                      <Form.Group controlId="lastName">
                        <Form.Label>Last Name <span className="text-danger">*</span></Form.Label>
                        <Form.Control
                          type="text"
                          value={formData.lastName}
                          onChange={(e) => set({ lastName: e.target.value })}
                          required
                          placeholder="e.g. Doe"
                          isInvalid={!!validationErrors.lastName}
                        />
                        <Form.Control.Feedback type="invalid">{validationErrors.lastName}</Form.Control.Feedback>
                      </Form.Group>
                    </Col>
                    <Col xs={12}>
                      <Form.Group controlId="otherNames">
                        <Form.Label>Other Names</Form.Label>
                        <Form.Control
                          type="text"
                          value={formData.otherNames}
                          onChange={(e) => set({ otherNames: e.target.value })}
                          placeholder="Middle names (optional)"
                        />
                      </Form.Group>
                    </Col>
                  </Row>
                </div>

                <div className={styles.formSection}>
                  <CardTitle icon="bi-shield-lock" title="Account Credentials" />
                  <Row className="g-3">
                    <Col md={6}>
                      <Form.Group controlId="email">
                        <Form.Label>Email Address <span className="text-danger">*</span></Form.Label>
                        <InputGroup>
                          <InputGroup.Text><i className="bi bi-envelope" aria-hidden="true" /></InputGroup.Text>
                          <Form.Control
                            type="email"
                            value={formData.email}
                            onChange={(e) => set({ email: e.target.value })}
                            required
                            placeholder="john@company.com"
                            isInvalid={!!validationErrors.email}
                          />
                        </InputGroup>
                        {validationErrors.email && <div className="text-danger small mt-1">{validationErrors.email}</div>}
                      </Form.Group>
                    </Col>
                    <Col md={6}>
                      <Form.Group controlId="username">
                        <Form.Label>Username <span className="text-danger">*</span></Form.Label>
                        <InputGroup>
                          <InputGroup.Text><i className="bi bi-at" aria-hidden="true" /></InputGroup.Text>
                          <Form.Control
                            type="text"
                            value={formData.username}
                            onChange={(e) => set({ username: e.target.value.toLowerCase() })}
                            required
                            placeholder="johndoe"
                            isInvalid={!!validationErrors.username}
                          />
                        </InputGroup>
                        {validationErrors.username
                          ? <div className="text-danger small mt-1">{validationErrors.username}</div>
                          : <Form.Text className="text-muted">3–30 letters, numbers or underscores</Form.Text>}
                      </Form.Group>
                    </Col>
                  </Row>
                </div>

                <div className={styles.formSection}>
                  <CardTitle icon="bi-award" title="Role & Permissions" />
                  <Row className="g-3">
                    <Col md={isStaff ? 6 : 12}>
                      <Form.Group controlId="title">
                        <Form.Label>Job Title</Form.Label>
                        <Form.Control
                          type="text"
                          value={formData.title}
                          onChange={(e) => set({ title: e.target.value })}
                          placeholder="e.g. Senior Developer"
                        />
                      </Form.Group>
                    </Col>
                    {isStaff && (
                      <>
                        <Col md={6}>
                          <Form.Group controlId="department">
                            <Form.Label>Department</Form.Label>
                            <Form.Control
                              type="text"
                              value={formData.department}
                              onChange={(e) => set({ department: e.target.value })}
                              placeholder="e.g. Engineering"
                            />
                          </Form.Group>
                        </Col>
                        <Col xs={12}><div className="form-label mb-0">System Role</div></Col>
                        {SYSTEM_ROLES.map((role) => (
                          <Col key={role.value} md={6}>
                            <label className={styles.option} data-selected={formData.role === role.value}>
                              <input
                                type="radio"
                                name="role"
                                className="form-check-input me-2"
                                checked={formData.role === role.value}
                                onChange={() => set({ role: role.value })}
                              />
                              <strong>{role.title}</strong>
                              <span className={styles.optionHint}>{role.text}</span>
                            </label>
                          </Col>
                        ))}
                        <Col xs={12}>
                          <Form.Group controlId="supervisorId">
                            <Form.Label>Assign Supervisor</Form.Label>
                            <Form.Select value={formData.supervisorId || ''} onChange={(e) => set({ supervisorId: e.target.value })}>
                              <option value="">Select Supervisor</option>
                              {supervisors.map((supervisor) => (
                                <option key={supervisor.$id} value={supervisor.accountId}>
                                  {supervisor.firstName} {supervisor.lastName}
                                </option>
                              ))}
                            </Form.Select>
                            <Form.Text className="text-muted">Optional. The supervisor manages this user&apos;s timesheets and approvals.</Form.Text>
                          </Form.Group>
                        </Col>
                        <Col xs={12}><div className="form-label mb-0">Additional Privileges</div></Col>
                        <Col md={6}>
                          <label className={styles.option} data-selected={formData.isSupervisor}>
                            <input
                              type="checkbox"
                              className="form-check-input me-2"
                              checked={formData.isSupervisor}
                              onChange={(e) => set({ isSupervisor: e.target.checked })}
                            />
                            <strong>Supervisor</strong>
                            <span className={styles.optionHint}>Can view timesheets of supervised staff.</span>
                          </label>
                        </Col>
                        <Col md={6}>
                          <label className={styles.option} data-selected={formData.isFinance}>
                            <input
                              type="checkbox"
                              className="form-check-input me-2"
                              checked={formData.isFinance}
                              onChange={(e) => set({
                                isFinance: e.target.checked,
                                financeRole: e.target.checked ? (formData.financeRole || 'preparer') : null,
                              })}
                            />
                            <strong>Finance</strong>
                            <span className={styles.optionHint}>Assign a controlled Finance Officer or Reviewer role.</span>
                          </label>
                        </Col>
                        {formData.isFinance && (
                          <Col xs={12}>
                            <Form.Group controlId="financeRole">
                              <Form.Label>Finance role</Form.Label>
                              <Form.Select value={formData.financeRole || ''} onChange={(e) => set({ financeRole: e.target.value || null })}>
                                <option value="">Choose a role</option>
                                <option value="preparer">Finance Officer (creates and submits)</option>
                                <option value="approver">Finance Reviewer (reviews and decides)</option>
                              </Form.Select>
                              <Form.Text className="text-muted">Finance roles apply to the whole organization.</Form.Text>
                            </Form.Group>
                          </Col>
                        )}
                      </>
                    )}
                  </Row>
                </div>

                {!isStaff && (
                  <div className={styles.formSection}>
                    <CardTitle icon="bi-building" title="Client Access" description="Clients only see the projects selected here" />
                    <Row className="g-3">
                      <Col md={6}>
                        <div className="d-flex justify-content-between align-items-center mb-2">
                          <span className="form-label mb-0">Organizations</span>
                          <Pill>{formData.clientOrganizationIds.length} selected</Pill>
                        </div>
                        <div className={styles.pickList}>
                          {clientOrganizations.length === 0
                            ? <div className={styles.pickEmpty}>No organizations available</div>
                            : clientOrganizations.map((client) => {
                              const selected = formData.clientOrganizationIds.includes(client.$id);
                              return (
                                <label key={client.$id} className={styles.pickItem} data-selected={selected}>
                                  <input
                                    type="checkbox"
                                    className="form-check-input"
                                    checked={selected}
                                    onChange={() => set({ clientOrganizationIds: toggleArrayItem(formData.clientOrganizationIds, client.$id) })}
                                  />
                                  <span>{client.name}</span>
                                </label>
                              );
                            })}
                        </div>
                      </Col>
                      <Col md={6}>
                        <div className="d-flex justify-content-between align-items-center mb-2">
                          <span className="form-label mb-0">Projects</span>
                          <Pill>{formData.projectIds.length} selected</Pill>
                        </div>
                        <div className={styles.pickList}>
                          {formData.clientOrganizationIds.length === 0
                            ? <div className={styles.pickEmpty}>Select an organization first to see its projects.</div>
                            : availableProjects.length === 0
                              ? <div className={styles.pickEmpty}>No projects found for the selected organizations</div>
                              : availableProjects.map((project) => {
                                const selected = formData.projectIds.includes(project.$id);
                                return (
                                  <label key={project.$id} className={styles.pickItem} data-selected={selected}>
                                    <input
                                      type="checkbox"
                                      className="form-check-input"
                                      checked={selected}
                                      onChange={() => set({ projectIds: toggleArrayItem(formData.projectIds, project.$id) })}
                                    />
                                    <span><span className={`${styles.code} d-block`}>{project.code}</span>{project.name}</span>
                                  </label>
                                );
                              })}
                        </div>
                      </Col>
                    </Row>
                  </div>
                )}

                <div className={styles.actions}>
                  <Button variant="secondary" onClick={() => router.push('/admin')} disabled={submitting}>Cancel</Button>
                  <Button type="submit" disabled={submitting}>
                    {submitting ? <Spinner size="sm" animation="border" /> : <i className="bi bi-person-plus" aria-hidden="true" />}
                    {submitting ? 'Creating User Account...' : 'Create User Account'}
                  </Button>
                </div>
              </Form>
            </section>
          </Col>

          <Col lg={4}>
            <Notice tone="warning" title="Temporary password" className="mb-3">
              A temporary password is generated when you create the account. You must share it with the user securely.
            </Notice>
            <section className={styles.card}>
              <CardTitle icon="bi-lightbulb" title="Quick Tips" />
              <div className={styles.faq}><h3>Usernames</h3><p>Must be unique, using only letters, numbers and underscores.</p></div>
              <div className={styles.faq}><h3>Staff</h3><p>Can be assigned to multiple projects and track time.</p></div>
              <div className={styles.faq}><h3>Clients</h3><p>Only see projects they are explicitly assigned to.</p></div>
            </section>
          </Col>
        </Row>
      )}
    </AdminPage>
  );
}
