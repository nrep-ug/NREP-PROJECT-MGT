'use client';

/** The people responsible for an activity: a tick list for forms, and their names. */
import { useMemo } from 'react';
import { Form } from 'react-bootstrap';
import { useAuth } from '@/hooks/useAuth';
import { useProjectMembers } from '@/hooks/useProjects';

const nameOf = (m) => `${m.firstName || ''} ${m.lastName || ''}`.replace(/\s+/g, ' ').trim() || m.email || 'Unnamed';
const takesPart = (m) => (m.projectRoles || []).some((r) => !['client_rep', 'viewer'].includes(r));

function useTeam(projectId) {
  const { user } = useAuth();
  return useProjectMembers(projectId, user?.authUser?.$id);
}

export function PeopleChecklist({ projectId, value, onChange, disabled }) {
  const { data: members = [], isLoading } = useTeam(projectId);
  const team = members.filter(takesPart).sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
  const toggle = (id) => onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id]);
  return (
    <fieldset className="mb-3">
      <legend className="form-label fs-6 mb-1">Responsible people</legend>
      {isLoading ? <div className="small text-muted">Loading the team…</div>
        : team.length === 0 ? <div className="small text-muted">Nobody is on this project’s team yet. Add people in the project’s Team tab.</div>
          : (
            <div className="row row-cols-1 row-cols-sm-2 row-cols-lg-3 g-1">
              {team.map((m) => (
                <div className="col" key={m.accountId}>
                  <Form.Check id={`person-${m.accountId}`} label={nameOf(m)} checked={value.includes(m.accountId)} onChange={() => toggle(m.accountId)} disabled={disabled} />
                </div>
              ))}
            </div>
          )}
      <Form.Text>They see this activity on their dashboard and can update its status.</Form.Text>
    </fieldset>
  );
}

/** accountId → name for a project's team. */
export function usePeopleNames(projectId) {
  const { data } = useTeam(projectId);
  return useMemo(() => Object.fromEntries((data || []).map((m) => [m.accountId, nameOf(m)])), [data]);
}

/** "Ann Example, Ben Example", or empty when nobody is responsible yet. */
export const peopleText = (names, ids) => (ids || []).map((id) => names[id] || 'Former member').join(', ');
