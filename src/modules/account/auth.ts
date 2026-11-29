import type { AuthError, User } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';
import { supabase } from '../../adapters/supabase';

export type AuthResult = { ok: true } | { ok: false; error: string; unconfirmed?: boolean };

export const MIN_PASSWORD = 8;

export type AuthMode = 'signin' | 'signup' | 'confirm' | 'forgot' | 'reset-code' | 'new-password';
export type AuthFields = { email: string; password: string; repeat: string; code: string };
export type FieldError = { field: keyof AuthFields; message: string };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Every problem with the form, in the order the fields appear on screen,
 * so the user sees all of them at once (email first).
 */
export function formErrors(mode: AuthMode, f: AuthFields): FieldError[] {
  const out: FieldError[] = [];
  const email = f.email.trim();
  if (mode === 'signin' || mode === 'signup' || mode === 'forgot') {
    if (!email) out.push({ field: 'email', message: 'Имэйл хаягаа оруулна уу.' });
    else if (!EMAIL.test(email)) out.push({ field: 'email', message: 'Имэйл хаяг буруу байна.' });
  }
  if (mode === 'signin' && !f.password) out.push({ field: 'password', message: 'Нууц үгээ оруулна уу.' });
  if (mode === 'signup' || mode === 'new-password') {
    if (!f.password) out.push({ field: 'password', message: 'Нууц үг оруулна уу.' });
    else if (f.password.length < MIN_PASSWORD) out.push({ field: 'password', message: `Нууц үг хамгийн багадаа ${MIN_PASSWORD} тэмдэгт байх ёстой.` });
    if (!f.repeat) out.push({ field: 'repeat', message: 'Нууц үгээ давтан оруулна уу.' });
    else if (f.password && f.repeat !== f.password) out.push({ field: 'repeat', message: 'Нууц үг таарахгүй байна.' });
  }
  if ((mode === 'confirm' || mode === 'reset-code') && !/^\d{6,10}$/.test(f.code)) {
    out.push({ field: 'code', message: 'Имэйлээр ирсэн кодоо оруулна уу.' });
  }
  return out;
}
export const authAvailable = supabase !== null;

/** Supabase messages → plain Mongolian. */
export function explain(e: Pick<AuthError, 'message'> & { status?: number | undefined; code?: string | undefined }): string {
  const m = e.message.toLowerCase();
  if (m.includes('invalid login credentials')) return 'Имэйл эсвэл нууц үг буруу байна.';
  if (m.includes('already registered') || m.includes('already been registered')) return 'Энэ имэйлээр бүртгэл байна. Нэвтэрнэ үү.';
  if (m.includes('token has expired') || (m.includes('invalid') && m.includes('otp')) || e.code === 'otp_expired') return 'Код буруу эсвэл хугацаа нь дууссан байна.';
  if (e.status === 429 || m.includes('for security purposes') || m.includes('rate limit')) return 'Хэт олон оролдлого. 1 минут хүлээгээд дахин оролдоно уу.';
  if (m.includes('password should be') || m.includes('weak')) return `Нууц үг хамгийн багадаа ${MIN_PASSWORD} тэмдэгт байх ёстой.`;
  if (m.includes('same as the old') || m.includes('different from the old')) return 'Шинэ нууц үг хуучнаасаа өөр байх ёстой.';
  if (m.includes('unable to validate email') || m.includes('invalid email')) return 'Имэйл хаяг буруу байна.';
  if (m.includes('fetch') || m.includes('network')) return 'Интернэт холболтоо шалгана уу.';
  return e.message;
}

const fail = (e: AuthError): AuthResult => ({ ok: false, error: explain(e), unconfirmed: e.message.toLowerCase().includes('not confirmed') });
const noClient: AuthResult = { ok: false, error: 'Сервер тохируулагдаагүй байна (.env файл).' };

/** Email + password. A brand-new account gets a code by email first. */
export async function signIn(email: string, password: string): Promise<AuthResult> {
  if (!supabase) return noClient;
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    const r = fail(error);
    if (!r.ok && r.unconfirmed) {
      await supabase.auth.resend({ type: 'signup', email });
      return { ok: false, error: 'Имэйлээ баталгаажуулаагүй байна. Шинэ код илгээлээ.', unconfirmed: true };
    }
    return r;
  }
  return { ok: true };
}

/** Create the account; Supabase emails a code ("Confirm signup" template). */
export async function signUp(email: string, password: string): Promise<AuthResult> {
  if (!supabase) return noClient;
  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) return fail(error);
  // an address that already has a confirmed account comes back with no identities (no error, by design)
  if (data.user && data.user.identities?.length === 0) return { ok: false, error: 'Энэ имэйлээр бүртгэл байна. Нэвтэрнэ үү.' };
  return { ok: true };
}

export async function resendSignupCode(email: string): Promise<AuthResult> {
  if (!supabase) return noClient;
  const { error } = await supabase.auth.resend({ type: 'signup', email });
  return error ? fail(error) : { ok: true };
}

/** The code from the registration email. Signs the user in. */
export async function confirmSignup(email: string, token: string): Promise<AuthResult> {
  if (!supabase) return noClient;
  let { error } = await supabase.auth.verifyOtp({ email, token, type: 'email' });
  if (error) ({ error } = await supabase.auth.verifyOtp({ email, token, type: 'signup' }));
  return error ? fail(error) : { ok: true };
}

/** Forgot password: email a code ("Reset Password" template). */
export async function sendResetCode(email: string): Promise<AuthResult> {
  if (!supabase) return noClient;
  const { error } = await supabase.auth.resetPasswordForEmail(email);
  return error ? fail(error) : { ok: true };
}

/** The code from the reset email. Signs the user in so the password can be changed. */
export async function confirmReset(email: string, token: string): Promise<AuthResult> {
  if (!supabase) return noClient;
  const { error } = await supabase.auth.verifyOtp({ email, token, type: 'recovery' });
  return error ? fail(error) : { ok: true };
}

export async function setPassword(password: string): Promise<AuthResult> {
  if (!supabase) return noClient;
  const { error } = await supabase.auth.updateUser({ password });
  return error ? fail(error) : { ok: true };
}

export async function signOut(): Promise<void> {
  await supabase?.auth.signOut({ scope: 'local' });
}

/** The signed-in user, kept up to date. undefined = still checking. */
export function useUser(): User | null | undefined {
  const [user, setUser] = useState<User | null | undefined>(supabase ? undefined : null);
  useEffect(() => {
    if (!supabase) return;
    void supabase.auth.getSession().then(({ data }) => setUser(data.session?.user ?? null));
    const { data } = supabase.auth.onAuthStateChange((_e, session) => setUser(session?.user ?? null));
    return () => data.subscription.unsubscribe();
  }, []);
  return user;
}
