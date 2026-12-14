'use client';

import { authenticatedFetch } from '@/lib/apiClient';
import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { Form, Row, Col, Alert } from 'react-bootstrap';
import { useAuth } from '@/hooks/useAuth';
import { projectKeys, useProject, useProjectBudgets } from '@/hooks/useProjects';
import AppLayout from '@/components/AppLayout';
import { FormActions, FormHeader, FormSectionTitle, projectFormStyles } from '@/components/project/ProjectForm';
import LoadingSpinner from '@/components/LoadingSpinner';
import Toast, { useToast } from '@/components/Toast';

export default function EditProjectPage() {
  const params = useParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, loading: authLoading } = useAuth();
  const { data: project, isLoading: projectLoading, error: projectError } = useProject(params.id);
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const { toast, showToast, hideToast } = useToast();

  const [formData, setFormData] = useState({
    name: '',
    description: '',
    clientId: '',
    startDate: '',
    endDate: '',
    budgetAmount: '',
    budgetCurrency: 'USD',
    status: 'planned'
  });

  // Populate form once project data is loaded
  useEffect(() => {
    if (project) {
      setFormData((prev) => ({
        ...prev,
        name: project.name || '',
        description: project.description || '',
        clientId: project.clientId || '',
        startDate: project.startDate ? project.startDate.split('T')[0] : '',
        endDate: project.endDate ? project.endDate.split('T')[0] : '',
        budgetCurrency: project.budgetCurrency || 'USD',
        status: project.status || 'planned'
      }));
    }
  }, [project]);

  // The total comes from a private table, only for people who may see it.
  const { data: budgets } = useProjectBudgets(user);
  const total = budgets?.[params.id];
  const canSetBudget = total !== undefined;
  useEffect(() => {
    if (total !== undefined) setFormData((prev) => ({ ...prev, budgetAmount: total || '' }));
  }, [total]);

  // Load clients for the dropdown
  useEffect(() => {
    if (user) {
      loadClients();
    }
  }, [user]);

  const loadClients = async () => {
    try {
      setLoading(true);
      const response = await fetch(`/api/clients?organizationId=${user.organizationId}&requesterId=${user.authUser.$id}`);
      const data = await response.json();

      if (response.ok) {
        setClients(data.clients || []);
      } else {
        showToast('Failed to load clients', 'danger');
      }
    } catch (err) {
      console.error('Failed to load clients:', err);
      showToast('Failed to load clients', 'danger');
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!formData.name.trim()) {
      showToast('Project name is required', 'warning');
      return;
    }

    if (!formData.clientId) {
      showToast('Please select a client', 'warning');
      return;
    }

    setSubmitting(true);

    try {
      const response = await authenticatedFetch(`/api/projects/${params.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formData,
          budgetAmount: canSetBudget ? parseFloat(formData.budgetAmount) || 0 : undefined,
          requesterId: user.authUser.$id
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to update project');
      }

      showToast('Project updated successfully!', 'success');
      queryClient.setQueryData(projectKeys.detail(params.id), data.project);
      queryClient.invalidateQueries({ queryKey: projectKeys.lists() });
      queryClient.invalidateQueries({ queryKey: ['project-budgets'] });

      // Navigate back to the project detail page
      setTimeout(() => {
        router.push(`/projects/${params.id}`);
      }, 1000);
    } catch (err) {
      console.error('Failed to update project:', err);
      showToast(err.message || 'Failed to update project', 'danger');
      setSubmitting(false);
    }
  };

  if (authLoading || projectLoading || loading) {
    return (
      <AppLayout user={user}>
        <LoadingSpinner message="Loading project..." />
      </AppLayout>
    );
  }

  if (projectError || !project) {
    return (
      <AppLayout user={user}>
        <Alert variant="danger">
          <i className="bi bi-exclamation-triangle me-2"></i>
          {projectError?.message || 'Project not found'}
        </Alert>
      </AppLayout>
    );
  }

  // Authorization: only admins or project creator can edit
  const canEdit = user?.isAdmin || project.createdBy === user?.authUser?.$id;
  if (!canEdit) {
    return (
      <AppLayout user={user}>
        <Alert variant="danger">
          <i className="bi bi-shield-lock me-2"></i>
          <strong>Access Denied.</strong> Only administrators and the project creator can edit this project.
        </Alert>
        <button type="button" className={projectFormStyles.secondary} onClick={() => router.push(`/projects/${params.id}`)}>
          <i className="bi bi-arrow-left" aria-hidden="true" />Back to Project
        </button>
      </AppLayout>
    );
  }

  return (
    <AppLayout user={user}>
      <Toast toast={toast} onClose={hideToast} />

      <FormHeader icon="bi-pencil-square" title="Edit Project" code={project.code} subtitle={project.name} backLabel="Back to Project" onBack={() => router.push(`/projects/${params.id}`)} />

      <div className={projectFormStyles.card}>
          <Form onSubmit={handleSubmit}>
            {/* Basic Information Section */}
            <FormSectionTitle icon="bi-info-circle-fill">Basic Information</FormSectionTitle>

            <Row>
              <Col md={6}>
                <Form.Group className="mb-3">
                  <Form.Label>
                    Project Code
                  </Form.Label>
                  <Form.Control
                    type="text"
                    value={project.code}
                    disabled
                  />
                  <Form.Text className="text-muted small">
                    Project code cannot be changed
                  </Form.Text>
                </Form.Group>
              </Col>

              <Col md={6}>
                <Form.Group className="mb-3">
                  <Form.Label>
                    Project Name <span className="text-danger">*</span>
                  </Form.Label>
                  <Form.Control
                    type="text"
                    name="name"
                    value={formData.name}
                    onChange={handleChange}
                    placeholder="e.g., Website Redesign"
                    required
                    disabled={submitting}
                  />
                </Form.Group>
              </Col>
            </Row>

            <Form.Group className="mb-4">
              <Form.Label>Description</Form.Label>
              <Form.Control
                as="textarea"
                rows={7}
                name="description"
                value={formData.description}
                onChange={handleChange}
                placeholder="Enter project description..."
                disabled={submitting}
              />
            </Form.Group>

            {/* Client & Status Section */}
            <FormSectionTitle icon="bi-people-fill">Client &amp; Status</FormSectionTitle>

            <Row>
              <Col md={6}>
                <Form.Group className="mb-3">
                  <Form.Label>
                    Client <span className="text-danger">*</span>
                  </Form.Label>
                  <Form.Select
                    name="clientId"
                    value={formData.clientId}
                    onChange={handleChange}
                    required
                    disabled={submitting}
                  >
                    <option value="">Select a client...</option>
                    {clients.map((client) => (
                      <option key={client.$id} value={client.$id}>
                        {client.name} {client.companyName ? `(${client.companyName})` : ''}
                      </option>
                    ))}
                  </Form.Select>
                </Form.Group>
              </Col>

              <Col md={6}>
                <Form.Group className="mb-3">
                  <Form.Label>Status</Form.Label>
                  <Form.Select
                    name="status"
                    value={formData.status}
                    onChange={handleChange}
                    disabled={submitting}
                  >
                    <option value="planned">Planned</option>
                    <option value="active">Active</option>
                    <option value="on_hold">On Hold</option>
                    <option value="completed">Completed</option>
                    <option value="cancelled">Cancelled</option>
                  </Form.Select>
                </Form.Group>
              </Col>
            </Row>

            {/* Timeline & Budget Section */}
            <FormSectionTitle icon="bi-calendar-check-fill">Timeline &amp; Budget</FormSectionTitle>

            <Row>
              <Col md={4}>
                <Form.Group className="mb-3">
                  <Form.Label>
                    <i className="bi bi-calendar-event me-2"></i>
                    Start Date
                  </Form.Label>
                  <Form.Control
                    type="date"
                    name="startDate"
                    value={formData.startDate}
                    onChange={handleChange}
                    disabled={submitting}
                  />
                </Form.Group>
              </Col>

              <Col md={4}>
                <Form.Group className="mb-3">
                  <Form.Label>
                    <i className="bi bi-calendar-check me-2"></i>
                    End Date
                  </Form.Label>
                  <Form.Control
                    type="date"
                    name="endDate"
                    value={formData.endDate}
                    onChange={handleChange}
                    disabled={submitting}
                  />
                </Form.Group>
              </Col>

              {canSetBudget && <Col md={4}>
                <Form.Group className="mb-3">
                  <Form.Label>
                    <i className="bi bi-cash-stack me-2"></i>
                    Budget
                  </Form.Label>
                  <Row className="g-2">
                    <Col xs={7}>
                      <Form.Control
                        type="number"
                        name="budgetAmount"
                        value={formData.budgetAmount}
                        onChange={handleChange}
                        placeholder="0.00"
                        min="0"
                        step="0.01"
                        disabled={submitting}
                      />
                    </Col>
                    <Col xs={5}>
                      <Form.Select
                        name="budgetCurrency"
                        value={formData.budgetCurrency}
                        onChange={handleChange}
                        disabled={submitting}
                      >
                        <option value="USD">USD ($)</option>
                        <option value="GBP">GBP (£)</option>
                        <option value="EUR">EUR (€)</option>
                        <option value="UGX">UGX (Sh)</option>
                      </Form.Select>
                    </Col>
                  </Row>
                </Form.Group>
              </Col>}
            </Row>

            <FormActions onCancel={() => router.push(`/projects/${params.id}`)} submitting={submitting} submitLabel="Save Changes" submittingLabel="Saving changes…" />
          </Form>
      </div>
    </AppLayout>
  );
}
