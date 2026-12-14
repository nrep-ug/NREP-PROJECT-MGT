'use client';

import { authenticatedFetch } from '@/lib/apiClient';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Form, Button, Row, Col, Alert } from 'react-bootstrap';
import { useAuth } from '@/hooks/useAuth';
import AppLayout from '@/components/AppLayout';
import { FormActions, FormHeader, FormSectionTitle, projectFormStyles } from '@/components/project/ProjectForm';
import LoadingSpinner from '@/components/LoadingSpinner';
import Toast, { useToast } from '@/components/Toast';

export default function NewProjectPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const { toast, showToast, hideToast } = useToast();

  const [formData, setFormData] = useState({
    code: '',
    name: '',
    description: '',
    clientId: '',
    startDate: '',
    endDate: '',
    budgetAmount: '',
    budgetCurrency: 'USD',
    status: 'planned'
  });

  const [components, setComponents] = useState([]);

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

  const addComponent = () => {
    setComponents([...components, { name: '', description: '' }]);
  };

  const removeComponent = (index) => {
    setComponents(components.filter((_, i) => i !== index));
  };

  const handleComponentChange = (index, field, value) => {
    const updatedComponents = [...components];
    updatedComponents[index][field] = value;
    setComponents(updatedComponents);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    // Validation
    if (!formData.code.trim()) {
      showToast('Project code is required', 'warning');
      return;
    }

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
      const response = await authenticatedFetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formData,
          budgetAmount: parseFloat(formData.budgetAmount) || 0,
          organizationId: user.organizationId,
          createdBy: user.authUser.$id,
          components: components.filter(c => c.name.trim()), // Only send components with names
          requesterId: user.authUser.$id
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to create project');
      }

      showToast('Project created successfully!', 'success');

      // Navigate to the newly created project
      setTimeout(() => {
        router.push(`/projects/${data.project.$id}`);
      }, 1000);
    } catch (err) {
      console.error('Failed to create project:', err);
      showToast(err.message || 'Failed to create project', 'danger');
      setSubmitting(false);
    }
  };

  if (authLoading || loading) {
    return (
      <AppLayout user={user}>
        <LoadingSpinner message="Loading..." />
      </AppLayout>
    );
  }

  // Check if user is admin
  if (!user?.isAdmin) {
    return (
      <AppLayout user={user}>
        <Alert variant="danger">
          <i className="bi bi-exclamation-triangle me-2"></i>
          Only administrators can create projects.
        </Alert>
      </AppLayout>
    );
  }

  return (
    <AppLayout user={user}>
      <Toast toast={toast} onClose={hideToast} />

      <FormHeader icon="bi-folder-plus" title="Create New Project" subtitle="Fill in the details to create a new project" backLabel="Back to Projects" onBack={() => router.push('/projects')} />

      <div className={projectFormStyles.card}>
          <Form onSubmit={handleSubmit}>
            {/* Basic Information Section */}
            <FormSectionTitle icon="bi-info-circle-fill">Basic Information</FormSectionTitle>

            <Row>
              <Col md={6}>
                <Form.Group className="mb-3">
                  <Form.Label>
                    Project Code <span className="text-danger">*</span>
                  </Form.Label>
                  <Form.Control
                    type="text"
                    name="code"
                    value={formData.code}
                    onChange={handleChange}
                    placeholder="e.g., PROJ-2025-001"
                    required
                    disabled={submitting}
                  />
                  <Form.Text className="text-muted small">
                    Unique identifier for the project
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

              <Col md={4}>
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
              </Col>
            </Row>

            {/* Project Components Section */}
            <FormSectionTitle icon="bi-boxes">Project Components (Optional)</FormSectionTitle>

            {components.length > 0 && (
              <div className="mb-3">
                {components.map((component, index) => (
                  <div key={index} className={projectFormStyles.repeatCard}>
                    <div className="d-flex justify-content-between align-items-center mb-2">
                      <span className="small fw-semibold text-muted">Component #{index + 1}</span>
                      <Button
                        variant="link"
                        size="sm"
                        className="text-danger p-0"
                        onClick={() => removeComponent(index)}
                        disabled={submitting}
                        style={{ fontSize: '0.9rem' }}
                      >
                        <i className="bi bi-trash me-1"></i>
                        Remove
                      </Button>
                    </div>
                    <Row>
                      <Col md={4}>
                        <Form.Group className="mb-2">
                          <Form.Label>Name</Form.Label>
                          <Form.Control
                            type="text"
                            value={component.name}
                            onChange={(e) => handleComponentChange(index, 'name', e.target.value)}
                            placeholder="e.g., Backend API"
                            disabled={submitting}
                          />
                        </Form.Group>
                      </Col>
                      <Col md={8}>
                        <Form.Group className="mb-2">
                          <Form.Label>Description</Form.Label>
                          <Form.Control
                            type="text"
                            value={component.description}
                            onChange={(e) => handleComponentChange(index, 'description', e.target.value)}
                            placeholder="Component description..."
                            disabled={submitting}
                          />
                        </Form.Group>
                      </Col>
                    </Row>
                  </div>
                ))}
              </div>
            )}

            <button type="button" className={projectFormStyles.dashed} onClick={addComponent} disabled={submitting}>
              <i className="bi bi-plus-circle" aria-hidden="true" />Add Component
            </button>

            <FormActions onCancel={() => router.push('/projects')} submitting={submitting} submitLabel="Create Project" submittingLabel="Creating project…" submitIcon="bi-folder-plus" />
          </Form>
      </div>
    </AppLayout>
  );
}
