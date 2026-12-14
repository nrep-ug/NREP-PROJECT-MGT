/**
 * Project Milestones API
 * POST: Create a new milestone (activity schedule)
 * GET: Fetch milestones for a specific project
 * DELETE: Delete a milestone (activity schedule)
 */

import { NextResponse } from 'next/server';
import { COLLECTIONS, adminDatabases, DB_ID, ID, Query } from '@/lib/appwriteAdmin';
import { verifyProjectAccess, verifyProjectMembership } from '@/lib/authHelpers';
import { getProjectDocPermissions } from '@/lib/rbac';
import { cleanAssignees, contributors, explainMissingColumn } from '@/lib/projectActivities';
import { syncItemStatus } from '@/lib/logframe/service';
import { authenticateRequest, forbidOtherOrganization, isStaffContext } from '@/lib/routeAuth';

const COL_MILESTONES = COLLECTIONS.MILESTONES;
const COL_PROJECTS = COLLECTIONS.PROJECTS;
const COL_TASKS = COLLECTIONS.TASKS;

export async function POST(request, { params }) {
  try {
    const { context, response: authError } = await authenticateRequest(request);
    if (authError) return authError;

    const { id: projectId } = await params;
    const body = await request.json();
    const {
      name,
      description,
      status,
      startDate,
      dueDate,
      actualDueDate,
      components,
      assignedTo,
    } = body;
    // The creator is always the authenticated caller.
    const createdBy = context.accountId;

    if (!projectId) {
      return NextResponse.json({ error: 'Project ID is required' }, { status: 400 });
    }

    if (!name) {
      return NextResponse.json({ error: 'Name is required' }, { status: 400 });
    }

    if (!isStaffContext(context)) {
      return NextResponse.json({ error: 'Forbidden: Only staff members can create milestones' }, { status: 403 });
    }

    // Get project details to set correct permissions
    const project = await adminDatabases.getDocument(DB_ID, COL_PROJECTS, projectId);
    const orgError = forbidOtherOrganization(context, project.organizationId);
    if (orgError) return orgError;

    // Verify user is a member of this project team (or an admin)
    if (!context.isAdmin) {
      const isMember = await verifyProjectMembership(createdBy, project.projectTeamId);
      if (!isMember) {
        return NextResponse.json({ error: 'Forbidden: You must be assigned to this project to create activity schedules' }, { status: 403 });
      }
    }
    
    const people = assignedTo?.length ? { assignedTo: cleanAssignees(assignedTo, await contributors(project)) } : {};

    // Generate RBAC permissions
    const permissions = getProjectDocPermissions(project.organizationId, project.projectTeamId);

    // Create the milestone
    const milestone = await adminDatabases.createDocument(
      DB_ID,
      COL_MILESTONES,
      ID.unique(),
      {
        projectId,
        name,
        description: description || null,
        status: status || 'open',
        startDate: startDate || null,
        dueDate: dueDate || null,
        actualDueDate: actualDueDate || null,
        components: components || [],
        ...people,
        createdBy,
      },
      permissions
    );

    return NextResponse.json({ success: true, milestone }, { status: 201 });
  } catch (cause) {
    const error = explainMissingColumn(cause);
    console.error('[API /projects/[id]/milestones POST]', error);
    return NextResponse.json(
      { error: error.message || 'Failed to create milestone' },
      { status: error.status || 500 }
    );
  }
}

export async function GET(request, { params }) {
  try {
    const { context, response: authError } = await authenticateRequest(request);
    if (authError) return authError;

    const { id: projectId } = await params;

    if (!projectId) {
      return NextResponse.json({ error: 'Project ID is required' }, { status: 400 });
    }

    if (!isStaffContext(context)) {
      return NextResponse.json({ error: 'Forbidden: Only staff members can view milestones' }, { status: 403 });
    }

    const project = await adminDatabases.getDocument(DB_ID, COL_PROJECTS, projectId);
    const orgError = forbidOtherOrganization(context, project.organizationId);
    if (orgError) return orgError;

    const milestonesResponse = await adminDatabases.listDocuments(
      DB_ID,
      COL_MILESTONES,
      [
        Query.equal('projectId', projectId),
        Query.orderAsc('startDate'),
        Query.limit(500)
      ]
    );

    return NextResponse.json({
      milestones: milestonesResponse.documents,
      total: milestonesResponse.total
    });
  } catch (error) {
    console.error('[API /projects/[id]/milestones GET]', error);
    return NextResponse.json(
      { error: error.message || 'Failed to fetch milestones' },
      { status: 500 }
    );
  }
}

/**
 * PUT /api/projects/[id]/milestones
 * Update a milestone; fields left out stay as they are. Allowed for system
 * admins, project managers and the creator. The people responsible may change
 * its status and completion date.
 */
export async function PUT(request, { params }) {
  try {
    const { context, response: authError } = await authenticateRequest(request);
    if (authError) return authError;

    const { id: projectId } = await params;
    const body = await request.json();
    const { milestoneId } = body;
    // The editor is always the authenticated caller.
    const updatedBy = context.accountId;

    if (!projectId || !milestoneId) {
      return NextResponse.json(
        { error: 'projectId and milestoneId are required' },
        { status: 400 }
      );
    }

    // Fetch the milestone to check ownership
    const milestone = await adminDatabases.getDocument(DB_ID, COL_MILESTONES, milestoneId);

    if (milestone.projectId !== projectId) {
      return NextResponse.json({ error: 'Milestone does not belong to this project' }, { status: 400 });
    }

    // Authorization: admin, project manager, or creator
    const project = await adminDatabases.getDocument(DB_ID, COL_PROJECTS, projectId);
    const orgError = forbidOtherOrganization(context, project.organizationId);
    if (orgError) return orgError;
    const isAdmin = context.isAdmin;
    const isProjectManager = isAdmin
      || await verifyProjectAccess(updatedBy, project.projectTeamId, ['owner', 'manager']);
    const isCreator = milestone.createdBy === updatedBy;

    const canEditAll = isAdmin || isProjectManager || isCreator;
    const isResponsible = (milestone.assignedTo || []).includes(updatedBy);

    if (!canEditAll && !isResponsible) {
      return NextResponse.json(
        { error: 'Forbidden: Only system admins, project managers, the creator or the people responsible can update this activity schedule' },
        { status: 403 }
      );
    }

    const updates = { updatedBy };
    const editable = canEditAll
      ? ['name', 'description', 'status', 'startDate', 'dueDate', 'actualDueDate', 'components']
      : ['status', 'actualDueDate'];
    for (const key of editable) {
      if (body[key] !== undefined) updates[key] = body[key] === '' ? null : body[key];
    }
    if (canEditAll && body.assignedTo !== undefined) {
      const current = milestone.assignedTo || [];
      const people = cleanAssignees(body.assignedTo, await contributors(project), current);
      if (people.length || current.length) updates.assignedTo = people;
    }

    // Update the milestone
    const updatedMilestone = await adminDatabases.updateDocument(
      DB_ID,
      COL_MILESTONES,
      milestoneId,
      updates
    );
    if (updates.status && updates.status !== milestone.status) await syncItemStatus(updatedMilestone, updatedBy);

    return NextResponse.json({ success: true, milestone: updatedMilestone });
  } catch (cause) {
    const error = explainMissingColumn(cause);
    console.error('[API /projects/[id]/milestones PUT]', error);
    return NextResponse.json(
      { error: error.message || 'Failed to update activity schedule' },
      { status: error.status || 500 }
    );
  }
}

/**
 * DELETE /api/projects/[id]/milestones?milestoneId=xxx&requesterId=xxx
 * Delete a milestone. Only allowed for: system admins, project managers, or the creator.
 * Will refuse if the milestone has linked tasks.
 */
export async function DELETE(request, { params }) {
  try {
    const { context, response: authError } = await authenticateRequest(request);
    if (authError) return authError;

    const { id: projectId } = await params;
    const { searchParams } = new URL(request.url);
    const milestoneId = searchParams.get('milestoneId');
    const requesterId = context.accountId;

    if (!projectId || !milestoneId) {
      return NextResponse.json(
        { error: 'projectId and milestoneId are required' },
        { status: 400 }
      );
    }

    // Fetch the milestone to check ownership
    const milestone = await adminDatabases.getDocument(DB_ID, COL_MILESTONES, milestoneId);

    if (milestone.projectId !== projectId) {
      return NextResponse.json({ error: 'Milestone does not belong to this project' }, { status: 400 });
    }

    // Authorization: admin, project manager, or creator
    const project = await adminDatabases.getDocument(DB_ID, COL_PROJECTS, projectId);
    const orgError = forbidOtherOrganization(context, project.organizationId);
    if (orgError) return orgError;
    const isAdmin = context.isAdmin;
    const isProjectManager = isAdmin
      || await verifyProjectAccess(requesterId, project.projectTeamId, ['owner', 'manager']);
    const isCreator = milestone.createdBy === requesterId;

    if (!isAdmin && !isProjectManager && !isCreator) {
      return NextResponse.json(
        { error: 'Forbidden: Only system admins, project managers, or the creator can delete this activity schedule' },
        { status: 403 }
      );
    }

    // Check for linked tasks — prevent deletion if any exist
    const linkedTasks = await adminDatabases.listDocuments(DB_ID, COL_TASKS, [
      Query.equal('milestoneId', milestoneId),
      Query.limit(1)
    ]);

    if (linkedTasks.total > 0) {
      return NextResponse.json(
        { error: 'Cannot delete this activity schedule because it has linked tasks. Please remove or reassign the tasks first.' },
        { status: 409 }
      );
    }

    // Delete the milestone
    await adminDatabases.deleteDocument(DB_ID, COL_MILESTONES, milestoneId);

    return NextResponse.json({ success: true, message: 'Activity schedule deleted successfully' });
  } catch (error) {
    console.error('[API /projects/[id]/milestones DELETE]', error);
    return NextResponse.json(
      { error: error.message || 'Failed to delete activity schedule' },
      { status: 500 }
    );
  }
}
