import { useEffect, useState } from 'react';
import type { MouseEvent } from 'react';
import { createRoot } from 'react-dom/client';
import type { ProjectSummary } from './api';
import { fetchProjects, likeProject, playUrl } from './api';
import type { WatchItem } from './watch';
import { formatWatchTime, pushLike, readHistory, readLikeList } from './watch';
import { IconHome, IconMe } from './icons';
import './styles.css';

const LIKED_KEY = 'drama-liked';

function loadLiked(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(LIKED_KEY);
    return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

function loadUserId() {
  try {
    const saved = localStorage.getItem('drama-user-no');
    if (saved) return saved;
    const no = String(Math.floor(100000000 + Math.random() * 899999999));
    localStorage.setItem('drama-user-no', no);
    return no;
  } catch {
    return '000000000';
  }
}

function FeedPage() {
  const [list, setList] = useState<ProjectSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [liked, setLiked] = useState<Record<string, boolean>>(loadLiked);

  useEffect(() => {
    fetchProjects()
      .then((projects) => {
        setList(projects);
        setError('');
      })
      .catch(() => setError('暂时无法连接剧场服务，请稍后再试'))
      .finally(() => setLoading(false));
  }, []);

  const handleLike = async (event: MouseEvent<HTMLButtonElement>, item: ProjectSummary) => {
    event.preventDefault();
    event.stopPropagation();
    if (liked[item.id]) return;
    try {
      const likes = await likeProject(item.id);
      setList((current) => current.map((p) => (p.id === item.id ? { ...p, likes } : p)));
      const next = { ...liked, [item.id]: true };
      setLiked(next);
      localStorage.setItem(LIKED_KEY, JSON.stringify(next));
      pushLike(item);
    } catch {
      // 点赞失败时静默处理
    }
  };

  if (error) {
    return (
      <div className="home-empty">
        <p>{error}</p>
        <button className="btn" onClick={() => window.location.reload()}>重新加载</button>
      </div>
    );
  }
  if (loading) return <div className="home-empty">正在加载…</div>;
  if (list.length === 0) {
    return (
      <div className="home-empty">
        <p>还没有发布的剧集</p>
        <span>请先到后台上传并发布你的互动剧</span>
      </div>
    );
  }

  return (
    <div className="feed">
      {list.map((item) => (
        <a className="feed-card" key={item.id} href={playUrl(item.id)}>
          <div className="feed-cover">
            {item.cover ? (
              <img src={item.cover} alt={item.title} loading="lazy" />
            ) : (
              <div className="feed-cover-ph">{item.title.slice(0, 6)}</div>
            )}
            <span className="feed-play">▶</span>
          </div>
          <div className="feed-title">{item.title}</div>
          <div className="feed-foot">
            <span className="feed-avatar">{(item.author || '匿').slice(0, 1)}</span>
            <span className="feed-author">{item.author || '匿名'}</span>
            <button
              type="button"
              className={`feed-like${liked[item.id] ? ' liked' : ''}`}
              onClick={(e) => handleLike(e, item)}
              title={liked[item.id] ? '已点赞' : '点赞'}
            >
              <span className="heart">♥</span>
              {item.likes}
            </button>
          </div>
        </a>
      ))}
    </div>
  );
}

function MePage() {
  const [tab, setTab] = useState<'history' | 'like'>('history');
  const [history, setHistory] = useState<WatchItem[]>(readHistory);
  const [likeList, setLikeList] = useState<WatchItem[]>(readLikeList);
  const [userId] = useState(loadUserId);

  useEffect(() => {
    setHistory(readHistory());
    setLikeList(readLikeList());
  }, [tab]);

  const list = tab === 'history' ? history : likeList;

  return (
    <div className="me">
      <header className="me-head">
        <div className="me-avatar">我</div>
        <div className="me-name">互动剧观众</div>
        <div className="me-id">观众号：{userId}</div>
        <div className="me-stats">
          <div>
            <b>{history.length}</b>
            <span>浏览</span>
          </div>
          <div>
            <b>{likeList.length}</b>
            <span>点赞</span>
          </div>
        </div>
      </header>

      <div className="me-tabs">
        <button className={tab === 'history' ? 'active' : ''} onClick={() => setTab('history')}>
          历史
        </button>
        <button className={tab === 'like' ? 'active' : ''} onClick={() => setTab('like')}>
          点赞
        </button>
      </div>

      {list.length === 0 ? (
        <div className="me-empty">
          {tab === 'history' ? '还没有观看记录，去首页挑一部剧吧' : '还没有点赞过的剧集'}
        </div>
      ) : (
        <div className="me-grid">
          {list.map((item) => (
            <a className="me-card" key={item.id} href={playUrl(item.id)}>
              <div className="me-cover">
                {item.cover ? (
                  <img src={item.cover} alt={item.title} loading="lazy" />
                ) : (
                  <div className="me-cover-ph">{item.title.slice(0, 4)}</div>
                )}
              </div>
              <div className="me-card-title">{item.title}</div>
              <div className="me-card-sub">{formatWatchTime(item.at)}</div>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}

function HomeApp() {
  const [tab, setTab] = useState<'home' | 'me'>(() =>
    new URLSearchParams(window.location.search).get('tab') === 'me' ? 'me' : 'home',
  );

  return (
    <div className="home">
      <div className="home-scroll">
        {tab === 'home' ? (
          <>
            <header className="home-head">
              <div className="home-brand">
                互动<span>剧场</span>
              </div>
              <div className="home-sub">选一部剧，做出你的选择</div>
            </header>
            <FeedPage />
            <footer className="home-foot">
              <span>互动剧场 · 上滑切换剧集</span>
            </footer>
          </>
        ) : (
          <MePage />
        )}
      </div>

      <nav className="tabbar">
        <button className={tab === 'home' ? 'active' : ''} onClick={() => setTab('home')}>
          <IconHome />
          <span>首页</span>
        </button>
        <button className={tab === 'me' ? 'active' : ''} onClick={() => setTab('me')}>
          <IconMe />
          <span>我的</span>
        </button>
      </nav>
    </div>
  );
}

createRoot(document.getElementById('root') as HTMLElement).render(<HomeApp />);
