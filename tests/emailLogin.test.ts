import { describe, expect, it } from 'vitest';
import { createEmailLogin, MESSAGES } from '../src/emailLogin';
import { checkLink, saveNewPassword } from '../web/pages.js';
import { confirmFromLink, emailTo, GOOD_PASSWORD, linkFromEmail, newClient, newEmail, readLink, TEST_LINKS } from './helpers';

/**
 * The builder's tests: does it do what it's for? The red team's tests, written
 * separately, try to break SECURITY-REQUIREMENTS.md.
 */

const login = () => createEmailLogin(newClient(), TEST_LINKS);

async function confirmedAccount() {
  const email = newEmail();
  expect((await login().createAccount(email, GOOD_PASSWORD)).ok).toBe(true);
  expect((await confirmFromLink(await linkFromEmail(email, 'Confirm your email'))).ok).toBe(true);
  return email;
}

describe('setup', () => {
  it('refuses link pages that are not https outside tests', () => {
    expect(() => createEmailLogin(newClient(), { confirmUrl: 'http://x.test/c', resetUrl: 'https://x.test/r' })).toThrow(/https/);
    expect(() => createEmailLogin(newClient(), { confirmUrl: 'https://x.test/c', resetUrl: 'https://x.test/r' })).not.toThrow();
  });
});

describe('create an account', () => {
  it('emails a link to the confirm page, and the account works once confirmed', async () => {
    const email = newEmail();
    expect(await login().createAccount(email, GOOD_PASSWORD)).toEqual({ ok: true, session: null, message: MESSAGES.confirmSent });
    const link = await linkFromEmail(email, 'Confirm your email');
    expect(link.startsWith(TEST_LINKS.confirmUrl + '?')).toBe(true);
    expect((await confirmFromLink(link)).ok).toBe(true);
    expect((await login().signIn(email, GOOD_PASSWORD)).ok).toBe(true);
  });

  it('the email has a link and no 6-digit code', async () => {
    const email = newEmail();
    await login().createAccount(email, GOOD_PASSWORD);
    const mail = await emailTo(email, 'Confirm your email');
    expect(mail.Text + mail.HTML).not.toMatch(/\b\d{6}\b/);
  });

  it("can't log in before the link is tapped", async () => {
    const email = newEmail();
    await login().createAccount(email, GOOD_PASSWORD);
    expect(await login().signIn(email, GOOD_PASSWORD)).toEqual({ ok: false, message: MESSAGES.signInFailed });
  });

  it('refuses a short password', async () => {
    expect(await login().createAccount(newEmail(), 'Short-1')).toEqual({ ok: false, message: MESSAGES.weakPassword });
  });

  // Each is 10+ characters and missing exactly one kind. Sent straight to
  // Supabase, so they prove its own setting, not just the app's check.
  it.each([
    ['no special character', 'Correcthorse42'],
    ['no number', 'Correct-horse-'],
    ['no uppercase', 'correct-horse-42'],
    ['no lowercase', 'CORRECT-HORSE-42'],
    ['a space is not a special character', 'Correct horse 42'],
  ])('Supabase refuses a password with %s', async (_why, password) => {
    const { error } = await newClient().auth.signUp({ email: newEmail(), password });
    expect(error?.code).toBe('weak_password');
  });

  it('answers the same for an email that already has an account', async () => {
    const email = await confirmedAccount();
    expect(await login().createAccount(email, GOOD_PASSWORD)).toEqual({ ok: true, session: null, message: MESSAGES.confirmSent });
  });
});

describe('log in', () => {
  it('a wrong password and an unknown email get the same answer', async () => {
    const email = await confirmedAccount();
    const wrong = await login().signIn(email, 'Not-the-password-99');
    const unknown = await login().signIn(newEmail(), 'Not-the-password-99');
    expect(wrong).toEqual({ ok: false, message: MESSAGES.signInFailed });
    expect(unknown).toEqual(wrong);
  });
});

describe('forgot password', () => {
  it('emails a link to the reset page', async () => {
    const email = await confirmedAccount();
    expect(await login().requestPasswordReset(email)).toEqual({ ok: true, session: null, message: MESSAGES.resetSent });
    const link = await linkFromEmail(email, 'Reset your password');
    expect(link.startsWith(TEST_LINKS.resetUrl + '?')).toBe(true);
  });

  it('sends a "password changed" email', async () => {
    const email = await confirmedAccount();
    await login().requestPasswordReset(email);
    const page = newClient();
    expect((await checkLink(page, readLink(await linkFromEmail(email, 'Reset your password')), 'recovery')).ok).toBe(true);
    expect((await saveNewPassword(page, 'A-different-77')).ok).toBe(true);
    expect((await emailTo(email, 'Your password was changed')).Subject).toBe('Your password was changed');
  });

  it('answers the same for an email with no account', async () => {
    expect(await login().requestPasswordReset(newEmail())).toEqual({ ok: true, session: null, message: MESSAGES.resetSent });
  });
});
