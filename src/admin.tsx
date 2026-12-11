import { useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { ProjectSummary } from './api';
import { fetchProjects, playUrl } from './api';
import { adminFetch } from './adminAuth';
import './styles.css';

function AdminApp() {
  const [list, setList] = useState<ProjectSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const notify = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(''), 2200);
  };

  const load = useCallback(async () => {
    try {
      const projects = await fetchProjects();
      setList(projects);
      setError('');
    } catch (err) {
      setError((err as Error).message || '无法连接后台服务');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const fullPlayUrl = (id: string) => `${window.location.origin}${playUrl(id)}`;

  const copyLink = async (id: string) => {
    try {
      await navigator.clipboard.writeText(fullPlayUrl(id));
      notify('播放链接已复制');
    } catch {
      notify('复制失败，请手动复制');
    }
  };

  const removeProject = async (item: ProjectSummary) => {
    if (!window.confirm(`确定下线《${item.title}》？观众将无法再打开该链接。`)) return;
    try {
      const response = await adminFetch(`/api/projects/${encodeURIComponent(item.id)}`, { method: 'DELETE' });
      if (!response.ok) throw new Error('下线失败');
      notify('已下线');
      load();
    } catch {
      notify('下线失败，请稍后重试');
    }
  };

  return (
    <div className="admin-page">
      <header className="admin-head">
        <div className="admin-brand">
          互动剧<span>后台</span>
        </div>
        <div className="admin-actions">
          <a className="btn primary" href="/studio.html?new=1" target="_blank" rel="noreferrer">
            + 新建剧集
          </a>
          <a className="btn" href="/index.html" target="_blank" rel="noreferrer">
            观众前台
          </a>
        </div>
      </header>

      <main className="admin-main">
        <div className="admin-title-row">
          <h1>
            已发布剧集 <span>{list.length}</span>
          </h1>
          <button className="btn ghost" onClick={load}>刷新</button>
        </div>

        {error && <div className="warn-box">{error}，请确认后台服务已启动。</div>}

        {loading ? (
          <div className="empty-hint">加载中…</div>
        ) : list.length === 0 ? (
          <div className="admin-empty">
            <p>还没有发布的剧集</p>
            <a className="btn primary" href="/studio.html?new=1">打开编辑器，发布第一部剧</a>
          </div>
        ) : (
          <div className="admin-list">
            {list.map((item) => (
              <div className="admin-item" key={item.id}>
                <div className="admin-cover">
                  {item.cover ? (
                    <img src={item.cover} alt={item.title} />
                  ) : (
                    <div className="feed-cover-ph">{item.title.slice(0, 6)}</div>
                  )}
                </div>
                <div className="admin-info">
                  <div className="admin-item-title">{item.title}</div>
                  <div className="admin-item-meta">
                    {item.author || '匿名'} · {item.nodeCount} 个节点 · ♥ {item.likes}
                  </div>
                  <div className="admin-item-time">
                    更新于 {new Date(item.updatedAt).toLocaleString()}
                  </div>
                  <div className="admin-item-link">{fullPlayUrl(item.id)}</div>
                </div>
                <div className="admin-item-actions">
                  <a className="btn tiny" href={`/studio.html?id=${item.id}`} target="_blank" rel="noreferrer">
                    编辑
                  </a>
                  <a className="btn tiny primary" href={playUrl(item.id)} target="_blank" rel="noreferrer">
                    播放
                  </a>
                  <button className="btn tiny ghost" onClick={() => copyLink(item.id)}>
                    复制链接
                  </button>
                  <button className="btn tiny danger" onClick={() => removeProject(item)}>
                    下线
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

createRoot(document.getElementById('root') as HTMLElement).render(<AdminApp />);
