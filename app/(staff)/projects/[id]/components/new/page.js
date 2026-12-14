'use client';

import { authenticatedFetch } from '@/lib/apiClient';
import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Form, Alert } from 'react-bootstrap';
import { useAuth } from '@/hooks/useAuth';
import { useProject, useProjectMembers } from '@/hooks/useProjects';
import AppLayout from '@/components/AppLayout';
import { FormActions, FormHeader, FormSectionTitle, projectFormStyles } from '@/components/project/ProjectForm';
import LoadingSpinner from '@/components/LoadingSpinner';
import Toast, { useToast } from '@/components/Toast';

export default function NewComponentPage() {
  const params = useParams();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { data: project, isLoading: projectLoading } = useProject(params.id);
  const { data: teamMembers = [] } = useProjectMembers(params.id, user?.authUser?.$id);
  const [submitting, setSubmitting] = useState(false);
  const { toast, showToast, hideToast } = useToast();

  const [formData, setFormData] = useState({
    name: '',
    description: '',
    leaderId: '',
  });

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!formData.name.trim()) {
      showToast('Component name is required', 'warning');
      return;
    }

    setSubmitting(true);

    try {
      const response = await authenticatedFetch('/api/components', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId: project.$id,
          organizationId: project.organizationId,
          projectTeamId: project.projectTeamId,
          requesterId: user.authUser.$id,
          ...formData,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to create component');
      }

      showToast('Component created successfully!', 'success');

      setTimeout(() => {
        router.push(`/projects/${params.id}?tab=components`);
      }, 1000);
    } catch (err) {
      console.error('Failed to create component:', err);
      showToast(err.message || 'Failed to create component', 'danger');
      setSubmitting(false);
    }
  };

  if (authLoading || projectLoading) {
    return (
      <AppLayout user={user}>
        <LoadingSpinner message="Loading..." />
      </AppLayout>
    );
  }

  if (!project) {
    return (
      <AppLayout user={user}>
        <Alert variant="danger">
          <i className="bi bi-exclamation-triangle me-2"></i>
          Project not found
        </Alert>
      </AppLayout>
    );
  }

  return (
    <AppLayout user={user}>
      <Toast toast={toast} onClose={hideToast} />

      <FormHeader icon="bi-boxes" title="Add Component" code={project.code} subtitle={project.name} backLabel="Back to Components" onBack={() => router.push(`/projects/${params.id}?tab=components`)} />

      <div className={projectFormStyles.card}>
          <Form onSubmit={handleSubmit}>
            {/* Component Details Section */}
            <FormSectionTitle icon="bi-box-seam">Component Details</FormSectionTitle>

            <Form.Group className="mb-3">
              <Form.Label>
                Name <span className="text-danger">*</span>
              </Form.Label>
              <Form.Control
                type="text"
                name="name"
                value={formData.name}
                onChange={handleChange}
                placeholder="e.g., Backend API"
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
                placeholder="Component description..."
                disabled={submitting}
              />
            </Form.Group>

            {/* Team Section */}
            <FormSectionTitle icon="bi-person-badge">Leadership</FormSectionTitle>

            <Form.Group className="mb-4">
              <Form.Label>Component Leader</Form.Label>
              <Form.Select
                name="leaderId"
                value={formData.leaderId}
                onChange={handleChange}
                disabled={submitting}
              >
                <option value="">No leader assigned</option>
                {teamMembers.map((member) => (
                  <option key={member.accountId} value={member.accountId}>
                    {member.firstName} {member.lastName} (@{member.username})
                  </option>
                ))}
              </Form.Select>
              <Form.Text className="text-muted small">
                Optional: Assign a team member as the component leader
              </Form.Text>
            </Form.Group>

            <FormActions onCancel={() => router.push(`/projects/${params.id}?tab=components`)} submitting={submitting} submitLabel="Create Component" submittingLabel="Creating…" submitIcon="bi-plus-circle" />
          </Form>
      </div>
    </AppLayout>
  );
}
