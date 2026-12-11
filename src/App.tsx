import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import Canvas from './components/Canvas';
import type { Viewport } from './components/Canvas';
import Inspector from './components/Inspector';
import MediaPanel from './components/MediaPanel';
import Outline from './components/Outline';
import Preview from './components/Preview';
import StatsPanel from './components/StatsPanel';
import { historyReducer } from './history';
import { autoLayout, createDefaultProject, createNode, downloadProject, uid, validateProject } from './project';
import { loadProject, loadStats, normalizeProject, saveProject, saveStats } from './storage';
import { adminFetch } from './adminAuth';
import { NODE_TYPE_LABEL } from './types';
import type { ChoiceLink, DramaNode, DramaProject, EndingStats, MediaAsset, NodeType } from './types';

function TitleInput({ value, onCommit }: { value: string; onCommit: (value: string) => void }) {
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    setDraft(value);
  }, [value]);

  return (
    <input
      className="project-title"
      value={draft}
      title="修改作品名称"
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        const next = draft.trim() || '未命名互动剧';
        if (next !== value) onCommit(next);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
      }}
    />
  );
}

interface StatsState {
  projectId: string;
  stats: EndingStats;
}

export default function App() {
  const [hist, dispatch] = useReducer(
    historyReducer,
    null,
    () => ({ past: [] as DramaProject[], present: loadProject(), future: [] as DramaProject[] }),
  );
  const project = hist.present;

  const [selectedId, setSelectedId] = useState<string | null>(project.startNodeId);
  const [viewport, setViewport] = useState<Viewport>({ x: 60, y: 40, scale: 1 });
  const [focusRequest, setFocusRequest] = useState<{ nodeId: string; nonce: number } | null>(null);
  const [leftTab, setLeftTab] = useState<'outline' | 'media'>('outline');
  const [rightTab, setRightTab] = useState<'inspector' | 'stats'>('inspector');
  const [previewing, setPreviewing] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [shareLink, setShareLink] = useState<string | null>(null);
  const [nodeMenu, setNodeMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  const [createMenu, setCreateMenu] = useState<{
    position: { x: number; y: number };
    x: number;
    y: number;
  } | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  const importRef = useRef<HTMLInputElement>(null);

  const [statsState, setStatsState] = useState<StatsState>(() => ({
    projectId: hist.present.id,
    stats: loadStats(hist.present.id),
  }));

  const selectedNode = project.nodes.find((n) => n.id === selectedId) ?? null;
  const issues = validateProject(project);

  const notify = useCallback((message: string) => {
    setToast(message);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  // 后台入口：studio.html?id=xxx 载入已发布项目，studio.html?new=1 新建剧集
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const id = params.get('id');
    const isNew = params.get('new') === '1';
    if (!id && !isNew) return;
    window.history.replaceState(null, '', window.location.pathname);
    if (isNew) {
      const next = createDefaultProject();
      dispatch({ type: 'replace', project: next });
      setSelectedId(next.startNodeId);
      setViewport({ x: 60, y: 40, scale: 1 });
      notify('已新建剧集，编辑完成后点「发布到后台」');
      return;
    }
    let cancelled = false;
    fetch(`/api/projects/${encodeURIComponent(id as string)}`)
      .then(async (response) => {
        if (!response.ok) {
          const detail = (await response.json().catch(() => ({}))) as { error?: string };
          throw new Error(detail.error || `载入失败（${response.status}）`);
        }
        return response.json();
      })
      .then((data) => {
        if (cancelled) return;
        const next = normalizeProject(data);
        dispatch({ type: 'replace', project: next });
        setSelectedId(next.startNodeId);
        setViewport({ x: 60, y: 40, scale: 1 });
        notify(`已载入《${next.title}》`);
      })
      .catch((error: Error) => {
        if (!cancelled) notify(`${error.message}，请确认后台服务已启动`);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSaveError(!saveProject(project));
    }, 300);
    return () => window.clearTimeout(timer);
  }, [project]);

  useEffect(() => {
    setStatsState((current) =>
      current.projectId === project.id ? current : { projectId: project.id, stats: loadStats(project.id) },
    );
  }, [project.id]);

  useEffect(() => {
    if (statsState.projectId === project.id) saveStats(project.id, statsState.stats);
  }, [statsState, project.id]);

  useEffect(() => {
    if (selectedId && !project.nodes.some((n) => n.id === selectedId)) setSelectedId(null);
  }, [project.nodes, selectedId]);

  const mutateStats = (updater: (stats: EndingStats) => EndingStats) => {
    setStatsState((current) => ({
      projectId: project.id,
      stats: updater(current.projectId === project.id ? current.stats : loadStats(project.id)),
    }));
  };

  const commit = useCallback((updater: (p: DramaProject) => DramaProject) => {
    dispatch({ type: 'commit', updater });
  }, []);

  const moveNode = useCallback(
    (id: string, position: { x: number; y: number }, phase: 'start' | 'move' | 'end') => {
      if (phase === 'start') {
        dispatch({ type: 'checkpoint' });
        return;
      }
      if (phase === 'end') return;
      dispatch({
        type: 'live',
        updater: (p) => ({
          ...p,
          nodes: p.nodes.map((n) => (n.id === id ? { ...n, position } : n)),
        }),
      });
    },
    [],
  );

  const createLink = useCallback(
    (fromId: string, toId: string) => {
      dispatch({
        type: 'commit',
        updater: (p) => {
          const from = p.nodes.find((n) => n.id === fromId);
          if (!from || from.type === 'ending') return p;
          if (from.links.some((l) => l.target === toId)) return p;
          const label = from.links.length === 0 ? (from.type === 'scene' ? '继续' : '选项 1') : `选项 ${from.links.length + 1}`;
          return {
            ...p,
            nodes: p.nodes.map((n) =>
              n.id === fromId
                ? { ...n, links: [...n.links, { id: uid('l_'), label, target: toId }] }
                : n,
            ),
          };
        },
      });
      setSelectedId(fromId);
      setRightTab('inspector');
    },
    [],
  );

  const updateNode = (patch: Partial<DramaNode>) => {
    if (!selectedId) return;
    commit((p) => ({
      ...p,
      nodes: p.nodes.map((n) => (n.id === selectedId ? { ...n, ...patch } : n)),
    }));
  };

  const updateLink = (linkId: string, patch: Partial<ChoiceLink>) => {
    if (!selectedId) return;
    commit((p) => ({
      ...p,
      nodes: p.nodes.map((n) =>
        n.id === selectedId
          ? { ...n, links: n.links.map((l) => (l.id === linkId ? { ...l, ...patch } : l)) }
          : n,
      ),
    }));
  };

  const addLink = () => {
    if (!selectedId) return;
    commit((p) => ({
      ...p,
      nodes: p.nodes.map((n) =>
        n.id === selectedId
          ? {
              ...n,
              links: [
                ...n.links,
                {
                  id: uid('l_'),
                  label: n.type === 'scene' ? '继续' : `选项 ${n.links.length + 1}`,
                  target: null,
                },
              ],
            }
          : n,
      ),
    }));
  };

  const removeLink = (linkId: string) => {
    if (!selectedId) return;
    commit((p) => ({
      ...p,
      nodes: p.nodes.map((n) =>
        n.id === selectedId ? { ...n, links: n.links.filter((l) => l.id !== linkId) } : n,
      ),
    }));
  };

  // 双击画布空白处：弹出类型选择后新建节点
  const requestCreateNode = (position: { x: number; y: number }, screen: { x: number; y: number }) => {
    setNodeMenu(null);
    setCreateMenu({ position, x: screen.x, y: screen.y });
  };

  const createNodeAt = (type: NodeType) => {
    if (!createMenu) return;
    const node = createNode(type, createMenu.position);
    commit((p) => ({ ...p, nodes: [...p.nodes, node], startNodeId: p.startNodeId || node.id }));
    setSelectedId(node.id);
    setRightTab('inspector');
    setCreateMenu(null);
    notify(`已新建${NODE_TYPE_LABEL[type]}节点`);
  };

  const deleteNode = (id: string) => {
    if (id === project.startNodeId) {
      notify('开场节点不能删除，请先把另一个节点设为开场');
      return;
    }
    commit((p) => ({
      ...p,
      nodes: p.nodes
        .filter((n) => n.id !== id)
        .map((n) => ({ ...n, links: n.links.filter((l) => l.target !== id) })),
      startNodeId: p.startNodeId,
    }));
    setSelectedId(null);
    notify('节点已删除');
  };

  const setStartNode = () => {
    if (!selectedId) return;
    commit((p) => ({ ...p, startNodeId: selectedId }));
    notify('已设为开场节点');
  };

  const addNode = (type: NodeType) => {
    const el = document.querySelector('.canvas-wrap') as HTMLElement | null;
    const offset = (project.nodes.length % 4) * 24;
    const x = el ? Math.round((el.clientWidth / 2 - viewport.x) / viewport.scale - 120 + offset) : 320 + offset;
    const y = el ? Math.round((el.clientHeight / 2 - viewport.y) / viewport.scale - 70 + offset) : 220 + offset;
    const node = createNode(type, { x, y });
    commit((p) => ({
      ...p,
      nodes: [...p.nodes, node],
      startNodeId: p.startNodeId || node.id,
    }));
    setSelectedId(node.id);
    setRightTab('inspector');
  };

  const applyMedia = (asset: MediaAsset) => {
    const targetId = selectedId;
    commit((p) => ({
      ...p,
      media: [...p.media, asset],
      nodes: targetId
        ? p.nodes.map((n) => (n.id === targetId ? { ...n, mediaId: asset.id } : n))
        : p.nodes,
    }));
    notify(targetId ? '素材已上传并挂载到当前节点' : '素材已上传到后台素材库');
  };

  const addMedia = async (file: File) => {
    if (file.size > 300 * 1024 * 1024) {
      notify('单个素材不能超过 300MB');
      return;
    }
    const kind: MediaAsset['kind'] = file.type.startsWith('video/') ? 'video' : 'image';
    setUploading(true);
    try {
      const form = new FormData();
      form.append('file', file);
      const response = await adminFetch('/api/media', { method: 'POST', body: form });
      if (!response.ok) {
        const detail = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(detail.error || `上传失败（${response.status}）`);
      }
      const data = (await response.json()) as { url: string; name?: string; kind?: 'image' | 'video' };
      applyMedia({ id: uid('m_'), name: data.name || file.name, kind: data.kind || kind, url: data.url });
    } catch (error) {
      if (file.size > 20 * 1024 * 1024) {
        notify(`后台上传失败：${(error as Error).message}。大文件请先启动后台服务`);
      } else {
        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl = String(reader.result ?? '');
          if (!dataUrl) return;
          applyMedia({ id: uid('m_'), name: file.name, kind, dataUrl });
          notify('后台不可用，素材已改为本地内嵌');
        };
        reader.readAsDataURL(file);
      }
    } finally {
      setUploading(false);
    }
  };

  const deleteMedia = (id: string) => {
    if (!window.confirm('删除该素材？引用它的节点会失去素材。')) return;
    const asset = project.media.find((m) => m.id === id);
    commit((p) => ({
      ...p,
      media: p.media.filter((m) => m.id !== id),
      nodes: p.nodes.map((n) => (n.mediaId === id ? { ...n, mediaId: null } : n)),
    }));
    if (asset?.url?.startsWith('/uploads/')) {
      const filename = asset.url.split('/').pop();
      if (filename) {
        adminFetch(`/api/media/${encodeURIComponent(filename)}`, { method: 'DELETE' }).catch(() => {});
      }
    }
  };

  const attachMedia = (mediaId: string | null) => {
    if (!selectedId) return;
    updateNode({ mediaId });
  };

  const exportProject = () => {
    downloadProject(project);
    notify('已导出项目 JSON');
  };

  const importProject = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const next = normalizeProject(JSON.parse(String(reader.result)));
        if (next.nodes.length === 0) throw new Error('empty');
        dispatch({ type: 'replace', project: next });
        setSelectedId(next.startNodeId);
        setStatsState({ projectId: next.id, stats: loadStats(next.id) });
        setViewport({ x: 60, y: 40, scale: 1 });
        setPreviewing(false);
        notify(`已导入《${next.title}》`);
      } catch {
        notify('导入失败：不是有效的项目文件');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const newProject = () => {
    if (!window.confirm('新建项目会覆盖当前未导出的内容，确定继续？')) return;
    const next = createDefaultProject();
    dispatch({ type: 'replace', project: next });
    setSelectedId(next.startNodeId);
    setStatsState({ projectId: next.id, stats: loadStats(next.id) });
    setViewport({ x: 60, y: 40, scale: 1 });
    setPreviewing(false);
    notify('已新建示例项目');
  };

  const openPreview = () => {
    if (!project.startNodeId || !project.nodes.some((n) => n.id === project.startNodeId)) {
      notify('请先设置一个有效的开场节点');
      return;
    }
    setPreviewing(true);
  };

  const publishProject = async () => {
    if (project.nodes.length === 0) {
      notify('项目还没有节点，先添加一些剧情吧');
      return;
    }
    setPublishing(true);
    try {
      const response = await adminFetch(`/api/projects/${encodeURIComponent(project.id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(project),
      });
      if (!response.ok) {
        const detail = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(detail.error || `保存失败（${response.status}）`);
      }
      const data = (await response.json()) as { url: string };
      setShareLink(`${window.location.origin}${data.url}`);
      notify('已发布到后台');
    } catch (error) {
      notify(`发布失败：${(error as Error).message}，请确认后台服务已启动`);
    } finally {
      setPublishing(false);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      const mod = e.ctrlKey || e.metaKey;
      if (mod && (e.key === 'z' || e.key === 'Z')) {
        e.preventDefault();
        dispatch({ type: e.shiftKey ? 'redo' : 'undo' });
        return;
      }
      if (mod && (e.key === 'y' || e.key === 'Y')) {
        e.preventDefault();
        dispatch({ type: 'redo' });
        return;
      }
      if (mod && (e.key === 's' || e.key === 'S')) {
        e.preventDefault();
        downloadProject(project);
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId && !previewing) {
        e.preventDefault();
        deleteNode(selectedId);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div className="app">
      <header className="toolbar">
        <div className="brand">
          互动剧<span>编辑器</span>
        </div>
        <TitleInput
          value={project.title}
          onCommit={(title) => commit((p) => ({ ...p, title }))}
        />
        <div className="divider" />
        <button
          className="btn"
          disabled={hist.past.length === 0}
          onClick={() => dispatch({ type: 'undo' })}
          title="撤销 (Ctrl+Z)"
        >
          撤销
        </button>
        <button
          className="btn"
          disabled={hist.future.length === 0}
          onClick={() => dispatch({ type: 'redo' })}
          title="重做 (Ctrl+Shift+Z)"
        >
          重做
        </button>
        <button
          className="btn"
          onClick={() => {
            commit((p) => autoLayout(p));
            notify('已按剧情顺序自动排版');
          }}
        >
          自动布局
        </button>
        <button className="btn primary" onClick={openPreview}>
          预览播放
        </button>
        <button className="btn publish" disabled={publishing} onClick={publishProject}>
          {publishing ? '发布中…' : '发布到后台'}
        </button>

        <div className="spacer" />

        <a className="btn ghost" href="/admin.html">返回后台</a>
        <button className="btn ghost" onClick={exportProject}>导出</button>
        <button className="btn ghost" onClick={() => importRef.current?.click()}>导入</button>
        <button className="btn ghost" onClick={newProject}>新建</button>
        <input ref={importRef} type="file" accept="application/json,.json" hidden onChange={importProject} />
        <span className={`save-state${saveError ? ' error' : ''}`}>
          {saveError ? '本地保存失败，请导出备份' : '已自动保存'}
        </span>
      </header>

      <div className="workspace">
        <aside className="side">
          <div className="tabs">
            <button
              className={`tab${leftTab === 'outline' ? ' active' : ''}`}
              onClick={() => setLeftTab('outline')}
            >
              大纲
            </button>
            <button
              className={`tab${leftTab === 'media' ? ' active' : ''}`}
              onClick={() => setLeftTab('media')}
            >
              素材库
            </button>
          </div>
          {leftTab === 'outline' ? (
            <Outline
              project={project}
              selectedId={selectedId}
              issues={issues}
              onSelect={(id) => {
                setSelectedId(id);
                setRightTab('inspector');
                setFocusRequest({ nodeId: id, nonce: Date.now() });
              }}
              onAdd={addNode}
            />
          ) : (
            <MediaPanel
              media={project.media}
              selectedNodeId={selectedId}
              attachedMediaId={selectedNode?.mediaId ?? null}
              uploading={uploading}
              onAddFile={addMedia}
              onDelete={deleteMedia}
              onAttach={attachMedia}
            />
          )}
        </aside>

        <main className="canvas-area">
          <Canvas
            project={project}
            selectedId={selectedId}
            viewport={viewport}
            onViewportChange={setViewport}
            onSelect={(id) => {
              setSelectedId(id);
              if (id) setRightTab('inspector');
            }}
            onMoveNode={moveNode}
            onCreateLink={createLink}
            onCreateNode={requestCreateNode}
            onNodeMenu={(nodeId, position) => {
              setCreateMenu(null);
              setNodeMenu({ id: nodeId, x: position.x, y: position.y });
            }}
            focusRequest={focusRequest}
          />
        </main>

        {createMenu && (
          <>
            <div
              className="menu-mask"
              onPointerDown={() => setCreateMenu(null)}
              onDoubleClick={() => setCreateMenu(null)}
            />
            <div
              className="node-menu"
              style={{
                left: Math.min(createMenu.x, window.innerWidth - 168),
                top: Math.min(createMenu.y, window.innerHeight - 148),
              }}
            >
              {(['scene', 'choice', 'ending'] as NodeType[]).map((type) => (
                <button key={type} className="node-menu-item" onClick={() => createNodeAt(type)}>
                  {NODE_TYPE_LABEL[type]}
                </button>
              ))}
            </div>
          </>
        )}

        {nodeMenu && (
          <>
            <div className="menu-mask" onPointerDown={() => setNodeMenu(null)} />
            <div
              className="node-menu"
              style={{
                left: Math.min(nodeMenu.x, window.innerWidth - 168),
                top: Math.min(nodeMenu.y, window.innerHeight - 60),
              }}
            >
              <button
                className="node-menu-item danger"
                onClick={() => {
                  deleteNode(nodeMenu.id);
                  setNodeMenu(null);
                }}
              >
                删除节点
              </button>
            </div>
          </>
        )}

        <aside className="side right">
          <div className="tabs">
            <button
              className={`tab${rightTab === 'inspector' ? ' active' : ''}`}
              onClick={() => setRightTab('inspector')}
            >
              属性
            </button>
            <button
              className={`tab${rightTab === 'stats' ? ' active' : ''}`}
              onClick={() => setRightTab('stats')}
            >
              结局统计
            </button>
          </div>
          {rightTab === 'inspector' ? (
            <Inspector
              project={project}
              node={selectedNode}
              onUpdate={updateNode}
              onDelete={() => selectedId && deleteNode(selectedId)}
              onSetStart={setStartNode}
              onAddLink={addLink}
              onUpdateLink={updateLink}
              onRemoveLink={removeLink}
              onAttachMedia={attachMedia}
              onUpdateMeta={(patch) => commit((p) => ({ ...p, ...patch }))}
            />
          ) : (
            <StatsPanel
              project={project}
              stats={statsState.projectId === project.id ? statsState.stats : loadStats(project.id)}
              onReset={() => mutateStats(() => ({ plays: 0, endings: {} }))}
            />
          )}
        </aside>
      </div>

      {previewing && (
        <Preview
          project={project}
          stats={statsState.projectId === project.id ? statsState.stats : loadStats(project.id)}
          onClose={() => setPreviewing(false)}
          onPlay={() => mutateStats((s) => ({ ...s, plays: s.plays + 1 }))}
          onEnding={(id) =>
            mutateStats((s) => ({
              ...s,
              endings: { ...s.endings, [id]: (s.endings[id] ?? 0) + 1 },
            }))
          }
        />
      )}

      {shareLink && (
        <div
          className="modal"
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) setShareLink(null);
          }}
        >
          <div className="share-card">
            <div className="share-title">已发布到后台</div>
            <div className="empty-hint">
              把下面的链接发给观众，打开即可独立播放；修改后再次「发布到后台」会更新同一链接的内容。
            </div>
            <input
              className="input"
              readOnly
              value={shareLink}
              onFocus={(e) => e.currentTarget.select()}
            />
            <div className="btn-row">
              <button
                className="btn primary"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(shareLink);
                    notify('播放链接已复制');
                  } catch {
                    notify('复制失败，请手动复制链接');
                  }
                }}
              >
                复制链接
              </button>
              <button className="btn" onClick={() => window.open(shareLink, '_blank', 'noopener')}>
                打开播放页
              </button>
              <button className="btn ghost" onClick={() => setShareLink(null)}>关闭</button>
            </div>
          </div>
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
