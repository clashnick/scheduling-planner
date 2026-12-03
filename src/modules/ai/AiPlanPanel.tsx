import { useEffect, useMemo, useRef, useState } from 'react';
import { allIds, normalizePlan, pickSelected } from '../../../core/ai';
import { durationDays, type Task } from '../../../core/planner';
import { SparkIcon } from '../../app/icons';
import { days, fmtDate } from '../planner/text';
import { requestPlan } from './aiPlan';

type Props = {
  goal: string;
  /** Set on a task screen: the AI plans subtasks of this task. */
  parent?: string | undefined;
  /** Names from the top task down to `parent` (subtask prompts carry the full path). */
  parentPath?: string[];
  range: { start: string; end: string };
  today: string;
  existing: string[];
  /** Prefill the description (e.g. what the coach chat learned). */
  initialDescription?: string | undefined;
  /** Start generating right away (hand-over from the coach chat). */
  autoStart?: boolean | undefined;
  onAdd: (tasks: Task[]) => void;
  onClose: () => void;
};

/** Describe the goal → AI drafts tasks and subtasks → untick what you don't want → add. */
export function AiPlanPanel({ goal, parent, parentPath = [], range, today, existing, initialDescription, autoStart, onAdd, onClose }: Props) {
  const [description, setDescription] = useState(initialDescription ?? '');
  const [phase, setPhase] = useState<'ask' | 'loading' | 'preview'>('ask');
  const [error, setError] = useState('');
  const [plan, setPlan] = useState<Task[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [quota, setQuota] = useState<{ used: number; max: number } | null>(null);

  // never plan in the past: start from today when the goal is already running
  const eff = useMemo(() => ({ start: today > range.start && today <= range.end ? today : range.start, end: range.end }), [range, today]);

  const generate = async () => {
    setPhase('loading'); setError('');
    try {
      const r = await requestPlan({ goal, description: description.trim(), start: eff.start, end: eff.end, today, existing, ...(parent ? { parent } : {}) });
      const tasks = normalizePlan(r.tasks, eff, {
        newId: () => crypto.randomUUID(), today,
        prompts: { goal, context: description.trim(), at: new Date().toISOString(), parentPath },
      });
      setQuota({ used: r.used, max: r.max });
      if (!tasks.length) { setError('AI хоосон хариу өгсөн. Тайлбараа дэлгэрүүлээд дахин оролдоно уу.'); setPhase('ask'); return; }
      setPlan(tasks); setSelected(new Set(allIds(tasks))); setPhase('preview');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e)); setPhase(plan.length ? 'preview' : 'ask');
    }
  };

  // hand-over from the coach chat: start once, on open
  const started = useRef(false);
  useEffect(() => {
    if (autoStart && !started.current) { started.current = true; void generate(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStart]);

  const toggle = (t: Task, on: boolean) => setSelected((prev) => {
    const next = new Set(prev);
    for (const id of allIds([t])) { if (on) next.add(id); else next.delete(id); }
    return next;
  });
  const picked = pickSelected(plan, selected);
  const pickedCount = allIds(picked).length;

  return (
    <section className="ai-panel" aria-label="AI төлөвлөгөө">
      <header className="ai-head">
        <span className="ai-title"><SparkIcon />{parent ? 'Дэд ажлуудыг AI-аар' : 'AI төлөвлөгөө'}</span>
        <button className="icon-btn" aria-label="Хаах" onClick={onClose}>×</button>
      </header>
      <p className="ai-target"><b>{parent ?? goal}</b> · {fmtDate(eff.start, today)} → {fmtDate(eff.end, today)} · {days(durationDays(eff.start, eff.end))}</p>

      {phase !== 'preview' && (
        <>
          <textarea className="ai-input" rows={4} maxLength={1500} value={description} disabled={phase === 'loading'}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={parent
              ? 'Энэ ажлыг хэрхэн хийх вэ? Юу хамгийн чухал, хэр их цаг гаргаж чадах…'
              : 'Одоогийн түвшин, өдөрт гаргах цаг, юу хамгийн чухал… Жишээ: «Одоо 5.5, ажлын дараа өдөрт 1 цаг, Writing хамгийн сул».'}
            aria-label="Зорилгоо тайлбарлах" />
          <p className="ai-privacy">Тайлбар тань Google Gemini-д илгээгдэнэ. Үнэгүй хувилбарт Google өгөгдлийг сайжруулалтад ашиглаж магадгүй тул хувийн мэдээлэл бүү бичээрэй.</p>
        </>
      )}

      {error && <p className="auth-error" role="alert">{error}</p>}

      {phase === 'loading' && (
        <div className="ai-loading" aria-live="polite">
          <span className="ai-orb" aria-hidden />
          <span>AI төлөвлөж байна…</span>
          <div className="ai-skeleton" aria-hidden><i /><i /><i /></div>
        </div>
      )}

      {phase === 'ask' && (
        <div className="ai-actions">
          <button className="btn primary" onClick={() => void generate()}><SparkIcon size={18} />Төлөвлөгөө гаргах</button>
        </div>
      )}

      {phase === 'preview' && (
        <>
          <p className="subtle">Хэрэггүйг нь сонголтоос хасаад нэмнэ үү. Ажил, дэд ажил бүрийн тэмдэглэлд <b>сурах prompt</b> хадгалагдана: ChatGPT, Claude эсвэл Gemini-д хуулж онол, материал, гол санааг нь аваарай.</p>
          <ul className="ai-tree">{plan.map((t) => <PreviewItem key={t.id} task={t} selected={selected} onToggle={toggle} today={today} />)}</ul>
          <div className="ai-actions">
            <button className="btn primary" disabled={!pickedCount} onClick={() => onAdd(picked)}>Нэмэх ({pickedCount})</button>
            <button className="btn" onClick={() => void generate()}>Дахин гаргах</button>
            <button className="btn text" onClick={() => setPhase('ask')}>Тайлбар засах</button>
          </div>
          {quota && <p className="ai-quota">Өнөөдөр {quota.used}/{quota.max} удаа ашигласан</p>}
        </>
      )}
    </section>
  );
}

function PreviewItem({ task: t, selected, onToggle, today }: { task: Task; selected: Set<string>; onToggle: (t: Task, on: boolean) => void; today: string }) {
  const on = selected.has(t.id);
  return (
    <li className={on ? 'ai-item' : 'ai-item off'}>
      <label className="ai-row">
        <input type="checkbox" checked={on} onChange={(e) => onToggle(t, e.target.checked)} />
        <span className="ai-name">
          <b>{t.name}</b>
          {t.detail && <small>{t.detail}</small>}
        </span>
        <span className="ai-side">
          <span className="mono ai-dates">{fmtDate(t.start, today)}–{fmtDate(t.end, today)}</span>
          {t.notes.some((x) => x.kind === 'prompt') && <span className="chip prompt-chip"><SparkIcon size={12} />prompt</span>}
        </span>
      </label>
      {t.tasks.length > 0 && on && (
        <ul className="ai-tree nested">{t.tasks.map((c) => <PreviewItem key={c.id} task={c} selected={selected} onToggle={onToggle} today={today} />)}</ul>
      )}
    </li>
  );
}
