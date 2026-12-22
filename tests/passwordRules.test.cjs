const test = require('node:test');
const assert = require('node:assert/strict');
const { MIN_PASSWORD_LENGTH, checkNewPassword, explainPasswordError } = require('../lib/passwordRules');

const ok = { current: 'old-pass-123', next: 'Brand-new-pass-9', confirm: 'Brand-new-pass-9' };

test('change password: a good new password passes', () => {
  assert.equal(checkNewPassword(ok), null);
});

test('change password: every box must be filled', () => {
  assert.match(checkNewPassword({ ...ok, current: '' }), /current password/i);
  assert.match(checkNewPassword({ ...ok, next: '', confirm: '' }), /new password/i);
});

test('change password: at least the minimum length, different from the old one, typed the same twice', () => {
  assert.equal(MIN_PASSWORD_LENGTH, 10);
  assert.match(checkNewPassword({ ...ok, next: 'short-1', confirm: 'short-1' }), /at least 10/);
  assert.match(checkNewPassword({ ...ok, next: ok.current, confirm: ok.current }), /different/i);
  assert.match(checkNewPassword({ ...ok, confirm: 'Brand-new-pass-8' }), /do not match/i);
});

test('change password: Appwrite errors become plain messages', () => {
  assert.match(explainPasswordError({ type: 'user_invalid_credentials' }), /current password is not right/i);
  assert.match(explainPasswordError({ type: 'user_password_recently_used' }), /used recently/i);
  assert.match(explainPasswordError({ type: 'user_password_personal_data' }), /name or email/i);
  assert.match(explainPasswordError({ code: 429 }), /too many tries/i);
  assert.equal(explainPasswordError({ message: 'Something else.' }), 'Something else.');
});
