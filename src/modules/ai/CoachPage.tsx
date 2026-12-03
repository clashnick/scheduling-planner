import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { normalizeCoach, plannerContext, trimHistory, type GoalProposal } from '../../../core/ai';
import type { Category, Goal } from '../../../core/planner';
import { SparkIcon } from '../../app/icons';
import { href } from '../../app/useHashRoute';
import { days, fmtDate } from '../planner/text';
import { durationDays } from '../../../core/planner';
import { requestCoach } from './aiPlan';

type Msg = {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  /** A goal the coach proposed in this message, and the id once the user created it. */
  proposal?: GoalProposal;
  createdGoalId?: string;
};

const GREETING: Msg = {
  id: 'hello', role: 'assistant',
  text: 'Сайн уу! Би таны AI туслах. Шинэ зорилго төлөвлөхөд тусалж, одоогийн төлөвлөгөөний тань талаар асуултад хариулна. Юу хийх гэж байна вэ?',
};
const SUGGESTIONS = ['Шинэ зорилго төлөвлөмөөр байна', 'Энэ долоо хоногт юу хийх ёстой вэ?', 'Юу хоцорч байна?'];

// The chat is kept on this device only (not synced): it may hold things the user would not save as notes.
const KEY = 'coach.chat.v1';
function load(): Msg[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Msg[] | null;
    return Array.isArray(v) && v.length ? v.slice(-60) : [GREETING];
  } catch { return [GREETING]; }
}
function save(msgs: Msg[]) {
  try { localStorage.setItem(KEY, JSON.stringify(msgs.slice(-60))); } catch { /* storage full or blocked: chat just isn't remembered */ }
}

/**
 * AI coach chat. Asks what you want to do, answers about your plans, and proposes a new goal.
 * Nothing is created until you tap the card's button; then the goal opens with the AI planner running.
 */
export function CoachPage({ goals, categories, today, signedIn, onCreateGoal }: {
  goals: Goal[]; categories: Category[]; today: string; signedIn: boolean;
  /** Create the proposed goal, hand the summary to its AI planner, and open it. Returns the new goal's id. */
  onCreateGoal: (p: GoalProposal) => string;
}) {
  const [msgs, setMsgs] = useState<Msg[]>(load);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [quota, setQuota] = useState<{ used: number; max: number } | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => save(msgs), [msgs]);
  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end', behavior: 'smooth' }); }, [msgs, busy, error]);

  const ask = async (history: Msg[]) => {
    setBusy(true); setError('');
    try {
      const r = await requestCoach({
        messages: trimHistory(history.map((m) => ({ role: m.role, text: m.text }))),
        context: plannerContext(goals, categories, today),
        today,
        categories: categories.map((c) => ({ id: c.id, name: c.name })),
      });
      const turn = normalizeCoach(r, { today, categoryIds: categories.map((c) => c.id) });
      setQuota({ used: r.used, max: r.max });
      setMsgs((prev) => [...prev, { id: crypto.randomUUID(), role: 'assistant', text: turn.reply, ...(turn.proposal ? { proposal: turn.proposal } : {}) }]);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const send = (text: string) => {
    const t = text.trim();
    if (!t || busy) return;
    const next = [...msgs, { id: crypto.randomUUID(), role: 'user' as const, text: t }];
    setMsgs(next); setInput('');
    void ask(next);
  };
  const onSubmit = (e: FormEvent) => { e.preventDefault(); send(input); };
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(input); }
  };
  const reset = () => { setMsgs([GREETING]); setError(''); setInput(''); };
  const create = (m: Msg) => {
    if (!m.proposal) return;
    const id = onCreateGoal(m.proposal);
    setMsgs((prev) => prev.map((x) => (x.id === m.id ? { ...x, createdGoalId: id } : x)));
  };
  const change = () => { setInput('Өөрчлөх зүйл: '); inputRef.current?.focus(); };
  const typeName = (id: string) => categories.find((c) => c.id === id)?.name ?? '—';

  if (!signedIn) {
    return <div className="empty"><b>AI туслах</b>AI-тай ярилцаж төлөвлөхийн тулд <a href={href.auth}>нэвтэрнэ үү</a>. Интернэт холболт хэрэгтэй.</div>;
  }

  return (
    <section className="coach">
      <div className="coach-top">
        <p className="coach-privacy">Таны бичсэн зүйл ба зорилгуудын нэр, огноо Google Gemini руу илгээгдэнэ. Нууц мэдээлэл бүү бичээрэй.</p>
        <button className="btn text small coach-new" onClick={reset} disabled={busy || msgs.length <= 1}>Шинэ яриа</button>
      </div>

      <ol className="coach-log" aria-live="polite">
        {msgs.map((m) => (
          <li key={m.id} className={m.role === 'user' ? 'bubble me' : 'bubble ai'}>
            {m.role === 'assistant' && <span className="bubble-avatar" aria-hidden><SparkIcon size={15} /></span>}
            <div className="bubble-body">
              <p>{m.text}</p>
              {m.proposal && (
                <div className="proposal">
                  <small>Шинэ зорилго</small>
                  <b>{m.proposal.name}</b>
                  <span className="proposal-meta">
                    {typeName(m.proposal.categoryId)} · {fmtDate(m.proposal.start, today)} → {fmtDate(m.proposal.deadline, today)} · {days(durationDays(m.proposal.start, m.proposal.deadline))}
                  </span>
                  {m.proposal.summary && <p className="proposal-sum">{m.proposal.summary}</p>}
                  {m.createdGoalId ? (
                    <a className="btn small" href={href.goal(m.createdGoalId)}>Үүсгэсэн ✓ Нээх ›</a>
                  ) : (
                    <div className="row">
                      <button className="btn small primary ai-go" onClick={() => create(m)}><SparkIcon size={15} />Үүсгээд төлөвлөх</button>
                      <button className="btn small" onClick={change}>Өөрчлөх</button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </li>
        ))}
        {busy && <li className="bubble ai"><span className="bubble-avatar" aria-hidden><SparkIcon size={15} /></span><div className="bubble-body typing" aria-label="Бичиж байна"><i /><i /><i /></div></li>}
        {error && (
          <li className="coach-error" role="alert">{error}
            <button className="btn text small" onClick={() => void ask(msgs)} disabled={busy}>Дахин оролдох</button>
          </li>
        )}
        <div ref={endRef} />
      </ol>

      {msgs.length === 1 && !busy && (
        <div className="coach-suggest">{SUGGESTIONS.map((s) => <button key={s} className="chip-btn" onClick={() => send(s)}>{s}</button>)}</div>
      )}

      <form className="coach-input" onSubmit={onSubmit}>
        <textarea ref={inputRef} rows={1} maxLength={1500} placeholder="Юу хийх гэж байна вэ?" value={input}
          onChange={(e) => setInput(e.target.value)} onKeyDown={onKey} aria-label="Мессеж" />
        <button className="btn ai-go" type="submit" disabled={busy || !input.trim()} aria-label="Илгээх">Илгээх</button>
      </form>
      {quota && <p className="coach-quota">Өнөөдөр {quota.used}/{quota.max} мессеж</p>}
    </section>
  );
}
