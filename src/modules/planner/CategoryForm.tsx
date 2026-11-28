import { CategoryIcon } from '../../app/CategoryIcon';
import { useState, type FormEvent } from 'react';
import { CATEGORY_ICONS, type Category } from '../../../core/planner';
import { ColorSwatches } from './ColorSwatches';

/** Pick one type: used in the goal form and when moving a goal to another type. */
export function CategoryChips({ categories, value, onChange }: { categories: Category[]; value: string; onChange: (id: string) => void }) {
  return (
    <div className="cat-chips" role="radiogroup" aria-label="Төрөл">
      {categories.map((c) => (
        <button key={c.id} type="button" role="radio" aria-checked={value === c.id} style={{ '--c': `var(--g${c.color % 6})` } as React.CSSProperties}
          onClick={() => onChange(c.id)}><CategoryIcon name={c.icon} size={18} />{c.name}</button>
      ))}
    </div>
  );
}

export type CategoryDraft = Pick<Category, 'name' | 'icon' | 'color'>;

/** Create or edit a type: name, icon, colour. */
export function CategoryForm({ initial, submitLabel, onSave, onCancel }: {
  initial: CategoryDraft; submitLabel: string; onSave: (c: CategoryDraft) => void; onCancel: () => void;
}) {
  const [name, setName] = useState(initial.name);
  const [icon, setIcon] = useState(initial.icon);
  const [color, setColor] = useState(initial.color);
  const [err, setErr] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setErr('Төрлийн нэрийг бичнэ үү.');
    onSave({ name: name.trim(), icon, color });
  };
  return (
    <form className="panel" onSubmit={submit}>
      <div className="field"><label htmlFor="cat-name">Нэр</label>
        <input id="cat-name" type="text" autoFocus maxLength={40} placeholder="Жишээ: Freelance" value={name} onChange={(e) => setName(e.target.value)} /></div>
      <div className="field"><label>Дүрс</label>
        <div className="icon-grid" role="radiogroup" aria-label="Дүрс">
          {CATEGORY_ICONS.map((i) => (
            <button key={i} type="button" role="radio" aria-checked={icon === i} aria-label={i} className="icon-pick" onClick={() => setIcon(i)}><CategoryIcon name={i} /></button>
          ))}
        </div></div>
      <div className="field"><label>Өнгө</label><ColorSwatches value={color} onChange={setColor} /></div>
      <div className="err" role="alert">{err}</div>
      <div className="row"><button className="btn primary" type="submit">{submitLabel}</button><button className="btn" type="button" onClick={onCancel}>Болих</button></div>
    </form>
  );
}
