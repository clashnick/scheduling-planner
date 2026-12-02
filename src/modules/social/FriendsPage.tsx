import { useEffect, useState, type FormEvent } from 'react';
import { goalStats, isGoalComplete } from '../../../core/planner';
import { nameOf, relationTo, USERNAME, type Profile } from '../../../core/social';
import { SearchIcon } from '../../app/icons';
import { href, type FriendsTab } from '../../app/useHashRoute';
import { noteTime } from '../planner/Notes';
import { DeadlineChip } from '../planner/parts';
import { Timeline } from '../planner/Timeline';
import { Avatar } from './Avatar';
import type { SocialState } from './useSocial';

/** Friends screen: people (profile, search, requests, friends) · goals shared with me · partner feed. */
export function FriendsPage({ social, tab, today, signedIn }: { social: SocialState; tab: FriendsTab; today: string; signedIn: boolean }) {
  if (!signedIn) {
    return <div className="empty"><b>Найзууд</b>Найз нэмж, зорилгоо хуваалцахын тулд <a href={href.auth}>нэвтэрнэ үү</a>.</div>;
  }
  const tabs: [FriendsTab, string, number][] = [
    ['people', 'Найзууд', social.friends.incoming.length],
    ['shared', 'Хуваалцсан', 0],
    ['feed', 'Мэдээ', social.unseenFeed],
  ];
  return (
    <>
      <nav className="seg" aria-label="Найзууд">
        {tabs.map(([t, label, n]) => (
          <a key={t} href={href.friends(t)} className={tab === t ? 'on' : undefined} aria-current={tab === t ? 'page' : undefined}>
            {label}{n > 0 && <span className="seg-badge">{n}</span>}
          </a>
        ))}
      </nav>
      {social.error && <div className="banner error-banner" role="alert">{social.error}</div>}
      {tab === 'people' && <People social={social} />}
      {tab === 'shared' && <Shared social={social} today={today} />}
      {tab === 'feed' && <Feed social={social} today={today} />}
    </>
  );
}

// ------------------------------------------------------------------ people

function People({ social }: { social: SocialState }) {
  const { profile, friends, members, shared } = social;
  const [q, setQ] = useState('');
  const [results, setResults] = useState<Profile[] | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 3 || !social.api) { setResults(null); return; }
    const t = setTimeout(() => { social.api!.search(term).then(setResults, () => setResults([])); }, 350);
    return () => clearTimeout(t);
  }, [q, social.api]);

  const sharedCount = (id: string) =>
    [...members.values()].filter((ids) => ids.includes(id)).length + shared.filter((s) => s.owner.id === id).length;

  return (
    <>
      {profile && <ProfileCard social={social} />}

      <section className="card soc-card">
        <h3>Найз нэмэх</h3>
        <label className="search-box">
          <SearchIcon />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Хэрэглэгчийн нэр, жишээ нь bat_99"
            autoCapitalize="off" autoCorrect="off" spellCheck={false} aria-label="Хэрэглэгч хайх" />
        </label>
        {q.trim().length > 0 && q.trim().length < 3 && <p className="subtle">Дор хаяж 3 тэмдэгт бичнэ үү.</p>}
        {results && results.length === 0 && <p className="subtle">Олдсонгүй. Найзаасаа яг хэрэглэгчийн нэрийг нь асуугаарай.</p>}
        {results && results.length > 0 && (
          <ul className="people">
            {results.map((p) => {
              const rel = relationTo(p.id, social.api!.me, friends);
              return (
                <li key={p.id}>
                  <Avatar name={p.display_name} username={p.username} />
                  <span className="person"><b>{nameOf(p)}</b><small>@{p.username}</small></span>
                  {rel === 'none' && <button className="btn primary small" onClick={() => void social.act((a) => a.request(p.id))}>Нэмэх</button>}
                  {rel === 'sent' && <span className="chip">Хүсэлт илгээсэн</span>}
                  {rel === 'received' && <button className="btn primary small" onClick={() => void social.act((a) => a.accept(p.id))}>Зөвшөөрөх</button>}
                  {rel === 'friend' && <span className="chip ok">Найз</span>}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {friends.incoming.length > 0 && (
        <section className="card soc-card attention">
          <h3>Танд ирсэн хүсэлт <span className="count-pill">{friends.incoming.length}</span></h3>
          <ul className="people">
            {friends.incoming.map(({ profile: p }) => (
              <li key={p.id}>
                <Avatar name={p.display_name} username={p.username} />
                <span className="person"><b>{nameOf(p)}</b><small>@{p.username}</small></span>
                <button className="btn primary small" onClick={() => void social.act((a) => a.accept(p.id))}>Зөвшөөрөх</button>
                <button className="btn small" onClick={() => void social.act((a) => a.remove(p.id))}>Татгалзах</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {friends.outgoing.length > 0 && (
        <section className="card soc-card">
          <h3>Илгээсэн хүсэлт</h3>
          <ul className="people">
            {friends.outgoing.map(({ profile: p }) => (
              <li key={p.id}>
                <Avatar name={p.display_name} username={p.username} />
                <span className="person"><b>{nameOf(p)}</b><small>@{p.username} · хүлээгдэж байна</small></span>
                <button className="btn small" onClick={() => void social.act((a) => a.remove(p.id))}>Цуцлах</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card soc-card">
        <h3>Найзууд <span className="count-pill">{friends.friends.length}</span></h3>
        {friends.friends.length === 0 ? (
          <p className="subtle">Одоогоор найз алга. Дээрээс хэрэглэгчийн нэрээр нь хайж нэмээрэй, эсвэл өөрийн нэрээ найздаа хэлээрэй.</p>
        ) : (
          <ul className="people">
            {friends.friends.map(({ profile: p }) => {
              const n = sharedCount(p.id);
              return (
                <li key={p.id}>
                  <Avatar name={p.display_name} username={p.username} />
                  <span className="person"><b>{nameOf(p)}</b><small>@{p.username}{n > 0 ? ` · ${n} зорилго хуваалцсан` : ''}</small></span>
                  {confirm === p.id ? (
                    <span className="row-acts">
                      <button className="btn danger small" onClick={() => { setConfirm(null); void social.act((a) => a.remove(p.id)); }}>Хасах</button>
                      <button className="btn small" onClick={() => setConfirm(null)}>Болих</button>
                    </span>
                  ) : (
                    <button className="btn text small" aria-label={`${nameOf(p)}-г найзаас хасах`} onClick={() => setConfirm(p.id)}>Хасах</button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {confirm && <p className="subtle">Найзаас хасвал хоорондоо хуваалцсан зорилгууд бас хаагдана.</p>}
      </section>
    </>
  );
}

function ProfileCard({ social }: { social: SocialState }) {
  const p = social.profile!;
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(p.display_name);
  const [user, setUser] = useState(p.username);
  const [disc, setDisc] = useState(p.discoverable);
  const [err, setErr] = useState('');
  const auto = /^user_[0-9a-f]{10}$/.test(p.username);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    const u = user.trim().toLowerCase();
    if (!USERNAME.test(u)) return setErr('Нэр 3–24 тэмдэгт: зөвхөн жижиг латин үсэг, тоо, _ байна.');
    if (name.trim().length > 60) return setErr('Харагдах нэр 60 тэмдэгтээс ихгүй.');
    setErr('');
    const ok = await social.act((a) => a.updateProfile({ username: u, display_name: name.trim(), discoverable: disc }));
    if (ok) setEditing(false);
  };

  return (
    <section className="card soc-card me-card">
      <div className="me-row">
        <Avatar name={p.display_name} username={p.username} size={52} />
        <span className="person"><b>{nameOf(p)}</b><small>@{p.username}</small></span>
        {!editing && <button className="btn small" onClick={() => { setEditing(true); setName(p.display_name); setUser(p.username); setDisc(p.discoverable); }}>Засах</button>}
      </div>
      {auto && !editing && (
        <p className="hint">Найзууд тань таныг олохын тулд <b>хэрэглэгчийн нэрээ</b> сонгоорой. <button className="btn text small" onClick={() => setEditing(true)}>Одоо сонгох</button></p>
      )}
      {editing && (
        <form className="me-form" onSubmit={save} noValidate>
          <div className="field"><label htmlFor="me-name">Харагдах нэр</label>
            <input id="me-name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="Жишээ нь Мандуул" /></div>
          <div className="field"><label htmlFor="me-user">Хэрэглэгчийн нэр</label>
            <div className="at-input"><span>@</span><input id="me-user" value={user} maxLength={24} autoCapitalize="off" autoCorrect="off" spellCheck={false}
              onChange={(e) => setUser(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))} /></div>
            <small className="subtle">Жижиг латин үсэг, тоо, _ · 3–24 тэмдэгт</small></div>
          <label className="toggle-row">
            <span><b>Хайлтад гарах</b><small>Нэрийн эхний хэсгээр хайхад таныг олно. Унтраалттай үед зөвхөн яг нэрээр олдоно.</small></span>
            <button type="button" role="switch" aria-checked={disc} className={disc ? 'switch on' : 'switch'} onClick={() => setDisc((v) => !v)} aria-label="Хайлтад гарах" />
          </label>
          {err && <p className="auth-error" role="alert">{err}</p>}
          <div className="row">
            <button className="btn primary small" type="submit">Хадгалах</button>
            <button className="btn small" type="button" onClick={() => { setEditing(false); setErr(''); }}>Болих</button>
          </div>
        </form>
      )}
    </section>
  );
}

// ------------------------------------------------------------------ shared with me

function Shared({ social, today }: { social: SocialState; today: string }) {
  if (!social.shared.length) {
    return <div className="empty"><b>Хуваалцсан зорилго алга</b>Найз тань зорилгоо танд хуваалцахад энд гарна. Та ч гэсэн өөрийн зорилгын ⋯ цэснээс «Найзтай хуваалцах»-ыг дарж болно.</div>;
  }
  return (
    <div className="goals">
      {social.shared.map(({ goal: g, owner }) => {
        const s = goalStats(g, today);
        return (
          <a key={g.id} className="shared-card" href={href.shared(g.id)} style={{ '--c': `var(--g${g.color % 6})` } as React.CSSProperties}>
            <div className="shared-owner"><Avatar name={owner.display_name} username={owner.username} size={28} /><span>{nameOf(owner)}</span></div>
            <h3>{g.name}</h3>
            <div className="meta">
              <DeadlineChip stats={s} complete={isGoalComplete(g)} />
              {s.late > 0 && <span className="chip late">{s.late} ажил хоцорсон</span>}
              {s.soon > 0 && <span className="chip soon">{s.soon} ажил дөхсөн</span>}
            </div>
            <Timeline start={g.start} end={g.deadline} today={today} done={isGoalComplete(g)} compact />
            <div className="shared-progress"><span style={{ width: `${s.percent}%` }} /></div>
            <small className="subtle">{s.done}/{s.total} ажил дууссан · {s.percent}%</small>
          </a>
        );
      })}
    </div>
  );
}

// ------------------------------------------------------------------ feed

export function FeedList({ items, today, empty }: { items: SocialState['feed']; today: string; empty: string }) {
  if (!items.length) return <p className="subtle feed-empty">{empty}</p>;
  return (
    <ol className="feed">
      {items.map((i) => (
        <li key={i.key} className={`feed-item tone-${i.tone}`}>
          <span className="feed-dot" aria-hidden />
          <div>
            <p><b>{i.who}</b> · {i.text}</p>
            <small>{i.goalId ? <a href={href.shared(i.goalId)}>{i.goalName}</a> : i.goalName} · {noteTime(i.at, today)}</small>
          </div>
        </li>
      ))}
    </ol>
  );
}

function Feed({ social, today }: { social: SocialState; today: string }) {
  const { markFeedSeen } = social;
  useEffect(() => { markFeedSeen(); }, [markFeedSeen]);
  return (
    <section className="card soc-card">
      <h3>Найзуудын мэдээ</h3>
      <FeedList items={social.feed} today={today}
        empty="Найзууд тань хуваалцсан зорилгоо хойшлуулах, дуусгах, хугацаа хэтрүүлэхэд энд харагдана." />
    </section>
  );
}
