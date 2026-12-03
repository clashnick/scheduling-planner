import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { addDays, addNote, editNote, newestFirst, NOTE_MAX, removeNote, type Note } from '../../../core/planner';
import { NoteIcon, SparkIcon } from '../../app/icons';
import { fmtDate } from './text';

const localDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** "Өнөөдөр 09:30", "Өчигдөр 14:10", "11/28 08:05". */
export function noteTime(at: string, today: string): string {
  const d = new Date(at);
  const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const day = localDay(d);
  if (day === today) return `Өнөөдөр ${hm}`;
  if (day === addDays(today, -1)) return `Өчигдөр ${hm}`;
  return `${fmtDate(day, today)} ${hm}`;
}

/**
 * Notes button for the top-right of every card header: page icon + amber count bubble.
 * `onDark` = the header is a solid colour with white text (goal and type cards).
 */
export function NotesButton({ count, open, onClick, onDark }: { count: number; open: boolean; onClick: () => void; onDark?: boolean }) {
  const cls = ['note-btn', count > 0 && 'has', onDark && 'on-dark'].filter(Boolean).join(' ');
  return (
    <button type="button" className={cls} aria-expanded={open} onClick={(e) => { e.preventDefault(); e.stopPropagation(); onClick(); }}
      aria-label={count ? `Тэмдэглэл (${count})` : 'Тэмдэглэл нэмэх'} title="Тэмдэглэл">
      <NoteIcon size={19} />
      {count > 0 && <span className="note-count">{count}</span>}
    </button>
  );
}

/** Copy text; falls back to a hidden textarea where the Clipboard API is not allowed. */
async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* fall back */ }
  try {
    const t = document.createElement('textarea');
    t.value = text; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
    document.body.appendChild(t); t.select();
    const ok = document.execCommand('copy');
    t.remove();
    return ok;
  } catch { return false; }
}

/** A study prompt: just the text and a copy button. Paste it into ChatGPT, Claude or Gemini. */
export function PromptCard({ note, children }: { note: Note; today?: string; children?: React.ReactNode }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="prompt-card">
      <pre className="prompt-text">{note.text}</pre>
      <div className="prompt-acts">
        <button className={copied ? 'btn small primary copied' : 'btn small primary'}
          onClick={async () => { if (await copyText(note.text)) { setCopied(true); setTimeout(() => setCopied(false), 1800); } }}>
          {copied ? 'Хуулагдлаа ✓' : 'Хуулах'}
        </button>
      </div>
      {children}
    </div>
  );
}

/**
 * The notes of one goal or task, newest first, styled like sticky notes on a pad.
 * Write at the top (Ctrl/⌘ + Enter saves); each note can be edited or deleted.
 * `makePrompt`: offer a "+ Сурах prompt" button when the task has none yet.
 */
export function NotesPanel({ notes, today, onChange, onClose, makePrompt }: {
  notes: Note[]; today: string; onChange: (notes: Note[]) => void; onClose: () => void; makePrompt?: (() => string) | undefined;
}) {
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [confirm, setConfirm] = useState<string | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { box.current?.focus(); }, []);

  const now = () => new Date().toISOString();
  const save = () => {
    const next = addNote(notes, draft, now(), crypto.randomUUID());
    if (next !== notes) { onChange(next); setDraft(''); }
  };
  const saveEdit = (id: string) => { onChange(editNote(notes, id, editText, now())); setEditing(null); };
  const submitOnCtrlEnter = (fn: () => void) => (e: KeyboardEvent) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); fn(); }
    if (e.key === 'Escape') { e.preventDefault(); if (editing) setEditing(null); else onClose(); }
  };

  return (
    <section className="notes" aria-label="Тэмдэглэл">
      <header className="notes-head">
        <span className="notes-title"><NoteIcon size={18} />Тэмдэглэл{notes.length > 0 && <span className="notes-n">{notes.length}</span>}</span>
        <button className="icon-btn notes-x" aria-label="Хаах" onClick={onClose}>×</button>
      </header>

      <div className="note-compose">
        <textarea ref={box} rows={3} maxLength={NOTE_MAX} value={draft} onChange={(e) => setDraft(e.target.value)}
          onKeyDown={submitOnCtrlEnter(save)} placeholder="Юу анзаарсан, юу сурсан, юу хэцүү байсан…" aria-label="Шинэ тэмдэглэл" />
        <div className="note-compose-row">
          <span className="subtle">{draft.length > NOTE_MAX - 200 ? `${draft.length}/${NOTE_MAX}` : 'Ctrl + Enter = хадгалах'}</span>
          <button className="btn primary small" disabled={!draft.trim()} onClick={save}>Хадгалах</button>
        </div>
      </div>

      {makePrompt && !notes.some((n) => n.kind === 'prompt') && (
        <button className="btn make-prompt" onClick={() => onChange([...notes, { id: crypto.randomUUID(), text: makePrompt(), at: now(), kind: 'prompt' }])}>
          <SparkIcon size={17} />Сурах prompt үүсгэх
        </button>
      )}

      {notes.length === 0
        ? <p className="notes-empty">Одоогоор тэмдэглэл алга. Санаа, асуудал, сурсан зүйлээ энд үлдээгээрэй.</p>
        : (
          <ol className="note-list">
            {newestFirst(notes).map((n, i) => (
              <li key={n.id} className={n.kind === 'prompt' ? 'note is-prompt' : 'note'} style={{ '--tilt': `${(i % 3) - 1}` } as React.CSSProperties}>
                {n.kind === 'prompt' && editing !== n.id ? (
                  <PromptCard note={n} today={today}>
                    <div className="note-foot">
                      <span />
                      {confirm === n.id ? (
                        <span className="note-acts">
                          <span>Устгах уу?</span>
                          <button className="btn danger small" onClick={() => { onChange(removeNote(notes, n.id)); setConfirm(null); }}>Тийм</button>
                          <button className="btn small" onClick={() => setConfirm(null)}>Үгүй</button>
                        </span>
                      ) : (
                        <span className="note-acts">
                          <button className="note-link" onClick={() => { setEditing(n.id); setEditText(n.text); setConfirm(null); }}>Засах</button>
                          <button className="note-link danger" onClick={() => setConfirm(n.id)}>Устгах</button>
                        </span>
                      )}
                    </div>
                  </PromptCard>
                ) : editing === n.id ? (
                  <>
                    <textarea rows={3} autoFocus maxLength={NOTE_MAX} value={editText} onChange={(e) => setEditText(e.target.value)}
                      onKeyDown={submitOnCtrlEnter(() => saveEdit(n.id))} aria-label="Тэмдэглэл засах" />
                    <div className="note-foot">
                      <span />
                      <span className="note-acts">
                        <button className="btn small" onClick={() => setEditing(null)}>Болих</button>
                        <button className="btn primary small" onClick={() => saveEdit(n.id)}>Хадгалах</button>
                      </span>
                    </div>
                  </>
                ) : (
                  <>
                    <p className="note-text">{n.text}</p>
                    <div className="note-foot">
                      <time dateTime={n.at}>{noteTime(n.at, today)}{n.edited && <em> · засварласан</em>}</time>
                      {confirm === n.id ? (
                        <span className="note-acts">
                          <span>Устгах уу?</span>
                          <button className="btn danger small" onClick={() => { onChange(removeNote(notes, n.id)); setConfirm(null); }}>Тийм</button>
                          <button className="btn small" onClick={() => setConfirm(null)}>Үгүй</button>
                        </span>
                      ) : (
                        <span className="note-acts">
                          <button className="note-link" onClick={() => { setEditing(n.id); setEditText(n.text); setConfirm(null); }}>Засах</button>
                          <button className="note-link danger" onClick={() => setConfirm(n.id)}>Устгах</button>
                        </span>
                      )}
                    </div>
                  </>
                )}
              </li>
            ))}
          </ol>
        )}
    </section>
  );
}

/** Small amber pill: how many notes are in here (a goal and everything under it). */
export function NotesChip({ count, short }: { count: number; short?: boolean }) {
  if (!count) return null;
  return (
    <span className="chip note-chip" title={`${count} тэмдэглэл`}>
      <NoteIcon size={13} />{short ? count : `${count} тэмдэглэл`}
    </span>
  );
}

/** Someone else's notes: same sticky-note look, no editing. */
export function NotesReadOnly({ notes, today }: { notes: Note[]; today: string }) {
  if (!notes.length) return null;
  return (
    <section className="notes readonly" aria-label="Тэмдэглэл">
      <span className="notes-title"><NoteIcon size={18} />Тэмдэглэл<span className="notes-n">{notes.length}</span></span>
      <ol className="note-list">
        {newestFirst(notes).map((n, i) => (
          <li key={n.id} className={n.kind === 'prompt' ? 'note is-prompt' : 'note'} style={{ '--tilt': `${(i % 3) - 1}` } as React.CSSProperties}>
            {n.kind === 'prompt' ? <PromptCard note={n} today={today} /> : (
              <>
                <p className="note-text">{n.text}</p>
                <div className="note-foot"><time dateTime={n.at}>{noteTime(n.at, today)}{n.edited && <em> · засварласан</em>}</time></div>
              </>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
