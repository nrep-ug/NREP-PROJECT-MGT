'use client';

import { authenticatedFetch } from '@/lib/apiClient';
import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Card, Form, Button, Row, Col, Alert } from 'react-bootstrap';
import { useAuth } from '@/hooks/useAuth';
import { databases, COLLECTIONS, DB_ID, Query } from '@/lib/appwriteClient';
import { useProjectComponents } from '@/hooks/useProjects';
import AppLayout from '@/components/AppLayout';
import { PeopleChecklist } from '@/components/activity/People';
import LoadingSpinner from '@/components/LoadingSpinner';
import Toast, { useToast } from '@/components/Toast';

export default function EditMilestonePage() {
  const params = useParams();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [project, setProject] = useState(null);
  const [milestone, setMilestone] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const { toast, showToast, hideToast } = useToast();

  const [formData, setFormData] = useState({
    name: '',
    description: '',
    status: 'open',
    startDate: '',
    dueDate: '',
    actualDueDate: '',
    components: [],
    assignedTo: []
  });

  // Fetch project components
  const { data: projectComponents = [] } = useProjectComponents(params.id);

  useEffect(() => {
    if (user && params.id && params.milestoneId) {
      loadData();
    }
  }, [user, params.id, params.milestoneId]);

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
          Query.limit(100)
        ]
      );
      setTasks(tasksResponse.documents);

      // Populate form
      setFormData({
        name: milestoneDoc.name || '',
        description: milestoneDoc.description || '',
        status: milestoneDoc.status || 'open',
        // Date fields need plain dates, not full timestamps.
        startDate: (milestoneDoc.startDate || '').slice(0, 10),
        dueDate: (milestoneDoc.dueDate || '').slice(0, 10),
        actualDueDate: (milestoneDoc.actualDueDate || '').slice(0, 10),
        components: milestoneDoc.components || [],
        assignedTo: milestoneDoc.assignedTo || []
      });
    } catch (err) {
      console.error('Failed to load data:', err);
      showToast('Failed to load Activity Schedule. You may not have permission to view it.', 'danger');
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const hasIncompleteTasks = () => {
    return tasks.some(task => task.status !== 'done');
  };

  const validateDates = () => {
    // Validate start date against project dates
    if (formData.startDate && project.startDate) {
      if (new Date(formData.startDate) < new Date(project.startDate)) {
        showToast('Activity Schedule start date cannot be before project start date', 'warning');
        return false;
      }
    }

    if (formData.startDate && project.endDate) {
      if (new Date(formData.startDate) > new Date(project.endDate)) {
        showToast('Activity Schedule start date cannot be after project end date', 'warning');
        return false;
      }
    }

    // Validate due date against project dates
    if (formData.dueDate && project.startDate) {
      if (new Date(formData.dueDate) < new Date(project.startDate)) {
        showToast('Activity Schedule due date cannot be before project start date', 'warning');
        return false;
      }
    }

    if (formData.dueDate && project.endDate) {
      if (new Date(formData.dueDate) > new Date(project.endDate)) {
        showToast('Activity Schedule due date cannot be after project end date', 'warning');
        return false;
      }
    }

    // Validate start date vs due date
    if (formData.startDate && formData.dueDate) {
      if (new Date(formData.startDate) > new Date(formData.dueDate)) {
        showToast('Activity Schedule start date cannot be after due date', 'warning');
        return false;
      }
    }

    return true;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!formData.name.trim()) {
      showToast('Activity Schedule name is required', 'warning');
      return;
    }

    if (!validateDates()) {
      return;
    }

    // Prevent closing Activity Schedule if there are incomplete tasks
    if (formData.status === 'closed' && hasIncompleteTasks()) {
      showToast('Cannot close Activity Schedule. There are still incomplete tasks linked to this Activity Schedule. Please complete or reassign all tasks first.', 'warning');
      return;
    }

    setSubmitting(true);

    try {
      const response = await authenticatedFetch(`/api/projects/${project.$id}/milestones`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          milestoneId: params.milestoneId,
          name: formData.name,
          description: formData.description || null,
          status: formData.status,
          startDate: formData.startDate || null,
          dueDate: formData.dueDate || null,
          actualDueDate: formData.actualDueDate || null,
          components: formData.components || [],
          assignedTo: formData.assignedTo,
          updatedBy: user.authUser.$id,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to update Activity Schedule');
      }

      showToast('Activity Schedule updated successfully!', 'success');

      setTimeout(() => {
        router.push(`/projects/${project.$id}?tab=milestones`);
      }, 1000);
    } catch (err) {
      console.error('Failed to update Activity Schedule:', err);
      showToast(err.message || 'Failed to update Activity Schedule', 'danger');
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm('Are you sure you want to delete this Activity Schedule? This action cannot be undone.')) {
      return;
    }

    try {
      const response = await authenticatedFetch(
        `/api/projects/${project.$id}/milestones?milestoneId=${params.milestoneId}&requesterId=${user.authUser.$id}`,
        { method: 'DELETE' }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to delete Activity Schedule');
      }

      showToast('Activity Schedule deleted successfully!', 'success');

      setTimeout(() => {
        window.location.href = `/projects/${project.$id}?tab=milestones`;
      }, 1000);
    } catch (err) {
      console.error('Failed to delete Activity Schedule:', err);
      showToast(err.message || 'Failed to delete Activity Schedule', 'danger');
    }
  };

  if (authLoading || loading) {
    return (
      <AppLayout user={user}>
        <LoadingSpinner message="Loading..." />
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

  return (
    <AppLayout user={user}>
      <Toast toast={toast} onClose={hideToast} />

      <div className="mb-4">
        <div className="d-flex justify-content-between align-items-center">
          <div>
            <h2>Edit Activity Schedule</h2>
            <p className="text-muted mb-0">
              Project: <strong>{project.name}</strong> ({project.code})
            </p>
          </div>
          <Button variant="outline-secondary" onClick={() => router.push(`/projects/${project.$id}?tab=milestones`)}>
            <i className="bi bi-arrow-left me-2"></i>
            Back to Project
          </Button>
        </div>
      </div>

      {project.startDate && project.endDate && (
        <Alert variant="info" className="mb-3">
          <i className="bi bi-info-circle me-2"></i>
          <strong>Project Timeline:</strong> {new Date(project.startDate).toLocaleDateString()} - {new Date(project.endDate).toLocaleDateString()}
          <br />
          <small>Activity Schedule dates must fall within this project timeline.</small>
        </Alert>
      )}

      <Card className="border-0 shadow-sm">
        <Card.Body>
          <Form onSubmit={handleSubmit}>
            <Form.Group className="mb-3">
              <Form.Label>
                Activity Schedule Name <span className="text-danger">*</span>
              </Form.Label>
              <Form.Control
                type="text"
                name="name"
                value={formData.name}
                onChange={handleChange}
                placeholder="e.g., Phase 1 Completion"
                required
                disabled={submitting}
              />
            </Form.Group>

            <Form.Group className="mb-3">
              <Form.Label>Description</Form.Label>
              <Form.Control
                as="textarea"
                rows={4}
                name="description"
                value={formData.description}
                onChange={handleChange}
                placeholder="Enter Activity Schedule description (optional)"
                disabled={submitting}
              />
            </Form.Group>

            <Row>
              <Col md={4}>
                <Form.Group className="mb-3">
                  <Form.Label>Status</Form.Label>
                  <Form.Select
                    name="status"
                    value={formData.status}
                    onChange={handleChange}
                    disabled={submitting}
                  >
                    <option value="open">Open</option>
                    <option value="reached">Reached</option>
                    <option value="closed" disabled={hasIncompleteTasks()}>
                      Closed{hasIncompleteTasks() ? ' (Complete all tasks first)' : ''}
                    </option>
                  </Form.Select>
                  {hasIncompleteTasks() && formData.status !== 'closed' && (
                    <Form.Text className="text-warning">
                      <i className="bi bi-exclamation-triangle me-1"></i>
                      Cannot close Activity Schedule while tasks are incomplete ({tasks.filter(t => t.status !== 'done').length} remaining)
                    </Form.Text>
                  )}
                </Form.Group>
              </Col>

              <Col md={4}>
                <Form.Group className="mb-3">
                  <Form.Label>Start Date</Form.Label>
                  <Form.Control
                    type="date"
                    name="startDate"
                    value={formData.startDate}
                    onChange={handleChange}
                    min={project.startDate || undefined}
                    max={project.endDate || undefined}
                    disabled={submitting}
                  />
                  {project.startDate && (
                    <Form.Text className="text-muted">
                      Must be after {new Date(project.startDate).toLocaleDateString()}
                    </Form.Text>
                  )}
                </Form.Group>
              </Col>

              <Col md={4}>
                <Form.Group className="mb-3">
                  <Form.Label>Due Date</Form.Label>
                  <Form.Control
                    type="date"
                    name="dueDate"
                    value={formData.dueDate}
                    onChange={handleChange}
                    min={formData.startDate || project.startDate || undefined}
                    max={project.endDate || undefined}
                    disabled={submitting}
                  />
                  {project.endDate && (
                    <Form.Text className="text-muted">
                      Must be before {new Date(project.endDate).toLocaleDateString()}
                    </Form.Text>
                  )}
                </Form.Group>
              </Col>
            </Row>

            <PeopleChecklist projectId={params.id} value={formData.assignedTo} onChange={(assignedTo) => setFormData(prev => ({ ...prev, assignedTo }))} disabled={submitting} />

            <Form.Group className="mb-3">
              <Form.Label>Actual Due Date</Form.Label>
              <Form.Control
                type="date"
                name="actualDueDate"
                value={formData.actualDueDate}
                onChange={handleChange}
                disabled={submitting}
              />
              <Form.Text className="text-muted">
                Only fill this if the Activity Schedule has been completed
              </Form.Text>
            </Form.Group>

            <Form.Group className="mb-3">
              <Form.Label>
                Related Components (Optional)
                <i className="bi bi-info-circle ms-2 text-muted" title="Select components this milestone is related to"></i>
              </Form.Label>
              <Form.Select
                multiple
                name="components"
                value={formData.components}
                onChange={(e) => {
                  const selected = Array.from(e.target.selectedOptions, option => option.value);
                  setFormData(prev => ({ ...prev, components: selected }));
                }}
                disabled={submitting}
                style={{ minHeight: '120px' }}
              >
                {projectComponents.length === 0 ? (
                  <option disabled>No components available</option>
                ) : (
                  projectComponents.map((component) => (
                    <option key={component.$id} value={component.$id}>
                      {component.name}
                    </option>
                  ))
                )}
              </Form.Select>
              <Form.Text className="text-muted">
                Hold Ctrl (Cmd on Mac) to select multiple components. Leave empty if not applicable.
              </Form.Text>
            </Form.Group>

            <div className="d-flex justify-content-between align-items-center mt-4">
              <Button
                variant="outline-danger"
                onClick={handleDelete}
                disabled={submitting}
              >
                <i className="bi bi-trash me-2"></i>
                Delete Activity Schedule
              </Button>

              <div className="d-flex gap-2">
                <Button
                  variant="outline-secondary"
                  onClick={() => router.push(`/projects/${project.$id}?tab=milestones`)}
                  disabled={submitting}
                >
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  type="submit"
                  disabled={submitting}
                >
                  {submitting ? (
                    <>
                      <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
                      Updating...
                    </>
                  ) : (
                    <>
                      <i className="bi bi-check-circle me-2"></i>
                      Update Activity Schedule
                    </>
                  )}
                </Button>
              </div>
            </div>
          </Form>
        </Card.Body>
      </Card>
    </AppLayout>
  );
}
