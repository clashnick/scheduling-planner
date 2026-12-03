import { CategoryIcon } from '../../app/CategoryIcon';
import { useState } from 'react';
import type { Category, Goal, Note } from '../../../core/planner';
import { SparkIcon } from '../../app/icons';
import { href } from '../../app/useHashRoute';
import { CategoryTiles, catColor } from './CategoryCard';
import { CategoryForm, type CategoryDraft } from './CategoryForm';
import { nextFreeColor } from './ColorSwatches';
import { NotesButton, NotesPanel } from './Notes';

/** Бүгд: one card per type, and + to make a new type. */
export function HomePage({ categories, goals, today, onCreateCategory, onCategoryNotes }: {
  categories: Category[]; goals: Goal[]; today: string; onCreateCategory: (c: CategoryDraft) => void;
  onCategoryNotes: (categoryId: string, notes: Note[]) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [notesFor, setNotesFor] = useState<string | null>(null);
  return (
    <>
      <div className="head-row">
        <h2>Төрлүүд</h2>
        <div className="row">
          <a className="btn ai-btn" href={href.coach}><SparkIcon size={18} />AI туслах</a>
          <button className="btn primary" onClick={() => setAdding((v) => !v)}>+ Төрөл нэмэх</button>
        </div>
      </div>
      {adding && <CategoryForm initial={{ name: '', icon: 'laptop', color: nextFreeColor(categories.map((c) => c.color)) }} submitLabel="Төрөл үүсгэх"
        onSave={(c) => { setAdding(false); onCreateCategory(c); }} onCancel={() => setAdding(false)} />}
      <div className="goals">
        {categories.map((c) => {
          const mine = goals.filter((g) => g.categoryId === c.id);
          return (
            <div key={c.id} className={c.notes.length ? 'goal cat has-notes' : 'goal cat'} style={catColor(c)}>
              <div className="goal-head two">
                <a className="goal-title" href={href.category(c.id)}><span className="cat-icon"><CategoryIcon name={c.icon} size={24} /></span><h3>{c.name}</h3></a>
                <NotesButton onDark count={c.notes.length} open={notesFor === c.id} onClick={() => setNotesFor(notesFor === c.id ? null : c.id)} />
                <div className="goal-sub"><span className="mono">{mine.length} зорилго</span></div>
              </div>
              {notesFor === c.id && (
                <NotesPanel notes={c.notes} today={today} onChange={(n) => onCategoryNotes(c.id, n)} onClose={() => setNotesFor(null)} />
              )}
              <a className="goal-main" href={href.category(c.id)}><div className="goal-body"><CategoryTiles goals={mine} today={today} /></div></a>
            </div>
          );
        })}
      </div>
    </>
  );
}
