/**
 * Rules for changing your own password (My Profile → Change password).
 * Appwrite checks the current password and its own password policy; these
 * checks run first so mistakes are explained before anything is sent.
 *
 * Pure functions, unit tested in tests/passwordRules.test.cjs.
 */

const MIN_PASSWORD_LENGTH = 10;

/** The first problem with the form, as a sentence, or null when it can be sent. */
function checkNewPassword({ current = '', next = '', confirm = '' } = {}) {
  if (!current) return 'Type your current password.';
  if (!next) return 'Type a new password.';
  if (next.length < MIN_PASSWORD_LENGTH) return `The new password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
  if (next === current) return 'The new password must be different from the current one.';
  if (next !== confirm) return 'The two new passwords do not match.';
  return null;
}

/** An Appwrite error from updatePassword, in plain words. */
function explainPasswordError(error = {}) {
  if (error.type === 'user_invalid_credentials') return 'Your current password is not right. Check it and try again.';
  if (error.type === 'user_password_recently_used') return 'That password was used recently. Choose a different one.';
  if (error.type === 'user_password_personal_data') return 'The new password must not contain your name or email address.';
  if (error.code === 429) return 'Too many tries. Wait a few minutes, then try again.';
  if (error.code === 401) return 'Your session has expired. Log in again, then change your password.';
  return error.message || 'The password could not be changed. Try again.';
}

module.exports = { MIN_PASSWORD_LENGTH, checkNewPassword, explainPasswordError };
