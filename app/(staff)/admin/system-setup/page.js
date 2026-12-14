'use client';

import { useState, useEffect } from 'react';
import { Accordion, Button, Col, Form, Modal, Row, Spinner, Tab, Tabs } from 'react-bootstrap';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import MetricCard from '@/components/ui/MetricCard';
import Toast, { useToast } from '@/components/Toast';
import { authenticatedFetch } from '@/lib/apiClient';
import {
  AdminDenied, AdminHeader, AdminLoading, AdminModalHeader, AdminPage, CardTitle, Notice, Pill, adminStyles as styles,
} from '@/components/admin/AdminUI';

const STEPS = [
  { title: 'Setup Collections', text: 'Click "Setup Collections" to create all database structures with attributes and indexes.' },
  { title: 'Bootstrap Teams', text: 'After collections are ready, click "Bootstrap Teams" to create the initial team structure.' },
  { title: 'Create Users', text: 'Go to Admin → Create User to add team members.' },
  { title: 'Start Managing', text: 'Begin creating projects, assigning tasks, and tracking progress.' },
];

const FAQS = [
  { question: 'What does "Setup Collections" do?', answer: 'It creates all the database collections the system needs, with their fields and indexes. You can run it more than once: it only creates what is missing.' },
  { question: 'What does "Bootstrap Teams" do?', answer: 'It creates the first teams for your organization, including admin, staff, and client teams. Permissions and project assignments depend on them.' },
  { question: 'Can I run setup again after the system is initialized?', answer: 'Yes, but be cautious. Setup creates missing parts without affecting existing data. However, re-running the entire setup may reset certain configurations.' },
  { question: 'What should I do after setup is complete?', answer: "Go to the Admin Dashboard and create your first users. Then you can start creating projects, assigning tasks, and managing your team's work." },
];

const CREATED_ITEMS = [
  { icon: 'bi-database', title: 'Collections', text: 'Organizations, Users, Projects, Tasks, etc.' },
  { icon: 'bi-tag', title: 'Attributes', text: 'Fields for all data structures' },
  { icon: 'bi-key', title: 'Indexes', text: 'For faster searches and lists' },
  { icon: 'bi-shield-check', title: 'Document security', text: 'Permission-based access control' },
];

const TEAMS = [
  { icon: 'bi-shield-lock', title: 'Admin Team', text: 'Full system access' },
  { icon: 'bi-briefcase', title: 'Staff Team', text: 'Internal operations' },
  { icon: 'bi-person', title: 'Client Team', text: 'External access' },
];

function CollectionStatus({ collection }) {
  if (collection.status === 'exists' || collection.exists) return <Pill tone="success" icon="bi-check-circle">Exists</Pill>;
  if (collection.status === 'created') return <Pill tone="solid" icon="bi-plus-circle">Created</Pill>;
  if (collection.status === 'error') return <Pill tone="danger" icon="bi-x-circle">Error</Pill>;
  return <Pill tone="warning" icon="bi-dash-circle">Missing</Pill>;
}

const ITEM_TONE = { created: 'solid', exists: 'teal' };

function SchemaItems({ title, items }) {
  if (!items?.length) return null;
  return (
    <div className="mb-3">
      <h3 className="small text-muted fw-bold mb-2">{title} ({items.length})</h3>
      <div className={styles.pillRow}>
        {items.map((item) => <Pill key={item.key} tone={ITEM_TONE[item.status] || 'danger'}>{item.key} ({item.type})</Pill>)}
      </div>
    </div>
  );
}

export default function SystemSetupPage() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const { toast, showToast, hideToast } = useToast();

  const [systemState, setSystemState] = useState({
    isInitialized: false,
    collectionsExist: false,
    teamsExist: false,
    checking: true,
  });

  const [operations, setOperations] = useState({
    setupCollections: { loading: false, completed: false },
    bootstrapTeams: { loading: false, completed: false },
  });

  const [collectionDetails, setCollectionDetails] = useState([]);

  const [showResetModal, setShowResetModal] = useState(false);
  const [resetConfirmation, setResetConfirmation] = useState('');
  const [resetting, setResetting] = useState(false);

  const [showCollectionsModal, setShowCollectionsModal] = useState(false);
  const [showTeamsModal, setShowTeamsModal] = useState(false);

  const [activeTab, setActiveTab] = useState('overview');

  useEffect(() => {
    if (user?.isAdmin) {
      checkSystemState();
      fetchCollectionDetails();
    }
  }, [user]);

  // Check if system has been initialized
  const checkSystemState = async () => {
    try {
      setSystemState(prev => ({ ...prev, checking: true }));

      // Check collections status
      const collectionsResponse = await authenticatedFetch('/api/admin/check-collections');
      const collectionsData = await collectionsResponse.json();

      // Check teams status
      const teamsResponse = await authenticatedFetch('/api/admin/check-teams');
      const teamsData = await teamsResponse.json();

      const isInitialized = collectionsData.exist && teamsData.exist;

      setSystemState({
        isInitialized,
        collectionsExist: collectionsData.exist,
        teamsExist: teamsData.exist,
        checking: false,
      });
    } catch (err) {
      console.error('Failed to check system state:', err);
      showToast('Failed to check system state', 'danger');
      setSystemState(prev => ({ ...prev, checking: false }));
    }
  };

  // Fetch detailed collection status
  const fetchCollectionDetails = async () => {
    try {
      const response = await authenticatedFetch('/api/admin/setup-collections');
      if (response.ok) {
        const data = await response.json();
        setCollectionDetails(data.collections || []);
        return data;
      }
    } catch (err) {
      console.error('Failed to fetch collection details:', err);
    }
    return null;
  };

  // Confirm and setup database collections
  const confirmSetupCollections = () => {
    setShowCollectionsModal(true);
  };

  // Setup database collections
  const setupCollections = async () => {
    setShowCollectionsModal(false);
    setOperations(prev => ({
      ...prev,
      setupCollections: { loading: true, completed: false }
    }));

    try {
      const response = await authenticatedFetch('/api/admin/setup-collections', {
        method: 'POST',
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to setup collections');
      }

      const result = await response.json();

      // Save detailed results
      if (result.collections) {
        setCollectionDetails(result.collections);
      }

      setOperations(prev => ({
        ...prev,
        setupCollections: { loading: false, completed: true }
      }));

      const message = result.summary
        ? `✓ Setup completed! Created: ${result.summary.created} collections, ${result.summary.createdAttributes} attributes, ${result.summary.createdIndexes} indexes`
        : 'Database collections setup successfully!';

      showToast(message, result.success ? 'success' : 'warning');

      // Refresh system state
      setTimeout(() => {
        checkSystemState();
        fetchCollectionDetails();
      }, 1000);
    } catch (err) {
      setOperations(prev => ({
        ...prev,
        setupCollections: { loading: false, completed: false }
      }));
      showToast(err.message || 'Failed to setup collections', 'danger');
    }
  };

  // Confirm and bootstrap teams
  const confirmBootstrapTeams = () => {
    if (!user?.organizationId) {
      showToast('Organization ID not found', 'danger');
      return;
    }
    setShowTeamsModal(true);
  };

  // Bootstrap teams
  const bootstrapTeams = async () => {
    setShowTeamsModal(false);

    if (!user?.organizationId) {
      showToast('Organization ID not found', 'danger');
      return;
    }

    setOperations(prev => ({
      ...prev,
      bootstrapTeams: { loading: true, completed: false }
    }));

    try {
      const response = await authenticatedFetch('/api/admin/bootstrap-teams', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ organizationId: user.organizationId }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to bootstrap teams');
      }

      await response.json();

      setOperations(prev => ({
        ...prev,
        bootstrapTeams: { loading: false, completed: true }
      }));

      showToast('Teams bootstrapped successfully!', 'success');

      // Refresh system state
      setTimeout(() => checkSystemState(), 1000);
    } catch (err) {
      setOperations(prev => ({
        ...prev,
        bootstrapTeams: { loading: false, completed: false }
      }));
      showToast(err.message || 'Failed to bootstrap teams', 'danger');
    }
  };

  // Handle system reset
  const handleReset = async () => {
    if (resetConfirmation !== 'RESET SYSTEM') {
      showToast('Please type "RESET SYSTEM" to confirm', 'warning');
      return;
    }

    setResetting(true);

    try {
      await setupCollections();
      await bootstrapTeams();

      setShowResetModal(false);
      setResetConfirmation('');
      showToast('System has been reset and re-initialized', 'success');
    } catch (err) {
      showToast(err.message || 'Failed to reset system', 'danger');
    } finally {
      setResetting(false);
    }
  };

  if (loading || (user?.isAdmin && systemState.checking)) return <AdminLoading user={user} message="Loading system state..." />;
  if (!user?.isAdmin) return <AdminDenied user={user} text="Only administrators can open system setup." />;

  const existingCollections = collectionDetails.filter(c => c.exists || c.status === 'exists').length;
  const totalCollections = collectionDetails.length;
  const setupProgress = totalCollections > 0 ? (existingCollections / totalCollections) * 100 : 0;
  const settingUp = operations.setupCollections.loading;
  const bootstrapping = operations.bootstrapTeams.loading;

  return (
    <AdminPage user={user}>
      <Toast toast={toast} onClose={hideToast} />

      <AdminHeader
        icon="bi-gear"
        title="System Setup"
        description="Initialize and configure your project management system"
        backLabel="Back to Admin Dashboard"
        onBack={() => router.push('/admin')}
        actions={(
          <Button variant="secondary" onClick={() => { checkSystemState(); fetchCollectionDetails(); }}>
            <i className="bi bi-arrow-clockwise" aria-hidden="true" />Refresh Status
          </Button>
        )}
      />

      <Row className="g-3 mb-3">
        <Col md={4}>
          <MetricCard
            label="Overall status"
            value={systemState.isInitialized ? 'Initialized' : 'Not ready'}
            icon={systemState.isInitialized ? 'bi-check-circle' : 'bi-exclamation-triangle'}
            tone={systemState.isInitialized ? undefined : 'amber'}
          />
        </Col>
        <Col md={4}><MetricCard label="Collections" value={`${existingCollections} / ${totalCollections}`} icon="bi-database" /></Col>
        <Col md={4}>
          <MetricCard label="Teams" value={systemState.teamsExist ? 'Ready' : 'Pending'} icon="bi-people" tone={systemState.teamsExist ? undefined : 'amber'} />
        </Col>
      </Row>

      <section className={`${styles.card} mb-3`}>
        <div className="d-flex justify-content-between small fw-semibold mb-2">
          <span>Setup progress</span><span>{Math.round(setupProgress)}%</span>
        </div>
        <div className={styles.progress} role="progressbar" aria-label="Setup progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(setupProgress)}>
          <span style={{ width: `${setupProgress}%` }} />
        </div>
      </section>

      {systemState.isInitialized && (
        <Notice tone="warning" title="System already initialized" className="mb-4">
          <p className="mb-3">Your system is fully configured. Re-running setup operations will reset configurations and may affect existing data.</p>
          <Button variant="outline-danger" size="sm" onClick={() => setShowResetModal(true)}>
            <i className="bi bi-exclamation-octagon" aria-hidden="true" />Advanced: Reset System
          </Button>
        </Notice>
      )}

      <Tabs activeKey={activeTab} onSelect={(k) => setActiveTab(k)} className="mb-3">
        <Tab eventKey="overview" title={<><i className="bi bi-grid-3x3-gap me-2" aria-hidden="true" />Overview</>}>
          <Row className="g-3 mb-3">
            <Col lg={6}>
              <section className={`${styles.card} h-100`}>
                <CardTitle
                  icon="bi-database"
                  title="Database Collections"
                  action={operations.setupCollections.completed
                    ? <Pill tone="success" icon="bi-check-circle">Completed</Pill>
                    : <Pill>{existingCollections} of {totalCollections}</Pill>}
                />
                <p className="text-muted small">Creates all the database collections the system needs, with their fields and indexes.</p>
                <div className="d-flex flex-wrap gap-2">
                  <Button variant={systemState.collectionsExist ? 'secondary' : 'primary'} onClick={confirmSetupCollections} disabled={settingUp}>
                    {settingUp ? <Spinner size="sm" animation="border" /> : <i className="bi bi-play-circle" aria-hidden="true" />}
                    {settingUp ? 'Setting up collections...' : systemState.collectionsExist ? 'Re-run Setup' : 'Setup Collections'}
                  </Button>
                  <Button variant="secondary" onClick={() => setActiveTab('collections')}>
                    <i className="bi bi-list-check" aria-hidden="true" />View Detailed Status
                  </Button>
                </div>
              </section>
            </Col>
            <Col lg={6}>
              <section className={`${styles.card} h-100`}>
                <CardTitle
                  icon="bi-people"
                  title="Team Structure"
                  action={operations.bootstrapTeams.completed
                    ? <Pill tone="success" icon="bi-check-circle">Completed</Pill>
                    : systemState.teamsExist
                      ? <Pill tone="success" icon="bi-check-circle">Configured</Pill>
                      : <Pill tone="neutral" icon="bi-dash-circle">Not configured</Pill>}
                />
                <p className="text-muted small">Creates the first teams and roles for your organization, which projects and permissions depend on.</p>
                <Button
                  variant={systemState.teamsExist ? 'secondary' : 'primary'}
                  onClick={confirmBootstrapTeams}
                  disabled={bootstrapping || !user?.organizationId}
                >
                  {bootstrapping ? <Spinner size="sm" animation="border" /> : <i className="bi bi-play-circle" aria-hidden="true" />}
                  {bootstrapping ? 'Bootstrapping teams...' : systemState.teamsExist ? 'Re-run Bootstrap' : 'Bootstrap Teams'}
                </Button>
              </section>
            </Col>
          </Row>

          <section className={styles.card}>
            <CardTitle icon="bi-lightbulb" title="Quick Start Guide" description="Follow these steps to get your system up and running" />
            <Row className="g-4">
              {STEPS.map((step, index) => (
                <Col key={step.title} md={6}>
                  <div className={styles.step}>
                    <span className={styles.stepNumber}>{index + 1}</span>
                    <div><h3>{step.title}</h3><p>{step.text}</p></div>
                  </div>
                </Col>
              ))}
            </Row>
          </section>
        </Tab>

        <Tab eventKey="collections" title={<><i className="bi bi-database me-2" aria-hidden="true" />Collections ({existingCollections}/{totalCollections})</>}>
          <section className={`${styles.card} ${styles.cardFlush}`}>
            <CardTitle
              icon="bi-database"
              title="Database Collections Status"
              description={`All ${totalCollections} collections and their configuration`}
              action={(
                <Button size="sm" onClick={confirmSetupCollections} disabled={settingUp}>
                  {settingUp ? <Spinner size="sm" animation="border" /> : <i className="bi bi-play-circle" aria-hidden="true" />}
                  {settingUp ? 'Setting up...' : systemState.collectionsExist ? 'Re-run Setup' : 'Run Setup'}
                </Button>
              )}
            />
            {collectionDetails.length === 0 ? (
              <div className="text-center py-5 text-primary">
                <Spinner animation="border" />
                <p className="mt-2 text-muted">Loading collection details...</p>
              </div>
            ) : (
              <Accordion flush>
                {collectionDetails.map((col, index) => (
                  <Accordion.Item eventKey={String(index)} key={col.id}>
                    <Accordion.Header>
                      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 w-100 me-3">
                        <div>
                          <div className="fw-semibold">{col.name}</div>
                          <span className={styles.code}>{col.id}</span>
                        </div>
                        <div className={styles.pillRow}>
                          {col.attributes?.length > 0 && <Pill tone="neutral" icon="bi-tag">{col.attributes.length} {col.attributes.length === 1 ? 'field' : 'fields'}</Pill>}
                          {col.indexes?.length > 0 && <Pill tone="neutral" icon="bi-key">{col.indexes.length} {col.indexes.length === 1 ? 'index' : 'indexes'}</Pill>}
                          <CollectionStatus collection={col} />
                        </div>
                      </div>
                    </Accordion.Header>
                    <Accordion.Body>
                      <SchemaItems title="Fields" items={col.attributes} />
                      <SchemaItems title="Indexes" items={col.indexes} />
                    </Accordion.Body>
                  </Accordion.Item>
                ))}
              </Accordion>
            )}
          </section>
        </Tab>

        <Tab eventKey="help" title={<><i className="bi bi-question-circle me-2" aria-hidden="true" />Help</>}>
          <Row className="g-3 align-items-start">
            <Col lg={8}>
              <section className={styles.card}>
                <CardTitle icon="bi-question-circle" title="Frequently Asked Questions" description="Common questions about system setup" />
                {FAQS.map((faq) => <div key={faq.question} className={styles.faq}><h3>{faq.question}</h3><p>{faq.answer}</p></div>)}
              </section>
            </Col>
            <Col lg={4}>
              <Notice title="Need help?" className="mb-3">
                If something goes wrong during setup, or you have questions about the configuration, contact your system administrator.
              </Notice>
              <Notice tone="warning" title="Important notes">
                <ul className="mb-0 ps-3">
                  <li><strong>Backup:</strong> always back up your data before running setup again</li>
                  <li><strong>Permissions:</strong> setup needs administrator access</li>
                  <li><strong>Duration:</strong> collection setup may take a few minutes</li>
                </ul>
              </Notice>
            </Col>
          </Row>
        </Tab>
      </Tabs>

      {/* Collections setup confirmation */}
      <Modal show={showCollectionsModal} onHide={() => setShowCollectionsModal(false)} centered size="lg" contentClassName={styles.scope}>
        <AdminModalHeader icon="bi-database" title={systemState.collectionsExist ? 'Re-run Collections Setup' : 'Setup Database Collections'} />
        <Modal.Body className="p-4">
          <Notice
            tone={systemState.collectionsExist ? 'warning' : 'info'}
            title={systemState.collectionsExist ? 'Collections already exist' : 'Initial setup'}
            className="mb-4"
          >
            {systemState.collectionsExist
              ? 'This operation will check all collections and create any missing components (attributes and indexes). Existing data will not be affected, but this may take a few minutes.'
              : 'This will create all database collections with their schemas, attributes, and indexes. This is a safe operation and required for system functionality.'}
          </Notice>
          <h3 className="h6 fw-bold mb-3">What will be created</h3>
          <Row className="g-2">
            {CREATED_ITEMS.map((item) => (
              <Col key={item.title} md={6}>
                <div className={styles.tile}><i className={`bi ${item.icon} me-2`} aria-hidden="true" /><strong>{item.title}</strong><p>{item.text}</p></div>
              </Col>
            ))}
          </Row>
          <p className="text-muted small mt-3 mb-0"><i className="bi bi-clock me-2" aria-hidden="true" />Takes about 2–3 minutes, depending on your connection.</p>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={() => setShowCollectionsModal(false)}>Cancel</Button>
          <Button onClick={setupCollections} disabled={settingUp}>
            <i className="bi bi-play-circle" aria-hidden="true" />{systemState.collectionsExist ? 'Re-run Setup' : 'Start Setup'}
          </Button>
        </Modal.Footer>
      </Modal>

      {/* Teams bootstrap confirmation */}
      <Modal show={showTeamsModal} onHide={() => setShowTeamsModal(false)} centered size="lg" contentClassName={styles.scope}>
        <AdminModalHeader icon="bi-people" title={systemState.teamsExist ? 'Re-run Teams Bootstrap' : 'Bootstrap Team Structure'} />
        <Modal.Body className="p-4">
          <Notice
            tone={systemState.teamsExist ? 'warning' : 'info'}
            title={systemState.teamsExist ? 'Teams already configured' : 'Initial bootstrap'}
            className="mb-4"
          >
            {systemState.teamsExist
              ? 'Re-running this operation will check existing teams and create any missing ones. This may affect team permissions and memberships.'
              : 'This will create the initial team structure for your organization, which is essential for managing user permissions and project access.'}
          </Notice>
          <h3 className="h6 fw-bold mb-3">Teams to be created</h3>
          <Row className="g-2">
            {TEAMS.map((team) => (
              <Col key={team.title} md={4}>
                <div className={styles.tile}><i className={`bi ${team.icon} me-2`} aria-hidden="true" /><strong>{team.title}</strong><p>{team.text}</p></div>
              </Col>
            ))}
          </Row>
          <p className="text-muted small mt-3 mb-0"><i className="bi bi-info-circle me-2" aria-hidden="true" />Teams are required before you can create users and assign permissions.</p>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={() => setShowTeamsModal(false)}>Cancel</Button>
          <Button onClick={bootstrapTeams} disabled={bootstrapping}>
            <i className="bi bi-play-circle" aria-hidden="true" />{systemState.teamsExist ? 'Re-run Bootstrap' : 'Start Bootstrap'}
          </Button>
        </Modal.Footer>
      </Modal>

      {/* Reset confirmation */}
      <Modal show={showResetModal} onHide={() => setShowResetModal(false)} centered size="lg" contentClassName={styles.scope}>
        <AdminModalHeader icon="bi-exclamation-octagon" title="Reset System" tone="danger" />
        <Modal.Body className="p-4">
          <Notice tone="danger" title="This action cannot be undone" className="mb-4">
            <p className="mb-2">Resetting the system will <strong>permanently delete ALL existing data</strong> including:</p>
            <ul className="mb-0">
              <li>All projects, tasks, and milestones</li>
              <li>All users (except system administrators)</li>
              <li>All documents and embeds</li>
              <li>All timesheets and time entries</li>
              <li>All teams and team memberships</li>
            </ul>
          </Notice>
          <Form.Group controlId="resetConfirmation">
            <Form.Label>Type <code>RESET SYSTEM</code> to confirm</Form.Label>
            <Form.Control
              type="text"
              value={resetConfirmation}
              onChange={(e) => setResetConfirmation(e.target.value)}
              placeholder="RESET SYSTEM"
              className="font-monospace"
            />
          </Form.Group>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={() => { setShowResetModal(false); setResetConfirmation(''); }}>Cancel</Button>
          <Button variant="danger" onClick={handleReset} disabled={resetConfirmation !== 'RESET SYSTEM' || resetting}>
            {resetting ? <Spinner size="sm" animation="border" /> : <i className="bi bi-exclamation-octagon" aria-hidden="true" />}
            {resetting ? 'Resetting...' : 'Reset System'}
          </Button>
        </Modal.Footer>
      </Modal>
    </AdminPage>
  );
}
