/** Mongolian UI text. Domain functions return codes; this file turns them into words. */
export const errorText: Record<string, string> = {
  task_not_found: 'Ажил олдсонгүй.',
  task_done: 'Дууссан ажлыг хойшлуулах боломжгүй.',
  invalid_date: 'Огноо буруу байна.',
  end_not_later: 'Шинэ дуусах огноо одоогийнхоос хойно байх ёстой.',
  reason_required: 'Шалтгаанаа бичнэ үү.',
  end_before_start: 'Дуусах өдөр эхлэх өдрөөс өмнө байж болохгүй.',
  deadline_not_later: 'Шинэ хугацаа одоогийн дуусах хугацаанаас хойно байх ёстой.',
};

export const days = (n: number) => `${n} хоног`;

/** "3/7", or "2027/3/7" when not this year. */
export function fmtDate(d: string, today: string): string {
  const [y, m, day] = d.split('-');
  const md = `${Number(m)}/${Number(day)}`;
  return y === today.slice(0, 4) ? md : `${y}/${md}`;
}

export const WEEKDAYS = ['Да', 'Мя', 'Лх', 'Пү', 'Ба', 'Бя', 'Ня'];
