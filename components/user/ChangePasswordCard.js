'use client';

/**
 * My Profile → Change password. Runs in the person's own signed-in session:
 * Appwrite checks the current password before saving the new one, so only
 * the account holder can change it. Nothing is sent by email.
 */
import { useState } from 'react';
import { Alert, Button, Form, Spinner } from 'react-bootstrap';
import { useMutation } from '@tanstack/react-query';
import SectionCard from '@/components/ui/SectionCard';
import { account } from '@/lib/appwriteClient';
import { MIN_PASSWORD_LENGTH, checkNewPassword, explainPasswordError } from '@/lib/passwordRules';

const EMPTY = { current: '', next: '', confirm: '' };

export default function ChangePasswordCard({ showToast }) {
  const [form, setForm] = useState(EMPTY);
  const [show, setShow] = useState(false);
  const [problem, setProblem] = useState('');
  const set = (key) => (e) => { setForm((f) => ({ ...f, [key]: e.target.value })); setProblem(''); };

  const change = useMutation({
    mutationFn: ({ current, next }) => account.updatePassword({ password: next, oldPassword: current }),
    onSuccess: () => {
      setForm(EMPTY);
      setShow(false);
      showToast?.('Password changed. Use the new one next time you log in.', 'success');
    },
    onError: (error) => setProblem(explainPasswordError(error)),
  });

  const submit = (e) => {
    e.preventDefault();
    const issue = checkNewPassword(form);
    if (issue) { setProblem(issue); return; }
    change.mutate(form);
  };

  const type = show ? 'text' : 'password';
  return (
    <SectionCard
      title="Change password"
      description="If you were given a temporary password, replace it here with one only you know."
      className="mt-4"
    >
      <Form onSubmit={submit} style={{ maxWidth: 420 }} noValidate>
        {problem && <Alert variant="danger" className="small py-2">{problem}</Alert>}
        <Form.Group className="mb-3" controlId="pw-current">
          <Form.Label>Current password</Form.Label>
          <Form.Control type={type} autoComplete="current-password" value={form.current} onChange={set('current')} />
        </Form.Group>
        <Form.Group className="mb-3" controlId="pw-next">
          <Form.Label>New password</Form.Label>
          <Form.Control type={type} autoComplete="new-password" value={form.next} onChange={set('next')} aria-describedby="pw-next-hint" />
          <Form.Text id="pw-next-hint">At least {MIN_PASSWORD_LENGTH} characters. A few words with a number is easy to remember.</Form.Text>
        </Form.Group>
        <Form.Group className="mb-3" controlId="pw-confirm">
          <Form.Label>New password again</Form.Label>
          <Form.Control type={type} autoComplete="new-password" value={form.confirm} onChange={set('confirm')} />
        </Form.Group>
        <Form.Check className="mb-3 small" id="pw-show" label="Show passwords" checked={show} onChange={() => setShow((s) => !s)} />
        <Button type="submit" variant="primary" disabled={change.isPending}>
          {change.isPending ? <><Spinner animation="border" size="sm" className="me-2" />Changing…</> : 'Change password'}
        </Button>
      </Form>
    </SectionCard>
  );
}
