import { useEffect, useState, type FormEvent } from 'react';
import {
  authAvailable, confirmReset, confirmSignup, MIN_PASSWORD, resendSignupCode, sendResetCode, setPassword, signIn, signUp,
  type AuthResult,
} from './auth';

type Mode = 'signin' | 'signup' | 'confirm' | 'forgot' | 'reset-code' | 'new-password';

const TITLES: Record<Mode, string> = {
  signin: 'Нэвтрэх',
  signup: 'Бүртгэл үүсгэх',
  confirm: 'Имэйлээ баталгаажуулах',
  forgot: 'Нууц үг сэргээх',
  'reset-code': 'Нууц үг сэргээх',
  'new-password': 'Шинэ нууц үг',
};

const RESEND_SECONDS = 60;
const codeOk = (c: string) => /^\d{6,10}$/.test(c);

/** Sign in, register (email code), forgot password (email code → new password). */
export function AuthPage({ onDone }: { onDone: () => void }) {
  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPw] = useState('');
  const [repeat, setRepeat] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const go = (m: Mode) => { setMode(m); setError(''); setInfo(''); setCode(''); };
  const run = async (fn: () => Promise<AuthResult>, next: (r: AuthResult) => void) => {
    setBusy(true); setError(''); setInfo('');
    try {
      const r = await fn();
      if (!r.ok) setError(r.error);
      next(r);
    } catch { setError('Интернэт холболтоо шалгана уу.'); }
    finally { setBusy(false); }
  };
  const passwordProblem = () =>
    password.length < MIN_PASSWORD ? `Нууц үг хамгийн багадаа ${MIN_PASSWORD} тэмдэгт байх ёстой.`
    : password !== repeat ? 'Нууц үг таарахгүй байна.' : '';

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const mail = email.trim().toLowerCase();
    if (mode === 'signin') {
      void run(() => signIn(mail, password), (r) => {
        if (r.ok) onDone();
        else if (r.unconfirmed) { setMode('confirm'); setWait(RESEND_SECONDS); setInfo(`${mail} хаяг руу шинэ код илгээлээ.`); }
      });
    } else if (mode === 'signup') {
      const p = passwordProblem();
      if (p) { setError(p); return; }
      void run(() => signUp(mail, password), (r) => {
        if (r.ok) { setMode('confirm'); setWait(RESEND_SECONDS); setInfo(`${mail} хаяг руу код илгээлээ.`); }
      });
    } else if (mode === 'confirm') {
      if (!codeOk(code)) { setError('Имэйлээр ирсэн кодоо оруулна уу.'); return; }
      void run(() => confirmSignup(mail, code), (r) => { if (r.ok) onDone(); });
    } else if (mode === 'forgot') {
      void run(() => sendResetCode(mail), (r) => {
        if (r.ok) { setMode('reset-code'); setWait(RESEND_SECONDS); setInfo(`${mail} хаяг руу код илгээлээ (бүртгэлтэй бол).`); }
      });
    } else if (mode === 'reset-code') {
      if (!codeOk(code)) { setError('Имэйлээр ирсэн кодоо оруулна уу.'); return; }
      void run(() => confirmReset(mail, code), (r) => { if (r.ok) { setPw(''); setRepeat(''); go('new-password'); } });
    } else {
      const p = passwordProblem();
      if (p) { setError(p); return; }
      void run(() => setPassword(password), (r) => { if (r.ok) onDone(); });
    }
  };

  const resend = () => {
    const mail = email.trim().toLowerCase();
    void run(() => (mode === 'confirm' ? resendSignupCode(mail) : sendResetCode(mail)), (r) => {
      if (r.ok) { setWait(RESEND_SECONDS); setInfo('Шинэ код илгээлээ.'); }
    });
  };

  if (!authAvailable) {
    return <div className="empty"><b>Бүртгэл тохируулагдаагүй</b>.env файлд Supabase-ийн URL болон publishable key байх ёстой.</div>;
  }

  const askEmail = mode === 'signin' || mode === 'signup' || mode === 'forgot';
  const askPassword = mode === 'signin' || mode === 'signup' || mode === 'new-password';
  const askRepeat = mode === 'signup' || mode === 'new-password';
  const askCode = mode === 'confirm' || mode === 'reset-code';

  return (
    <form className="auth card" onSubmit={submit} noValidate>
      <h2>{TITLES[mode]}</h2>

      {mode === 'signin' && <p className="muted">Нэвтэрснээр зорилгууд тань утас, вэб хоёрт адилхан харагдана. Энэ төхөөрөмж дээрх өгөгдөл бүртгэлд тань хадгалагдана.</p>}
      {mode === 'signup' && <p className="muted">Имэйл рүү тань 6 оронтой код очно. Нэг удаа баталгаажуулаад дараа нь нууц үгээрээ нэвтэрнэ.</p>}
      {mode === 'forgot' && <p className="muted">Бүртгэлтэй имэйлээ оруулбал нууц үг сэргээх код илгээнэ.</p>}
      {askCode && <p className="muted">{email.trim()} хаяг руу ирсэн кодыг оруулна уу. Spam хавтсаа ч шалгаарай.</p>}
      {mode === 'new-password' && <p className="muted">Шинэ нууц үгээ оруулна уу.</p>}

      {askEmail && (
        <div className="field"><label htmlFor="auth-email">Имэйл</label>
          <input id="auth-email" type="email" inputMode="email" autoComplete="email" autoCapitalize="off" required
            value={email} onChange={(e) => setEmail(e.target.value)} /></div>
      )}
      {askPassword && (
        <div className="field"><label htmlFor="auth-pw">{mode === 'new-password' ? 'Шинэ нууц үг' : 'Нууц үг'}</label>
          <input id="auth-pw" type="password" autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} required
            value={password} onChange={(e) => setPw(e.target.value)} /></div>
      )}
      {askRepeat && (
        <div className="field"><label htmlFor="auth-pw2">Нууц үгээ давтах</label>
          <input id="auth-pw2" type="password" autoComplete="new-password" required value={repeat} onChange={(e) => setRepeat(e.target.value)} /></div>
      )}
      {askCode && (
        <div className="field"><label htmlFor="auth-code">Код</label>
          <input id="auth-code" className="code-input" inputMode="numeric" autoComplete="one-time-code" maxLength={10} required
            value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} /></div>
      )}

      {info && <p className="auth-info" role="status">{info}</p>}
      {error && <p className="auth-error" role="alert">{error}</p>}

      <button className="btn primary block" type="submit" disabled={busy}>
        {busy ? 'Түр хүлээнэ үү…'
          : mode === 'signin' ? 'Нэвтрэх'
          : mode === 'signup' ? 'Бүртгүүлэх'
          : mode === 'forgot' ? 'Код илгээх'
          : mode === 'new-password' ? 'Хадгалах'
          : 'Баталгаажуулах'}
      </button>

      <div className="auth-links">
        {mode === 'signin' && <>
          <button type="button" className="btn text" onClick={() => go('forgot')}>Нууц үгээ мартсан уу?</button>
          <button type="button" className="btn text" onClick={() => go('signup')}>Бүртгэл үүсгэх</button>
        </>}
        {(mode === 'signup' || mode === 'forgot') && <button type="button" className="btn text" onClick={() => go('signin')}>Бүртгэлтэй юу? Нэвтрэх</button>}
        {askCode && <>
          <button type="button" className="btn text" disabled={wait > 0 || busy} onClick={resend}>
            {wait > 0 ? `Дахин илгээх (${wait})` : 'Код дахин илгээх'}
          </button>
          <button type="button" className="btn text" onClick={() => go(mode === 'confirm' ? 'signup' : 'forgot')}>Имэйл солих</button>
        </>}
      </div>
    </form>
  );
}
