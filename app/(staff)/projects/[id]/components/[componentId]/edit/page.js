'use client';

import { authenticatedFetch } from '@/lib/apiClient';
import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Form, Alert } from 'react-bootstrap';
import { useAuth } from '@/hooks/useAuth';
import { useProject, useProjectMembers } from '@/hooks/useProjects';
import { databases, COLLECTIONS, DB_ID } from '@/lib/appwriteClient';
import AppLayout from '@/components/AppLayout';
import { FormActions, FormHeader, FormSectionTitle, projectFormStyles } from '@/components/project/ProjectForm';
import LoadingSpinner from '@/components/LoadingSpinner';
import Toast, { useToast } from '@/components/Toast';

export default function EditComponentPage() {
  const params = useParams();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { data: project, isLoading: projectLoading } = useProject(params.id);
  const { data: teamMembers = [] } = useProjectMembers(params.id, user?.authUser?.$id);
  const [component, setComponent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const { toast, showToast, hideToast } = useToast();

  const [formData, setFormData] = useState({
    name: '',
    description: '',
    leaderId: '',
  });

  // Load component data
  useEffect(() => {
    if (user && params.componentId) {
      loadComponent();
    }
  }, [user, params.componentId]);

  const loadComponent = async () => {
    try {
      setLoading(true);
      const doc = await databases.getDocument(
        DB_ID,
        COLLECTIONS.PROJECT_COMPONENTS,
        params.componentId
      );
      setComponent(doc);
      setFormData({
        name: doc.name || '',
        description: doc.description || '',
        leaderId: doc.leaderId || '',
      });
    } catch (err) {
      console.error('Failed to load component:', err);
      showToast('Failed to load component', 'danger');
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
      showToast('Component name is required', 'warning');
      return;
    }

    setSubmitting(true);

    try {
      const response = await authenticatedFetch(`/api/components/${params.componentId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formData,
          requesterId: user.authUser.$id,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to update component');
      }

      showToast('Component updated successfully!', 'success');

      setTimeout(() => {
        router.push(`/projects/${params.id}/components/${params.componentId}`);
      }, 1000);
    } catch (err) {
      console.error('Failed to update component:', err);
      showToast(err.message || 'Failed to update component', 'danger');
      setSubmitting(false);
    }
  };

  if (authLoading || projectLoading || loading) {
    return (
      <AppLayout user={user}>
        <LoadingSpinner message="Loading component..." />
      </AppLayout>
    );
  }

  if (!project || !component) {
    return (
      <AppLayout user={user}>
        <Alert variant="danger">
          <i className="bi bi-exclamation-triangle me-2"></i>
          Component not found
        </Alert>
      </AppLayout>
    );
  }

  return (
    <AppLayout user={user}>
      <Toast toast={toast} onClose={hideToast} />

      <FormHeader icon="bi-pencil-square" title="Edit Component" code={project.code} subtitle={component.name} backLabel="Back to Component" onBack={() => router.push(`/projects/${params.id}/components/${params.componentId}`)} />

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

            <FormActions onCancel={() => router.push(`/projects/${params.id}/components/${params.componentId}`)} submitting={submitting} submitLabel="Save Changes" submittingLabel="Saving…" />
          </Form>
      </div>
    </AppLayout>
  );
}
