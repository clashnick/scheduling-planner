import { formErrors } from './auth';

const empty = { email: '', password: '', repeat: '', code: '' };
const msgs = (m: Parameters<typeof formErrors>[0], f: Partial<typeof empty>) => formErrors(m, { ...empty, ...f }).map((e) => e.field);

describe('formErrors (QA-03)', () => {
  it('empty signup lists every field, email first', () => {
    expect(msgs('signup', {})).toEqual(['email', 'password', 'repeat']);
    expect(formErrors('signup', empty)[0]!.message).toBe('Имэйл хаягаа оруулна уу.');
  });
  it('bad email, short password, mismatched repeat', () => {
    const e = formErrors('signup', { ...empty, email: 'nope', password: 'short', repeat: 'other' }).map((x) => x.message);
    expect(e).toEqual(['Имэйл хаяг буруу байна.', 'Нууц үг хамгийн багадаа 8 тэмдэгт байх ёстой.', 'Нууц үг таарахгүй байна.']);
  });
  it('valid signup has no errors', () => {
    expect(msgs('signup', { email: 'a@b.mn', password: 'longenough', repeat: 'longenough' })).toEqual([]);
  });
  it('sign-in needs email and password, nothing more', () => {
    expect(msgs('signin', {})).toEqual(['email', 'password']);
    expect(msgs('signin', { email: 'a@b.mn', password: 'x' })).toEqual([]);
  });
  it('code screens accept 6-10 digits only', () => {
    expect(msgs('confirm', { code: '12345' })).toEqual(['code']);
    expect(msgs('reset-code', { code: '123456' })).toEqual([]);
  });
});
