'use client';

/**
 * Team tab: which Clean Cooking sections each team member may open.
 * Everyone sees the Clean Cooking dashboard (totals only); a tick opens that
 * section for the person and lets them work in it. Admins and the project's
 * owner, manager or lead see every section through their role.
 */
import { useState } from 'react';
import { Alert, Button, Form, Spinner, Table } from 'react-bootstrap';
import SectionCard from '@/components/ui/SectionCard';
import { useCleanCookingMutation, useSectionAccess } from '@/hooks/useCleanCooking';
import { SECTION_KEYS, SECTION_LABELS } from '@/lib/cleanCooking/sectionAccess';
import styles from './CleanCooking.module.css';

function MemberRow({ member, sectionKeys, onSave, saving }) {
  const [draft, setDraft] = useState(null); // null = unchanged
  const chosen = draft || member.sections;
  const toggle = (key) => setDraft(chosen.includes(key) ? chosen.filter((k) => k !== key) : [...chosen, key]);
  const changed = draft && (draft.length !== member.sections.length || draft.some((k) => !member.sections.includes(k)));

  return (
    <tr>
      <td>
        <div className="fw-semibold">{member.name}</div>
        <div className="small text-muted">{member.roles.filter((r) => r !== 'member').join(', ') || 'member'}</div>
      </td>
      {member.fullAccess ? (
        <td colSpan={sectionKeys.length + 1} className="text-muted small align-middle">
          <i className="bi bi-check2-all me-1" />All sections, through their role
        </td>
      ) : (
        <>
          {sectionKeys.map((key) => (
            <td key={key} className="text-center align-middle">
              <Form.Check
                type="checkbox"
                aria-label={`${SECTION_LABELS[key]} for ${member.name}`}
                checked={chosen.includes(key)}
                onChange={() => toggle(key)}
                className="d-inline-block"
              />
            </td>
          ))}
          <td className="text-end align-middle text-nowrap">
            {changed ? (
              <Button size="sm" className={styles.primaryButton} disabled={saving} onClick={() => onSave(member, draft, () => setDraft(null))}>
                {saving ? <Spinner animation="border" size="sm" /> : 'Save'}
              </Button>
            ) : (
              <span className="small text-muted">{chosen.length ? '' : 'Dashboard only'}</span>
            )}
          </td>
        </>
      )}
    </tr>
  );
}

export default function SectionAccessCard({ projectId, participantLogOnly = false, showToast }) {
  const query = useSectionAccess(projectId);
  const mutation = useCleanCookingMutation(projectId);
  const [savingId, setSavingId] = useState(null);
  const sectionKeys = participantLogOnly ? ['participants'] : SECTION_KEYS;

  const save = (member, sections, done) => {
    setSavingId(member.accountId);
    mutation.mutate(
      { path: '/section-access', method: 'PUT', body: { accountId: member.accountId, sections } },
      {
        onSuccess: () => { done(); showToast?.(`${member.name}: sections saved.`, 'success'); },
        onError: (error) => showToast?.(error.message, 'danger'),
        onSettled: () => setSavingId(null),
      }
    );
  };

  return (
    <SectionCard
      title={participantLogOnly ? 'Participant log access' : 'Clean Cooking sections'}
      description={participantLogOnly
        ? 'Everyone on the team sees the People reached dashboard. Tick who may open and fill in the participant log.'
        : 'Everyone on the team sees the Clean Cooking dashboard (totals only). Tick the sections each person may open and work in.'}
      className="mb-3"
      flush
    >
      {query.isLoading && <div className="text-center py-4"><Spinner animation="border" size="sm" /></div>}
      {query.error && <Alert variant="warning" className="m-3 mb-3">{query.error.message}</Alert>}
      {query.data && (
        <div className="table-responsive">
          <Table className="mb-0 align-middle" size="sm">
            <thead>
              <tr>
                <th>Team member</th>
                {sectionKeys.map((key) => <th key={key} className="text-center small">{SECTION_LABELS[key]}</th>)}
                <th />
              </tr>
            </thead>
            <tbody>
              {query.data.members.map((member) => (
                <MemberRow
                  key={`${member.accountId}-${member.sections.join(',')}`}
                  member={member}
                  sectionKeys={sectionKeys}
                  onSave={save}
                  saving={savingId === member.accountId}
                />
              ))}
            </tbody>
          </Table>
        </div>
      )}
    </SectionCard>
  );
}
