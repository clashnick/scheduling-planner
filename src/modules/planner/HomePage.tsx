import { CategoryIcon } from '../../app/CategoryIcon';
import { useState } from 'react';
import type { Category, Goal } from '../../../core/planner';
import { href } from '../../app/useHashRoute';
import { CategoryTiles, catColor } from './CategoryCard';
import { CategoryForm, type CategoryDraft } from './CategoryForm';
import { nextFreeColor } from './ColorSwatches';

/** Бүгд: one card per type, and + to make a new type. */
export function HomePage({ categories, goals, today, onCreateCategory }: {
  categories: Category[]; goals: Goal[]; today: string; onCreateCategory: (c: CategoryDraft) => void;
}) {
  const [adding, setAdding] = useState(false);
  return (
    <>
      <div className="head-row">
        <h2>Төрлүүд</h2>
        <button className="btn primary" onClick={() => setAdding((v) => !v)}>+ Төрөл нэмэх</button>
      </div>
      {adding && <CategoryForm initial={{ name: '', icon: 'laptop', color: nextFreeColor(categories.map((c) => c.color)) }} submitLabel="Төрөл үүсгэх"
        onSave={(c) => { setAdding(false); onCreateCategory(c); }} onCancel={() => setAdding(false)} />}
      <div className="goals">
        {categories.map((c) => {
          const mine = goals.filter((g) => g.categoryId === c.id);
          return (
            <a key={c.id} className="goal cat" href={href.category(c.id)} style={catColor(c)}>
              <div className="goal-head"><span className="cat-icon"><CategoryIcon name={c.icon} size={24} /></span><h3>{c.name}</h3><span className="mono">{mine.length} зорилго</span></div>
              <div className="goal-body"><CategoryTiles goals={mine} today={today} /></div>
            </a>
          );
        })}
      </div>
    </>
  );
}
