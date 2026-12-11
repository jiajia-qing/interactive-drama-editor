import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { createRoot } from 'react-dom/client';
import type { DramaNode, DramaProject } from './types';
import type { ProjectComment, ProjectSummary } from './api';
import { fetchComments, fetchProjects, likeProject, postComment } from './api';
import { normalizeProject } from './storage';
import { mediaSrc } from './project';
import { pushHistory, pushLike } from './watch';
import { IconHome, IconMe } from './icons';
import './styles.css';

const LIKED_KEY = 'drama-liked';
const CAPTION_HINT = '上滑切换下一部';

type Comment = ProjectComment;

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // 本地存储不可用时忽略
  }
}

const mmss = (value: number) => {
  if (!Number.isFinite(value) || value < 0) return '0:00';
  const total = Math.floor(value);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
};

function IconComment() {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="#fff" strokeWidth="1.6">
      <path d="M20 11.6c0 4.2-3.6 7.6-8 7.6-.9 0-1.8-.1-2.6-.4L5 21l.9-3.6A7.3 7.3 0 0 1 4 11.6C4 7.4 7.6 4 12 4s8 3.4 8 7.6z" strokeLinejoin="round" />
    </svg>
  );
}

function IconHeart({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" fill={filled ? '#ff2f56' : 'none'} stroke="#fff" strokeWidth="1.6">
      <path d="M12 20s-7.4-4.6-7.4-9.4A3.9 3.9 0 0 1 12 8.1a3.9 3.9 0 0 1 7.4 2.5C19.4 15.4 12 20 12 20z" strokeLinejoin="round" />
    </svg>
  );
}

function IconShare() {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="#fff" strokeWidth="1.6">
      <path d="M14 4l7 7-7 7v-4.4c-5 .2-7.6 1.9-9 5.4-.5-6.9 3.2-10.4 9-10.8z" strokeLinejoin="round" />
    </svg>
  );
}

interface SlideProps {
  summary: ProjectSummary;
  active: boolean;
  total: number;
  onToast: (message: string) => void;
}

function Slide({ summary, active, total, onToast }: SlideProps) {
  const [project, setProject] = useState<DramaProject | null>(null);
  const [error, setError] = useState('');
  const [nodeId, setNodeId] = useState('');
  const [mediaDone, setMediaDone] = useState(false);
  const [needsTap, setNeedsTap] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [likes, setLikes] = useState(summary.likes);
  const [liked, setLiked] = useState(() => !!readJson<Record<string, boolean>>(LIKED_KEY, {})[summary.id]);
  const [scrubbing, setScrubbing] = useState(false);
  const [comments, setComments] = useState<Comment[]>([]);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [draft, setDraft] = useState('');
  const [ratio, setRatio] = useState(0);
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  // 按视频真实比例计算画面尺寸，铺满可用空间且不产生黑边
  useEffect(() => {
    const compute = () => {
      const stage = stageRef.current;
      if (!stage) return;
      const width = stage.clientWidth;
      const height = stage.clientHeight;
      if (!width || !height) return;
      const r = ratio > 0 ? ratio : 16 / 9;
      let w = width;
      let h = width / r;
      if (h > height) {
        h = height;
        w = height * r;
      }
      setBox({ w: Math.round(w), h: Math.round(h) });
    };
    compute();
    window.addEventListener('resize', compute);
    window.addEventListener('orientationchange', compute);
    return () => {
      window.removeEventListener('resize', compute);
      window.removeEventListener('orientationchange', compute);
    };
  }, [ratio, active]);

  // 只有即将进入视口的剧集才加载剧情数据
  useEffect(() => {
    if (!active || project) return;
    let cancelled = false;
    fetch(`/api/projects/${encodeURIComponent(summary.id)}`)
      .then(async (response) => {
        if (!response.ok) throw new Error('这部剧暂时无法播放');
        return response.json();
      })
      .then((data) => {
        if (cancelled) return;
        const next = normalizeProject(data);
        setProject(next);
        setNodeId(next.startNodeId);
      })
      .catch((err: Error) => !cancelled && setError(err.message));
    return () => {
      cancelled = true;
    };
  }, [active, project, summary.id]);

  // 拉到当前剧集时同步服务端评论
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    fetchComments(summary.id)
      .then((list) => !cancelled && setComments(list))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [active, summary.id]);

  // 滑到这一屏即记入浏览历史
  useEffect(() => {
    if (active) pushHistory(summary);
  }, [active, summary]);

  const node: DramaNode | null = project?.nodes.find((n) => n.id === nodeId) ?? null;
  const media = node?.mediaId ? project?.media.find((m) => m.id === node.mediaId) : undefined;
  const source = mediaSrc(media);
  const isVideo = media?.kind === 'video';
  const showActions = source ? !isVideo || mediaDone : true;

  // 切走的剧集暂停并回到开场
  useEffect(() => {
    const video = videoRef.current;
    if (!active) {
      setSheetOpen(false);
      video?.pause();
      if (video) video.currentTime = 0;
      setTime(0);
      setMediaDone(false);
      setNeedsTap(false);
      if (project) setNodeId(project.startNodeId);
      return;
    }
    if (!video) return;
    video.currentTime = 0;
    const play = video.play();
    if (play) play.catch(() => setNeedsTap(true));
  }, [active, project, nodeId]);

  const startPlay = () => {
    const video = videoRef.current;
    if (!video) return;
    setNeedsTap(false);
    video.play().catch(() => setNeedsTap(true));
  };

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) startPlay();
    else video.pause();
  };

  const seekTo = (clientX: number) => {
    const bar = barRef.current;
    const video = videoRef.current;
    if (!bar || !video || !video.duration) return;
    const rect = bar.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    video.currentTime = ratio * video.duration;
    setTime(video.currentTime);
  };

  const onBarDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    dragging.current = true;
    setScrubbing(true);
    event.currentTarget.setPointerCapture(event.pointerId);
    seekTo(event.clientX);
  };

  const onBarMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragging.current) return;
    seekTo(event.clientX);
  };

  const onBarUp = () => {
    dragging.current = false;
    setScrubbing(false);
  };

  const goTo = (target: string | null) => {
    if (!target || !project?.nodes.some((n) => n.id === target)) return;
    setMediaDone(false);
    setTime(0);
    setNodeId(target);
  };

  const restart = () => {
    if (!project) return;
    setMediaDone(false);
    setTime(0);
    setNodeId(project.startNodeId);
  };

  const toggleLike = async () => {
    if (liked) {
      onToast('你已经点过赞了');
      return;
    }
    try {
      const next = await likeProject(summary.id);
      setLikes(next);
      setLiked(true);
      const store = readJson<Record<string, boolean>>(LIKED_KEY, {});
      writeJson(LIKED_KEY, { ...store, [summary.id]: true });
      pushLike(summary);
    } catch {
      onToast('点赞失败，请稍后再试');
    }
  };

  const share = async () => {
    const url = `${window.location.origin}/play.html?id=${encodeURIComponent(summary.id)}`;
    const data = { title: summary.title, text: summary.description, url };
    if (navigator.share) {
      try {
        await navigator.share(data);
        return;
      } catch {
        // 用户取消分享时继续走复制
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      onToast('播放链接已复制');
    } catch {
      onToast('复制失败，请手动复制地址栏链接');
    }
  };

  const submitComment = async () => {
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    try {
      const { comment } = await postComment(summary.id, text);
      setComments((prev) => [comment, ...prev]);
      setDraft('');
    } catch (err) {
      onToast(err instanceof Error ? err.message : '评论发送失败');
    } finally {
      setSending(false);
    }
  };

  const percent = duration > 0 ? Math.min(100, (time / duration) * 100) : 0;

  const choices = useMemo(() => {
    if (!node) return null;
    if (node.type === 'ending') {
      return (
        <div className="short-choice-row">
          <button className="short-choice" onClick={restart}>再玩一次</button>
          <span className="short-choice-tip">结束 · 上滑看下一部</span>
        </div>
      );
    }
    const links = node.links.filter((link) => link.target && project?.nodes.some((n) => n.id === link.target));
    if (links.length === 0) return null;
    return (
      <div className="short-choice-row">
        {links.map((link) => (
          <button key={link.id} className="short-choice" onClick={() => goTo(link.target)}>
            {link.label || '继续'}
          </button>
        ))}
      </div>
    );
  }, [node, project]);

  return (
    <section className={`short${active ? ' active' : ''}`} data-id={summary.id}>
      <div className="short-stage" ref={stageRef}>
        {error && <div className="short-hint">{error}</div>}
        {!error && !project && <div className="short-hint">加载中…</div>}
        {!error && project && !node && <div className="short-hint">这部剧还没有开场节点</div>}
        {!error && project && node && (
          source ? (
            <div className="short-media" style={box ? { width: box.w, height: box.h } : undefined}>
              {isVideo ? (
                <video
                  ref={videoRef}
                  className="short-video"
                  src={source}
                  playsInline
                  preload="metadata"
                  onClick={togglePlay}
                  onLoadedMetadata={(e) => {
                    const el = e.currentTarget;
                    setDuration(el.duration || 0);
                    if (el.videoWidth && el.videoHeight) setRatio(el.videoWidth / el.videoHeight);
                  }}
                  onTimeUpdate={(e) => !dragging.current && setTime(e.currentTarget.currentTime)}
                  onEnded={() => setMediaDone(true)}
                  onPlay={() => setNeedsTap(false)}
                />
              ) : (
                <img
                  className="short-video"
                  src={source}
                  alt={node.title}
                  onLoad={(e) => {
                    const el = e.currentTarget;
                    if (el.naturalWidth && el.naturalHeight) setRatio(el.naturalWidth / el.naturalHeight);
                  }}
                />
              )}
              {node.content && <p className="short-caption">{node.content}</p>}
              {showActions && choices && <div className="short-choices">{choices}</div>}
            </div>
          ) : (
            <div className="short-text-stage">
              <p>{node.content || '（这一段还没有正文）'}</p>
              {showActions && choices && <div className="short-choices">{choices}</div>}
            </div>
          )
        )}
        {needsTap && (
          <button className="short-tap" onClick={startPlay} aria-label="播放">
            <span />
          </button>
        )}
      </div>

      <div className="short-rail">
        <button className="short-act" onClick={toggleLike}>
          <IconHeart filled={liked} />
          <span>{likes}</span>
        </button>
        <button className="short-act" onClick={() => setSheetOpen(true)}>
          <IconComment />
          <span>{comments.length}</span>
        </button>
        <button className="short-act" onClick={share}>
          <IconShare />
          <span>分享</span>
        </button>
      </div>

      {isVideo && node && (
        <div
          ref={barRef}
          className="short-bar"
          onPointerDown={onBarDown}
          onPointerMove={onBarMove}
          onPointerUp={onBarUp}
          onPointerCancel={onBarUp}
        >
          <i style={{ width: `${percent}%` }} />
          {scrubbing && <span className="short-time">{mmss(time)} / {mmss(duration)}</span>}
        </div>
      )}

      <div className="short-info">
        <div className="short-title">{summary.title}</div>
        {summary.description && <div className="short-desc">{summary.description}</div>}
        <div className="short-author">@{summary.author || '匿名'}</div>
        {total > 1 && <div className="short-tip">{CAPTION_HINT}</div>}
      </div>

      {sheetOpen && (
        <div className="sheet-mask" onClick={() => setSheetOpen(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-head">
              <span>评论 {comments.length}</span>
              <button className="sheet-close" onClick={() => setSheetOpen(false)}>关闭</button>
            </div>
            <div className="sheet-list">
              {comments.length === 0 && <div className="sheet-empty">还没有评论，说两句吧</div>}
              {comments.map((comment) => (
                <div className="sheet-item" key={comment.id}>
                  <span className="sheet-avatar">我</span>
                  <div>
                    <div className="sheet-text">{comment.text}</div>
                    <div className="sheet-time">{new Date(comment.at).toLocaleString()}</div>
                  </div>
                </div>
              ))}
            </div>
            <div className="sheet-form">
              <input
                className="sheet-input"
                value={draft}
                placeholder="说点什么…"
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') submitComment();
                }}
              />
              <button className="btn primary tiny" disabled={sending} onClick={submitComment}>
                {sending ? '发送中…' : '发送'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

function PlayerApp() {
  const [list, setList] = useState<ProjectSummary[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');
  const feedRef = useRef<HTMLDivElement>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  const notify = useCallback((message: string) => {
    setToast(message);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(''), 2000);
  }, []);

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('id');
    fetchProjects()
      .then((projects) => {
        if (projects.length === 0) {
          setError('还没有发布的剧集');
          return;
        }
        setList(projects);
        if (id) {
          const start = projects.findIndex((item) => item.id === id);
          if (start > 0) setActiveIndex(start);
        }
      })
      .catch(() => setError('暂时无法连接剧场服务'));
  }, []);

  // 打开指定剧集时滚到对应位置
  useEffect(() => {
    const feed = feedRef.current;
    if (!feed || activeIndex === 0 || list.length === 0) return;
    feed.scrollTo({ top: activeIndex * feed.clientHeight });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list.length]);

  const onScroll = () => {
    const feed = feedRef.current;
    if (!feed || feed.clientHeight === 0) return;
    const next = Math.round(feed.scrollTop / feed.clientHeight);
    if (next !== activeIndex && next >= 0 && next < list.length) setActiveIndex(next);
  };

  if (error) {
    return <div className="short-state">{error}</div>;
  }

  return (
    <>
      <div className="short-feed" ref={feedRef} onScroll={onScroll}>
        {list.map((item, index) => (
          <Slide
            key={item.id}
            summary={item}
            total={list.length}
            active={index === activeIndex}
            onToast={notify}
          />
        ))}
        {list.length === 0 && <div className="short-state">正在加载…</div>}
        {toast && <div className="toast">{toast}</div>}
      </div>

      <nav className="tabbar tabbar-play">
        <button
          className="active"
          onClick={() => {
            window.location.href = '/';
          }}
        >
          <IconHome />
          <span>首页</span>
        </button>
        <button
          onClick={() => {
            window.location.href = '/?tab=me';
          }}
        >
          <IconMe />
          <span>我的</span>
        </button>
      </nav>
    </>
  );
}

createRoot(document.getElementById('root') as HTMLElement).render(<PlayerApp />);
