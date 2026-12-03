import { useState, type FormEvent } from 'react';
import {
  addDays, applyPostpone, budgetInputError, diffDays, extendDeadline, isISODate, parseMoney, planPostpone,
  editDates, type Category, type Container, type Goal, type Task,
} from '../../../core/planner';
import { CategoryChips } from './CategoryForm';
import { ColorSwatches } from './ColorSwatches';
import { RangePicker, type RangeValue } from './RangePicker';
import { days, errorText, fmtDate, LEVEL, type Level } from './text';

type Done = () => void;

export type NewGoal = { name: string; categoryId: string; start: string; deadline: string; budget: number; color: number };

export function GoalForm({ today, defaultColor, categories, defaultCategoryId, onCreate, onCancel }: { today: string; defaultColor: number; categories: Category[]; defaultCategoryId: string; onCreate: (g: NewGoal) => void; onCancel: Done }) {
  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState(defaultCategoryId);
  const [color, setColor] = useState(defaultColor);
  const [range, setRange] = useState<RangeValue>({ mode: 'today', start: today, end: null });
  const [budget, setBudget] = useState('');
  const [err, setErr] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const b = parseMoney(budget);
    if (!name.trim()) return setErr('Зорилгын нэрийг бичнэ үү.');
    if (!range.start || !range.end) return setErr('Календарь дээрээс хугацаагаа сонгоно уу.');
    if (b === null) return setErr(budgetInputError(budget) ?? '');
    onCreate({ name: name.trim(), categoryId, start: range.start, deadline: range.end, budget: b, color });
  };
  return (
    <form className="panel" onSubmit={submit}>
      <div className="field"><label htmlFor="goal-name">Зорилгын нэр</label>
        <input id="goal-name" type="text" autoFocus maxLength={80} placeholder="Жишээ: IELTS 7.0 авах" value={name} onChange={(e) => setName(e.target.value)} /></div>
      <div className="field"><label>Төрөл</label><CategoryChips categories={categories} value={categoryId} onChange={setCategoryId} /></div>
      <div className="field"><label>Өнгө</label><ColorSwatches value={color} onChange={setColor} /></div>
      <div className="field"><label>Хугацаа</label><RangePicker value={range} onChange={setRange} today={today} /></div>
      <div className="field"><label htmlFor="goal-budget">Нийт төсөв, ₮ <span className="muted">(заавал биш)</span></label>
        <input id="goal-budget" type="text" inputMode="decimal" placeholder="Жишээ: 300k эсвэл 300000" value={budget} onChange={(e) => setBudget(e.target.value)} /></div>
      <div className="err" role="alert">{err}</div>
      <div className="row"><button className="btn primary" type="submit">Зорилго үүсгэх</button><button className="btn" type="button" onClick={onCancel}>Болих</button></div>
    </form>
  );
}

export type NewTask = Pick<Task, 'name' | 'detail' | 'start' | 'end' | 'budget'>;

/** New task (or subtask). Suggests starting the day after the last sibling ends. */
export function TaskForm({ level = 'task', siblings, parentStart, parentEnd, today, onCreate, onCancel }: { level?: Level; siblings: Task[]; parentStart: string; parentEnd: string; today: string; onCreate: (t: NewTask) => void; onCancel: Done }) {
  // suggest: day after the last sibling, not before today or the parent's start, never past the parent's end
  const lastEnd = siblings.reduce((m, t) => (t.end > m ? t.end : m), '');
  const floor = parentStart > today ? parentStart : today;
  let first = lastEnd && addDays(lastEnd, 1) > floor ? addDays(lastEnd, 1) : floor;
  if (first > parentEnd) first = parentEnd < parentStart ? parentStart : parentEnd;
  const suggestedEnd = addDays(first, 2) > parentEnd && parentEnd >= first ? parentEnd : addDays(first, 2);
  const [name, setName] = useState('');
  const [detail, setDetail] = useState('');
  const [range, setRange] = useState<RangeValue>({ mode: 'range', start: first, end: suggestedEnd });
  const [budget, setBudget] = useState('');
  const [err, setErr] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const b = parseMoney(budget);
    if (!name.trim()) return setErr(`${LEVEL[level].of} нэрийг бичнэ үү.`);
    if (!range.start || !range.end) return setErr('Календарь дээрээс эхлэх, дуусах өдрөө сонгоно уу.');
    if (b === null) return setErr(budgetInputError(budget, '100k эсвэл 100000') ?? '');
    onCreate({ name: name.trim(), detail: detail.trim(), start: range.start, end: range.end, budget: b });
  };
  return (
    <form className="panel" onSubmit={submit}>
      <div className="field"><label htmlFor="task-name">{LEVEL[level].of} нэр</label>
        <input id="task-name" type="text" autoFocus maxLength={100} placeholder="Жишээ: Сонсгол дээр ажиллах" value={name} onChange={(e) => setName(e.target.value)} /></div>
      <div className="field"><label htmlFor="task-detail">Дэлгэрэнгүй мэдээлэл</label>
        <textarea id="task-detail" maxLength={1500} placeholder="Юу хийх, ямар үр дүн гарах вэ?" value={detail} onChange={(e) => setDetail(e.target.value)} /></div>
      <div className="field"><label>Хугацаа</label><RangePicker value={range} onChange={setRange} today={today} /></div>
      <div className="field"><label htmlFor="task-budget">{LEVEL[level].of} төсөв, ₮ <span className="muted">(заавал биш)</span></label>
        <input id="task-budget" type="text" inputMode="decimal" placeholder="Жишээ: 100k эсвэл 100000" value={budget} onChange={(e) => setBudget(e.target.value)} /></div>
      <div className="err" role="alert">{err}</div>
      <div className="row"><button className="btn primary" type="submit">{LEVEL[level].one} нэмэх</button><button className="btn" type="button" onClick={onCancel}>Болих</button></div>
    </form>
  );
}

/** Postpone a task among its siblings. `goal` is whatever holds them: the goal, or the parent task. */
export function PostponeForm({ goal, task, today, onDone, onCancel }: { goal: Container; task: Task; today: string; onDone: (tasks: Task[]) => void; onCancel: Done }) {
  const [end, setEnd] = useState(addDays(task.end, 1));
  const [reason, setReason] = useState('');
  const [cascade, setCascade] = useState(true);
  const [err, setErr] = useState('');
  const plan = planPostpone(goal, task.id, end, cascade);
  const nameOf = (id: string) => goal.tasks.find((t) => t.id === id)?.name ?? '';
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!plan.ok) return setErr(errorText[plan.error] ?? plan.error);
    const r = applyPostpone(goal, plan.value, reason, today);
    if (!r.ok) return setErr(errorText[r.error] ?? r.error);
    onDone(r.value.tasks);
  };
  return (
    <form className="pp" onSubmit={submit}>
      <div className="field"><label htmlFor="pp-end">Шинэ дуусах огноо</label>
        <input id="pp-end" type="date" min={addDays(task.end, 1)} value={end} onChange={(e) => setEnd(e.target.value)} />
        <div className="row">{[1, 3, 5, 7].map((n) => (
          <button key={n} type="button" className="btn small" onClick={() => setEnd(addDays(task.end, n))}>+{n} өдөр</button>
        ))}</div></div>
      <div className="field"><label htmlFor="pp-reason">Хойшлуулах шалтгаан</label>
        <textarea id="pp-reason" autoFocus maxLength={500} placeholder="Яагаад хугацаа сунгаж байна вэ?" value={reason} onChange={(e) => setReason(e.target.value)} /></div>
      <label className="check"><input type="checkbox" checked={cascade} onChange={(e) => setCascade(e.target.checked)} />
        <span>Дараагийн ажлуудыг ижил хоногоор хамт шилжүүлэх</span></label>
      <div className="preview">
        {!plan.ok ? <span className="muted">{errorText[plan.error]}</span> : (<>
          <b className="mono">{fmtDate(task.start, today)} → {fmtDate(end, today)}</b> болно (+{days(plan.value.delta)}).
          {cascade && (plan.value.shifts.length ? (
            <ul>{plan.value.shifts.map((s) => (
              <li key={s.taskId}>{nameOf(s.taskId)}: <span className="mono">{fmtDate(s.from.start, today)}–{fmtDate(s.from.end, today)} → <b>{fmtDate(s.to.start, today)}–{fmtDate(s.to.end, today)}</b></span></li>
            ))}</ul>
          ) : ' Шилжүүлэх дараагийн ажил алга.')}
          {plan.value.overrunDays > 0 && <div className="warnline">Төлөвлөгөө дуусах хугацаанаас ({fmtDate(goal.deadline, today)}) {days(plan.value.overrunDays)} хэтэрнэ.</div>}
        </>)}
      </div>
      <div className="err" role="alert">{err}</div>
      <div className="row"><button className="btn primary" type="submit">Хойшлуулах</button><button className="btn" type="button" onClick={onCancel}>Болих</button></div>
    </form>
  );
}

export function ExtendForm({ goal, today, onDone, onCancel }: { goal: Goal; today: string; onDone: (g: Goal) => void; onCancel: Done }) {
  const [end, setEnd] = useState(addDays(goal.deadline, 7));
  const [reason, setReason] = useState('');
  const [err, setErr] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const r = extendDeadline(goal, end, reason, today);
    if (!r.ok) return setErr(errorText[r.error] ?? r.error);
    onDone(r.value);
  };
  return (
    <form className="pp" onSubmit={submit}>
      <div className="field"><label htmlFor="ext-end">Шинэ дуусах хугацаа <span className="mono muted">(одоо {fmtDate(goal.deadline, today)})</span></label>
        <input id="ext-end" type="date" min={addDays(goal.deadline, 1)} value={end} onChange={(e) => setEnd(e.target.value)} />
        <div className="row">{[3, 7, 14].map((n) => (
          <button key={n} type="button" className="btn small" onClick={() => setEnd(addDays(goal.deadline, n))}>+{n} өдөр</button>
        ))}</div>
        {isISODate(end) && end > goal.deadline && <span className="subtle">+{days(diffDays(end, goal.deadline))}</span>}</div>
      <div className="field"><label htmlFor="ext-reason">Хугацаа сунгах шалтгаан</label>
        <textarea id="ext-reason" autoFocus maxLength={500} placeholder="Яагаад зорилгын хугацааг сунгаж байна вэ?" value={reason} onChange={(e) => setReason(e.target.value)} /></div>
      <div className="err" role="alert">{err}</div>
      <div className="row"><button className="btn primary" type="submit">Хугацаа сунгах</button><button className="btn" type="button" onClick={onCancel}>Болих</button></div>
    </form>
  );
}

/** Correct dates in any direction. No reason, no history: for fixing a wrong entry. */
export function EditDatesForm({ start, end, today, endKey, onSave, onCancel }: {
  start: string; end: string; today: string; endKey: 'end' | 'deadline';
  onSave: (start: string, end: string) => void; onCancel: Done;
}) {
  const [range, setRange] = useState<RangeValue>({ mode: 'range', start, end });
  const [err, setErr] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!range.start || !range.end) return setErr('Эхлэх, дуусах өдрөө сонгоно уу.');
    const r = editDates({ start }, range.start, range.end, endKey);
    if (!r.ok) return setErr(errorText[r.error] ?? r.error);
    onSave(range.start, range.end);
  };
  return (
    <form className="pp" onSubmit={submit}>
      <div className="field"><label>Хугацаа засах</label><RangePicker value={range} onChange={setRange} today={today} /></div>
      <div className="subtle">Буруу оруулсан огноог засна. Шалтгаан шаардахгүй, түүхэнд бичигдэхгүй.</div>
      <div className="err" role="alert">{err}</div>
      <div className="row"><button className="btn primary" type="submit">Хадгалах</button><button className="btn" type="button" onClick={onCancel}>Болих</button></div>
    </form>
  );
}

export function BudgetForm({ label, value, onSave, onCancel }: { label: string; value: number; onSave: (n: number) => void; onCancel: Done }) {
  const [text, setText] = useState(value ? String(value) : '');
  const [err, setErr] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const n = parseMoney(text);
    if (n === null) return setErr(budgetInputError(text) ?? '');
    onSave(n);
  };
  return (
    <form className="pp" onSubmit={submit}>
      <div className="field"><label htmlFor="bud-input">{label}, ₮</label>
        <input id="bud-input" type="text" autoFocus inputMode="decimal" placeholder="Жишээ: 300k эсвэл 300000" value={text} onChange={(e) => setText(e.target.value)} /></div>
      <div className="err" role="alert">{err}</div>
      <div className="row"><button className="btn primary" type="submit">Хадгалах</button><button className="btn" type="button" onClick={onCancel}>Болих</button></div>
    </form>
  );
}
