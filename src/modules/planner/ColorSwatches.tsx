/** The 6 goal identity colours (--g0 … --g5 in styles.css). */
export const GOAL_COLORS = [0, 1, 2, 3, 4, 5] as const;
const NAMES = ['Ногоон цэнхэр', 'Индиго', 'Ягаан улаан', 'Цэнхэр', 'Бор', 'Чидун ногоон'];

export function ColorSwatches({ value, onChange }: { value: number; onChange: (c: number) => void }) {
  return (
    <div className="swatches" role="radiogroup" aria-label="Өнгө">
      {GOAL_COLORS.map((c) => (
        <button key={c} type="button" role="radio" aria-checked={value % 6 === c} aria-label={NAMES[c]} title={NAMES[c]}
          className="swatch" style={{ '--c': `var(--g${c})` } as React.CSSProperties} onClick={() => onChange(c)} />
      ))}
    </div>
  );
}

/** First colour no other goal uses yet; cycles when all 6 are taken. */
export function nextFreeColor(used: number[]): number {
  return GOAL_COLORS.find((c) => !used.includes(c)) ?? used.length % 6;
}
