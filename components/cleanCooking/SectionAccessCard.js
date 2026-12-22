'use client';

/**
 * Team tab: which Clean Cooking sections each team member may open.
 * Everyone sees the Clean Cooking dashboard (totals only); a tick opens that
 * section for the person and lets them work in it. Admins and the project's
 * owner, manager or lead see every section through their role.
 * "Quality assurance" is separate: only people ticked there publish
 * participant-log events to the public map (it opens the participant log too).
 */
import { useState } from 'react';
import { Alert, Button, Form, Spinner, Table } from 'react-bootstrap';
import SectionCard from '@/components/ui/SectionCard';
import { useCleanCookingMutation, useSectionAccess } from '@/hooks/useCleanCooking';
import { PUBLISH_KEY, SECTION_KEYS, SECTION_LABELS } from '@/lib/cleanCooking/sectionAccess';
import styles from './CleanCooking.module.css';

function MemberRow({ member, sectionKeys, onSave, saving }) {
  const [draft, setDraft] = useState(null); // null = unchanged
  const saved = member.fullAccess ? [] : member.sections;
  const current = member.publishes ? [...saved, PUBLISH_KEY] : saved;
  const chosen = draft || current;
  const toggle = (key) => {
    if (chosen.includes(key)) {
      // Quality assurance needs the participant log, so it can't be taken away on its own.
      if (key === 'participants' && chosen.includes(PUBLISH_KEY)) return;
      setDraft(chosen.filter((k) => k !== key));
    } else {
      setDraft([...chosen, key, ...(key === PUBLISH_KEY && !member.fullAccess && !chosen.includes('participants') ? ['participants'] : [])]);
    }
  };
  const changed = draft && (draft.length !== current.length || draft.some((k) => !current.includes(k)));
  const saveCell = (
    <td className="text-end align-middle text-nowrap">
      {changed ? (
        <Button size="sm" className={styles.primaryButton} disabled={saving} onClick={() => onSave(member, draft, () => setDraft(null))}>
          {saving ? <Spinner animation="border" size="sm" /> : 'Save'}
        </Button>
      ) : (
        <span className="small text-muted">{chosen.length || member.fullAccess ? '' : 'Dashboard only'}</span>
      )}
    </td>
  );
  const publishCell = (
    <td className="text-center align-middle">
      <Form.Check
        type="checkbox"
        aria-label={`Quality assurance (publishes to the public map) for ${member.name}`}
        checked={chosen.includes(PUBLISH_KEY)}
        onChange={() => toggle(PUBLISH_KEY)}
        className="d-inline-block"
      />
    </td>
  );

  return (
    <tr>
      <td>
        <div className="fw-semibold">{member.name}</div>
        <div className="small text-muted">{member.roles.filter((r) => r !== 'member').join(', ') || 'member'}</div>
      </td>
      {member.fullAccess ? (
        <td colSpan={sectionKeys.length} className="text-muted small align-middle">
          <i className="bi bi-check2-all me-1" />All sections, through their role
        </td>
      ) : (
        sectionKeys.map((key) => (
          <td key={key} className="text-center align-middle">
            <Form.Check
              type="checkbox"
              aria-label={`${SECTION_LABELS[key]} for ${member.name}`}
              checked={chosen.includes(key)}
              disabled={key === 'participants' && chosen.includes(PUBLISH_KEY)}
              onChange={() => toggle(key)}
              className="d-inline-block"
            />
          </td>
        ))
      )}
      {publishCell}
      {saveCell}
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
        onSuccess: () => { done(); showToast?.(`${member.name}: access saved.`, 'success'); },
        onError: (error) => showToast?.(error.message, 'danger'),
        onSettled: () => setSavingId(null),
      }
    );
  };

  return (
    <SectionCard
      title={participantLogOnly ? 'Participant log access' : 'Clean Cooking sections'}
      description={participantLogOnly
        ? 'Everyone on the team sees the People reached dashboard. Tick who may open and fill in the participant log. Quality assurance checks the events and publishes them to the public map.'
        : 'Everyone on the team sees the Clean Cooking dashboard (totals only). Tick the sections each person may open and work in. Quality assurance checks participant-log events and publishes them to the public map.'}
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
                <th className="text-center small" title="Checks participant-log events and publishes them to the public map">Quality assurance</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {query.data.members.map((member) => (
                <MemberRow
                  key={`${member.accountId}-${member.sections.join(',')}-${member.publishes ? 'qa' : ''}`}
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
