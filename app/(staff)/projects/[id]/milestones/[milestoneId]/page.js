'use client';

import { authenticatedFetch } from '@/lib/apiClient';
import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Button, Row, Col, Badge, Alert, Table, ProgressBar, Dropdown, Modal } from 'react-bootstrap';
import PageHeader from '@/components/ui/PageHeader';
import SectionCard from '@/components/ui/SectionCard';
import MetricCard from '@/components/ui/MetricCard';
import EmptyState from '@/components/ui/EmptyState';
import { useAuth } from '@/hooks/useAuth';
import { databases, COLLECTIONS, DB_ID, Query } from '@/lib/appwriteClient';
import { useProjectComponents } from '@/hooks/useProjects';
import AppLayout from '@/components/AppLayout';
import LoadingSpinner from '@/components/LoadingSpinner';
import Toast, { useToast } from '@/components/Toast';
import { formatDate } from '@/lib/date';
import { peopleText, usePeopleNames } from '@/components/activity/People';
import ActivityPeopleReached from '@/components/cleanCooking/ActivityPeopleReached';

export default function MilestoneDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [project, setProject] = useState(null);
  const [milestone, setMilestone] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const { toast, showToast, hideToast } = useToast();

  useEffect(() => {
    if (user && params.id && params.milestoneId) {
      loadData();
    }
  }, [user, params.id, params.milestoneId]);

  const peopleNames = usePeopleNames(params.id);

  // Fetch project components
  const { data: projectComponents = [] } = useProjectComponents(params.id);

  const loadData = async () => {
    try {
      setLoading(true);

      // Load project
      const projectDoc = await databases.getDocument(
        DB_ID,
        COLLECTIONS.PROJECTS,
        params.id
      );
      setProject(projectDoc);

      // Load milestone
      const milestoneDoc = await databases.getDocument(
        DB_ID,
        COLLECTIONS.MILESTONES,
        params.milestoneId
      );
      setMilestone(milestoneDoc);

      // Load tasks linked to this milestone
      const tasksResponse = await databases.listDocuments(
        DB_ID,
        COLLECTIONS.TASKS,
        [
          Query.equal('milestoneId', params.milestoneId),
          Query.orderDesc('$createdAt'),
          Query.limit(100)
        ]
      );
      setTasks(tasksResponse.documents);
    } catch (err) {
      console.error('Failed to load data:', err);
      showToast('Failed to load Activity Schedule. You may not have permission to view it.', 'danger');
    } finally {
      setLoading(false);
    }
  };

  const getStatusColor = (status) => {
    const colors = {
      open: 'primary',
      reached: 'success',
      closed: 'secondary'
    };
    return colors[status] || 'secondary';
  };

  const getTaskStatusColor = (status) => {
    const colors = {
      todo: 'secondary',
      in_progress: 'primary',
      blocked: 'danger',
      done: 'success'
    };
    return colors[status] || 'secondary';
  };

  const getPriorityColor = (priority) => {
    const colors = {
      low: 'secondary',
      medium: 'info',
      high: 'warning',
      critical: 'danger'
    };
    return colors[priority] || 'secondary';
  };

  const canEdit = () => {
    if (!user) return false;
    if (user.isAdmin) return true;
    // Creator can edit
    if (milestone?.createdBy === user.authUser.$id) return true;
    // So can the people who run the project
    const membership = project && user.teams?.find((t) => t.teamId === project.projectTeamId);
    return Boolean(membership?.roles?.some((r) => ['owner', 'manager'].includes(r)));
  };

  // The people responsible can update the status, not the rest.
  const canUpdateStatus = () => canEdit() || Boolean(milestone?.assignedTo?.includes(user?.authUser?.$id));

  const canDelete = () => {
    if (!user || !milestone) return false;
    // Admins can always delete
    if (user.isAdmin) return true;
    // Creator can delete
    if (milestone.createdBy === user.authUser.$id) return true;
    return false;
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      const response = await authenticatedFetch(
        `/api/projects/${project.$id}/milestones?milestoneId=${milestone.$id}&requesterId=${user.authUser.$id}`,
        { method: 'DELETE' }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to delete activity schedule');
      }

      showToast('Activity Schedule deleted successfully!', 'success');
      setShowDeleteModal(false);

      setTimeout(() => {
        window.location.href = `/projects/${project.$id}?tab=milestones`;
      }, 1000);
    } catch (err) {
      console.error('Failed to delete activity schedule:', err);
      showToast(err.message || 'Failed to delete activity schedule', 'danger');
    } finally {
      setDeleting(false);
    }
  };

  // Calculate Activity Schedule progress based on tasks
  const calculateProgress = () => {
    if (tasks.length === 0) return 0;
    const completedTasks = tasks.filter(t => t.status === 'done').length;
    return Math.round((completedTasks / tasks.length) * 100);
  };

  const getTaskStats = () => {
    return {
      total: tasks.length,
      todo: tasks.filter(t => t.status === 'todo').length,
      inProgress: tasks.filter(t => t.status === 'in_progress').length,
      blocked: tasks.filter(t => t.status === 'blocked').length,
      done: tasks.filter(t => t.status === 'done').length,
    };
  };

  const getTotalEstimatedHours = () => {
    return tasks.reduce((sum, task) => sum + (task.estimatedHours || 0), 0);
  };

  const hasIncompleteTasks = () => {
    return tasks.some(task => task.status !== 'done');
  };

  const getStatusIcon = (status) => {
    const icons = {
      open: 'bi-flag',
      reached: 'bi-flag-fill',
      closed: 'bi-archive'
    };
    return icons[status] || 'bi-flag';
  };

  const handleQuickStatusUpdate = async (newStatus) => {
    // Prevent closing Activity Schedule if there are incomplete tasks
    if (newStatus === 'closed' && hasIncompleteTasks()) {
      showToast('Cannot close Activity Schedule. There are still incomplete tasks linked to this Activity Schedule.', 'warning');
      return;
    }

    try {
      const response = await authenticatedFetch(`/api/projects/${project.$id}/milestones`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          milestoneId: params.milestoneId,
          status: newStatus,
          updatedBy: user.authUser.$id,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to update Activity Schedule status');
      }

      // Update local state
      setMilestone(prev => ({ ...prev, status: newStatus }));
      showToast('Activity Schedule status updated successfully!', 'success');

      // Reload data to ensure consistency
      setTimeout(() => {
        loadData();
      }, 500);
    } catch (err) {
      console.error('Failed to update Activity Schedule status:', err);
      showToast(err.message || 'Failed to update Activity Schedule status', 'danger');
    }
  };

  if (authLoading || loading) {
    return (
      <AppLayout user={user}>
        <LoadingSpinner message="Loading Activity Schedule..." />
      </AppLayout>
    );
  }

  if (!project || !milestone) {
    return (
      <AppLayout user={user}>
        <Alert variant="danger">
          <i className="bi bi-exclamation-triangle me-2"></i>
          Activity Schedule not found or you don&apos;t have permission to access it.
        </Alert>
      </AppLayout>
    );
  }

  const progress = calculateProgress();
  const stats = getTaskStats();
  const totalHours = getTotalEstimatedHours();

  return (
    <AppLayout user={user}>
      <Toast toast={toast} onClose={hideToast} />

      {/* Header: same layout as Finance and Clean Cooking. */}
      <Button
        variant="link"
        size="sm"
        className="px-0 mb-2 text-decoration-none"
        onClick={() => router.push(`/projects/${project.$id}?tab=milestones`)}
      >
        <i className="bi bi-arrow-left me-1"></i>
        {project.code ? `${project.code} · Activities` : 'Activities'}
      </Button>
      <PageHeader
        eyebrow={<>{milestone.logframeItemId ? `Activity ${milestone.activityCode} · from the logframe` : 'Activity'} <Badge bg={getStatusColor(milestone.status)} className="text-uppercase ms-1 align-middle">{milestone.status}</Badge></>}
        title={milestone.name}
        description={<>{project.name} · Responsible: <strong>{peopleText(peopleNames, milestone.assignedTo) || 'nobody yet'}</strong></>}
        actions={canUpdateStatus() ? (
          <>
            <Dropdown>
              <Dropdown.Toggle variant="secondary" size="sm">
                <i className="bi bi-arrow-repeat me-1"></i>
                Update status
              </Dropdown.Toggle>
              <Dropdown.Menu>
                <Dropdown.Item onClick={() => handleQuickStatusUpdate('open')} active={milestone.status === 'open'}>
                  <i className="bi bi-flag me-2"></i>Open
                </Dropdown.Item>
                <Dropdown.Item onClick={() => handleQuickStatusUpdate('reached')} active={milestone.status === 'reached'}>
                  <i className="bi bi-flag-fill text-success me-2"></i>Reached
                </Dropdown.Item>
                <Dropdown.Item onClick={() => handleQuickStatusUpdate('closed')} active={milestone.status === 'closed'} disabled={hasIncompleteTasks()}>
                  <i className="bi bi-archive me-2"></i>Closed
                  {hasIncompleteTasks() && <small className="d-block text-muted" style={{ fontSize: '0.7rem' }}>(Complete all tasks first)</small>}
                </Dropdown.Item>
              </Dropdown.Menu>
            </Dropdown>
            {canEdit() && (
              <Button variant="primary" size="sm" onClick={() => router.push(`/projects/${project.$id}/milestones/${milestone.$id}/edit`)}>
                <i className="bi bi-pencil me-1"></i>Edit
              </Button>
            )}
            {canDelete() && (
              <Button variant="outline-danger" size="sm" onClick={() => setShowDeleteModal(true)}>
                <i className="bi bi-trash me-1"></i>Delete
              </Button>
            )}
          </>
        ) : null}
      />

      {/* Task numbers */}
      <Row className="g-3 mb-4">
        <Col sm={6} xl={3}><MetricCard tone="teal" label="Tasks" value={stats.total} hint={stats.total ? `${progress}% done · ${totalHours} hours estimated` : 'No tasks yet'} icon="bi-list-task" /></Col>
        <Col sm={6} xl={3}><MetricCard tone="blue" label="In progress" value={stats.inProgress} icon="bi-arrow-clockwise" /></Col>
        <Col sm={6} xl={3}><MetricCard tone={stats.blocked ? 'red' : 'green'} label="Blocked" value={stats.blocked} icon="bi-x-octagon" /></Col>
        <Col sm={6} xl={3}><MetricCard tone="green" label="Completed" value={stats.done} hint={stats.total ? `${stats.done} of ${stats.total}` : undefined} icon="bi-check-circle" /></Col>
      </Row>

      {tasks.length > 0 && (
        <SectionCard className="mb-4">
          <div className="d-flex justify-content-between align-items-center mb-2">
            <span className="fw-semibold">Overall progress</span>
            <span className="fw-semibold">{progress}%</span>
          </div>
          <ProgressBar now={progress} variant={progress === 100 ? 'success' : 'primary'} style={{ height: '10px' }} />
        </SectionCard>
      )}

      <ActivityPeopleReached projectId={project.$id} activityId={milestone.$id} logframeCode={milestone.logframeItemId ? milestone.activityCode : null} />

      {/* Details and tasks: two halves, edges in line with the cards above. */}
      <Row className="g-4 mb-4">
        <Col lg={6} className="d-flex flex-column gap-4">
          <SectionCard title="Details">
            {milestone.description && (
              <div className="mb-3">
                <div className="small text-muted mb-1">Description</div>
                <p className="mb-0" style={{ whiteSpace: 'pre-wrap' }}>{milestone.description}</p>
              </div>
            )}
            <Row className="g-3">
              <Col sm={6}>
                <div className="small text-muted mb-1">Start date</div>
                {milestone.startDate ? <><i className="bi bi-calendar-event me-2"></i>{formatDate(milestone.startDate)}</> : <span className="text-muted fst-italic">Not set</span>}
              </Col>
              <Col sm={6}>
                <div className="small text-muted mb-1">Due date</div>
                {milestone.dueDate ? <><i className="bi bi-calendar-check me-2"></i>{formatDate(milestone.dueDate)}</> : <span className="text-muted fst-italic">Not set</span>}
              </Col>
              {milestone.actualDueDate && (
                <Col sm={6}>
                  <div className="small text-muted mb-1">Completed on</div>
                  <i className="bi bi-calendar-check-fill me-2 text-success"></i>{formatDate(milestone.actualDueDate)}
                </Col>
              )}
              <Col sm={6}>
                <div className="small text-muted mb-1">Last updated</div>
                {milestone.$updatedAt ? formatDate(milestone.$updatedAt) : 'Unknown'}
                <div className="small text-muted">Created {milestone.$createdAt ? formatDate(milestone.$createdAt) : 'unknown'}</div>
              </Col>
            </Row>
            {milestone.components && milestone.components.length > 0 && (
              <div className="mt-4 pt-3 border-top">
                <div className="small text-muted mb-2">Related components</div>
                <div className="d-flex flex-wrap gap-2">
                  {milestone.components.map((componentId) => {
                    const component = projectComponents.find((c) => c.$id === componentId);
                    return component ? (
                      <Button
                        key={componentId}
                        variant="secondary"
                        size="sm"
                        onClick={() => router.push(`/projects/${project.$id}/components/${component.$id}`)}
                      >
                        <i className="bi bi-box-seam me-1"></i>{component.name}<i className="bi bi-chevron-right ms-1 small"></i>
                      </Button>
                    ) : null;
                  })}
                </div>
              </div>
            )}
          </SectionCard>
        </Col>

        <Col lg={6}>
          <SectionCard
            title={`Tasks (${tasks.length})`}
            flush
            className="h-100"
            action={(
              <Button size="sm" variant="primary" onClick={() => router.push(`/projects/${project.$id}/tasks/new?${new URLSearchParams({ milestoneId: milestone.$id }).toString()}`)}>
                <i className="bi bi-plus-lg me-1"></i>Add task
              </Button>
            )}
          >
            {tasks.length === 0 ? (
              <EmptyState icon="bi-inbox" title="No tasks yet" text="Add tasks to track the work for this activity." />
            ) : (
              <div className="table-responsive">
                <Table hover className="mb-0">
                  <thead>
                    <tr>
                      <th>Task</th>
                      <th>Status</th>
                      <th>Priority</th>
                      <th>Due</th>
                      <th className="text-end">Hours</th>
                      <th className="text-end">People</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tasks.map((task) => (
                      <tr key={task.$id} style={{ cursor: 'pointer' }} onClick={() => router.push(`/projects/${project.$id}/tasks/${task.$id}`)}>
                        <td>
                          <strong>{task.title}</strong>
                          {task.description && <div className="small text-muted text-truncate" style={{ maxWidth: '300px' }}>{task.description}</div>}
                        </td>
                        <td><Badge bg={getTaskStatusColor(task.status)} className="text-uppercase" style={{ fontSize: '0.7rem' }}>{task.status.replace('_', ' ')}</Badge></td>
                        <td><Badge bg={getPriorityColor(task.priority)} style={{ fontSize: '0.7rem' }}>{task.priority}</Badge></td>
                        <td>{task.dueDate ? <small>{formatDate(task.dueDate)}</small> : <small className="text-muted">-</small>}</td>
                        <td className="text-end"><small>{task.estimatedHours || 0}h</small></td>
                        <td className="text-end">{task.assignedTo?.length ? <Badge bg="light" text="dark" pill>{task.assignedTo.length}</Badge> : <small className="text-muted">-</small>}</td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              </div>
            )}
          </SectionCard>
        </Col>
      </Row>

      {/* Delete Confirmation Modal */}
      <Modal show={showDeleteModal} onHide={() => setShowDeleteModal(false)}>
        <Modal.Header closeButton>
          <Modal.Title>Delete Activity Schedule</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <Alert variant="danger">
            <i className="bi bi-exclamation-triangle me-2"></i>
            Are you sure you want to delete this activity schedule? This action cannot be undone.
          </Alert>
          <p className="mb-1"><strong>Activity Schedule:</strong> {milestone?.name}</p>
          {tasks.length > 0 && (
            <Alert variant="warning" className="mt-3 mb-0">
              <i className="bi bi-info-circle me-2"></i>
              This activity schedule has <strong>{tasks.length}</strong> linked task(s). You must remove or reassign them before deleting.
            </Alert>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={() => setShowDeleteModal(false)} disabled={deleting}>
            Cancel
          </Button>
          <Button variant="danger" onClick={handleDelete} disabled={deleting || tasks.length > 0}>
            {deleting ? (
              <>
                <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
                Deleting...
              </>
            ) : (
              <>
                <i className="bi bi-trash me-2"></i>
                Delete Activity Schedule
              </>
            )}
          </Button>
        </Modal.Footer>
      </Modal>
    </AppLayout>
  );
}
