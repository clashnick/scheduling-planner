import { CategoryIcon } from '../../app/CategoryIcon';
import { useState } from 'react';
import { canDeleteCategory, type Category, type Goal, type Note } from '../../../core/planner';
import { CategoryTiles, catColor } from './CategoryCard';
import { CategoryForm, type CategoryDraft } from './CategoryForm';
import { NotesButton, NotesPanel } from './Notes';
import type { NewGoal } from './forms';
import { GoalsPage } from './GoalsPage';

type Mode = 'idle' | 'more' | 'edit' | 'confirm-delete' | 'notes';

/** One type: its summary, then its goals. Same pattern as a goal screen, one level up. */
export function CategoryPage({ category, categories, goals, today, onSave, onDelete, onCreateGoal, onColorChange, onGoalNotes }: {
  category: Category; categories: Category[]; goals: Goal[]; today: string;
  onSave: (c: Partial<Category>) => void; onDelete: () => void; onCreateGoal: (g: NewGoal) => void; onColorChange: (goalId: string, color: number) => void;
  onGoalNotes: (goalId: string, notes: Note[]) => void;
}) {
  const [mode, setMode] = useState<Mode>('idle');
  const mine = goals.filter((g) => g.categoryId === category.id);
  const del = canDeleteCategory(goals, category.id);
  const close = () => setMode('idle');
  return (
    <>
      <div className={category.notes.length ? 'sum-card has-notes' : 'sum-card'} style={catColor(category)}>
        <div className="sum-head"><span className="cat-icon"><CategoryIcon name={category.icon} /></span><b>{category.name}</b><span className="mono">{mine.length} зорилго</span>
          <NotesButton count={category.notes.length} open={mode === 'notes'} onClick={() => setMode(mode === 'notes' ? 'idle' : 'notes')} /></div>
        {mode === 'notes' && <NotesPanel notes={category.notes} today={today} onChange={(notes) => onSave({ ...category, notes })} onClose={close} />}
        <CategoryTiles goals={mine} today={today} />
        {(mode === 'idle' || mode === 'more' || mode === 'notes') && (
          <div className="task-actions">
            <button className="act" onClick={() => setMode('edit')}>Засах</button>
            <button className="act more" aria-expanded={mode === 'more'} aria-label="Бусад үйлдэл" onClick={() => setMode(mode === 'more' ? 'idle' : 'more')}>⋯</button>
          </div>
        )}
        {mode === 'more' && <div className="task-actions sub"><button className="act danger" onClick={() => setMode('confirm-delete')}>Төрөл устгах</button></div>}
        <div className="task-forms">
          {mode === 'edit' && <CategoryForm initial={category} submitLabel="Хадгалах" onSave={(c) => { close(); onSave(c); }} onCancel={close} />}
          {mode === 'confirm-delete' && (del.ok ? (
            <div className="confirm"><span>«{category.name}» төрлийг устгах уу?</span>
              <button className="btn danger small" onClick={onDelete}>Тийм, устга</button>
              <button className="btn small" onClick={close}>Болих</button></div>
          ) : (
            <div className="banner">Энэ төрөлд <b>{del.count} зорилго</b> байна. Эхлээд тэдгээрийг өөр төрөл рүү шилжүүлэх эсвэл устгана уу.
              <div className="row" style={{ marginTop: 8 }}><button className="btn small" onClick={close}>Ойлголоо</button></div></div>
          ))}
        </div>
      </div>
      <GoalsPage goals={mine} allGoals={goals} categoryId={category.id} categories={categories} today={today} onCreate={onCreateGoal} onColorChange={onColorChange} onNotesChange={onGoalNotes} />
    </>
  );
}
