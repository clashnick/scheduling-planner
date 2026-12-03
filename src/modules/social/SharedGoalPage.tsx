import { useState } from 'react';
import { countBelow, durationDays, goalStats, isGoalComplete, sortTasks, taskState, type Task } from '../../../core/planner';
import { nameOf } from '../../../core/social';
import { NoteIcon } from '../../app/icons';
import { NotesReadOnly } from '../planner/Notes';
import { CountTile, DeadlineChip, TaskStatusChip, Tile, goalColor } from '../planner/parts';
import { Timeline } from '../planner/Timeline';
import { days, fmtDate } from '../planner/text';
import { Avatar } from './Avatar';
import { FeedList } from './FriendsPage';
import type { SocialState } from './useSocial';

/** A friend's goal, read-only: progress, tasks (any depth), notes and what happened lately. */
export function SharedGoalPage({ goalId, social, today }: { goalId: string; social: SocialState; today: string }) {
  const item = social.shared.find((s) => s.goal.id === goalId);
  if (!item) {
    return social.loading
      ? <div className="empty"><b>Ачаалж байна…</b></div>
      : <div className="empty"><b>Зорилго олдсонгүй</b>Найз тань хуваалцахаа больсон эсвэл устгасан байж магадгүй.</div>;
  }
  const { goal, owner } = item;
  const s = goalStats(goal, today);
  const recent = social.feed.filter((f) => f.goalId === goal.id).slice(0, 8);

  return (
    <>
      <div className="shared-banner">
        <Avatar name={owner.display_name} username={owner.username} size={32} />
        <span><b>{nameOf(owner)}</b>-ын зорилго · зөвхөн харах</span>
      </div>
      <div className={goal.notes.length ? 'sum-card has-notes' : 'sum-card'} style={goalColor(goal)}>
        <div className="sum-head">
          <div className="head-meta">
            <DeadlineChip stats={s} complete={isGoalComplete(goal)} />
            <span className="mono">{fmtDate(goal.start, today)} → {fmtDate(goal.deadline, today)}</span>
          </div>
        </div>
        <Timeline start={goal.start} end={goal.deadline} today={today} done={isGoalComplete(goal)} />
        <div className="tiles">
          <Tile label="Хугацаа" value={s.daysLeft >= 0 ? days(s.daysLeft) : days(-s.daysLeft)} note={s.daysLeft >= 0 ? 'үлдсэн' : 'хэтэрсэн'}
            tone={s.daysLeft < 0 ? 'bad' : undefined} />
          <CountTile note="ажил алга" rows={[{ label: 'Ажил', done: s.done, total: s.total }, { label: 'Дэд ажил', ...countBelow(goal.tasks) }]} />
          <Tile label="Хоцорсон" value={String(s.late)} note={s.soon ? `${s.soon} дөхсөн` : undefined} tone={s.late ? 'bad' : s.soon ? 'warn' : undefined} />
        </div>
        <NotesReadOnly notes={goal.notes} today={today} />
      </div>

      <div className="head-row"><h2>Ажлууд</h2></div>
      {goal.tasks.length === 0
        ? <div className="empty"><b>Ажил алга</b>Найз тань энэ зорилгод ажил нэмээгүй байна.</div>
        : <ul className="ro-tasks">{sortTasks(goal.tasks).map((t) => <ReadOnlyTask key={t.id} task={t} today={today} />)}</ul>}

      {recent.length > 0 && (
        <section className="card soc-card">
          <h3>Сүүлийн үйл явдал</h3>
          <FeedList items={recent} today={today} empty="" />
        </section>
      )}
    </>
  );
}

function ReadOnlyTask({ task: t, today }: { task: Task; today: string }) {
  const [open, setOpen] = useState(false);
  const st = taskState(t, today);
  const hasMore = t.notes.length > 0 || t.tasks.length > 0 || t.detail.trim().length > 0;
  return (
    <li className={['ro-task', t.done && 'done', st === 'soon' && 'st-soon', st === 'late' && 'st-late', t.notes.length > 0 && 'has-notes'].filter(Boolean).join(' ')}>
      <button className="ro-head" onClick={() => setOpen((v) => !v)} aria-expanded={hasMore ? open : undefined} disabled={!hasMore}>
        <span className={t.done ? 'ck on static' : 'ck static'} aria-label={t.done ? 'Дууссан' : 'Дуусаагүй'}>{t.done ? '✓' : ''}</span>
        <span className="ro-name">{t.name}</span>
        {t.notes.length > 0 && <span className="chip note-chip"><NoteIcon size={13} />{t.notes.length}</span>}
        <TaskStatusChip task={t} today={today} />
      </button>
      <div className="ro-sub">
        <span className="mono">{fmtDate(t.start, today)}–{fmtDate(t.end, today)} · {days(durationDays(t.start, t.end))}</span>
        {t.tasks.length > 0 && <span className="subtle">{t.tasks.filter((x) => x.done).length}/{t.tasks.length} дэд ажил</span>}
      </div>
      <Timeline start={t.start} end={t.end} today={today} done={t.done} compact />
      {open && (
        <div className="ro-more">
          {t.detail.trim() && <p className="ro-detail">{t.detail}</p>}
          <NotesReadOnly notes={t.notes} today={today} />
          {t.tasks.length > 0 && <ul className="ro-tasks nested">{sortTasks(t.tasks).map((c) => <ReadOnlyTask key={c.id} task={c} today={today} />)}</ul>}
        </div>
      )}
    </li>
  );
}
