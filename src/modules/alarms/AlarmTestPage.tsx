import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { useEffect, useState } from 'react';

/**
 * Step C: does an exact alarm fire on time with the phone locked?
 * Schedule one, lock the phone, and compare the planned time (in the text)
 * with the time the notification actually appears.
 */
type LogLine = { at: string; text: string };
const LOG_KEY = 'alarmtest.log';
const time = (d: Date) => d.toLocaleTimeString('mn-MN', { hour12: false });

function readLog(): LogLine[] {
  try { return JSON.parse(localStorage.getItem(LOG_KEY) ?? '[]') as LogLine[]; } catch { return []; }
}

export function AlarmTestPage() {
  const native = Capacitor.isNativePlatform();
  const [log, setLog] = useState<LogLine[]>(readLog);
  const [exact, setExact] = useState<string>('…');

  const add = (text: string) => setLog((l) => {
    const next = [{ at: time(new Date()), text }, ...l].slice(0, 30);
    localStorage.setItem(LOG_KEY, JSON.stringify(next));
    return next;
  });

  useEffect(() => {
    if (!native) return;
    LocalNotifications.checkExactNotificationSetting().then((s) => setExact(s.exact_alarm)).catch(() => setExact('—'));
    const subs = [
      LocalNotifications.addListener('localNotificationReceived', (n) => add(`Ирсэн (апп нээлттэй): «${n.body}»`)),
      LocalNotifications.addListener('localNotificationActionPerformed', (a) => add(`Дарсан: «${a.notification.body}»`)),
    ];
    return () => { subs.forEach((p) => p.then((s) => s.remove())); };
  }, [native]);

  const schedule = async (minutes: number) => {
    const perm = await LocalNotifications.requestPermissions();
    if (perm.display !== 'granted') return add('Мэдэгдлийн зөвшөөрөл өгөөгүй байна.');
    const at = new Date(Date.now() + minutes * 60_000);
    const res = await LocalNotifications.schedule({
      notifications: [{
        id: Math.floor(Date.now() / 1000) % 2_000_000_000,
        title: 'Сэрүүлгийн тест',
        body: `Төлөвлөсөн цаг: ${time(at)}`,
        schedule: { at, allowWhileIdle: true },
      }],
    });
    add(`${minutes} минутын дараа (${time(at)}) тавилаа.` + (res.warning ? ` Анхааруулга: ${res.warning.message}` : ''));
  };

  if (!native) {
    return <div className="empty"><b>Сэрүүлгийн тест</b>Энэ тест зөвхөн утсан дээрх апп дотор ажиллана.</div>;
  }
  return (
    <div className="panel" style={{ maxWidth: 640 }}>
      <h2>Сэрүүлгийн тест</h2>
      <p className="subtle">Тавиад утсаа түгжинэ үү. Мэдэгдэл ирсэн цагийг «Төлөвлөсөн цаг»-тай харьцуулна.</p>
      <p className="subtle">Яг цагийн сэрүүлгийн зөвшөөрөл: <b>{exact}</b></p>
      <div className="row">
        <button className="btn primary" onClick={() => schedule(1)}>1 минутын дараа</button>
        <button className="btn" onClick={() => schedule(5)}>5 минутын дараа</button>
        <button className="btn" onClick={() => schedule(30)}>30 минутын дараа</button>
        {exact !== 'granted' && (
          <button className="btn text" onClick={() => LocalNotifications.changeExactNotificationSetting().then((s) => setExact(s.exact_alarm))}>Зөвшөөрөл нээх</button>
        )}
      </div>
      <div className="hist"><h4>Тэмдэглэл</h4>
        <ul>{log.map((l, i) => <li key={i} className="sys"><span className="mono">{l.at}</span> · {l.text}</li>)}</ul>
        {log.length > 0 && <button className="btn small text" onClick={() => { localStorage.removeItem(LOG_KEY); setLog([]); }}>Цэвэрлэх</button>}
      </div>
    </div>
  );
}
