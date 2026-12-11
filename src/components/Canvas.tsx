import { useEffect, useRef, useState } from 'react';
import type { Dispatch, MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent, SetStateAction } from 'react';
import type { DramaNode, DramaProject } from '../types';
import { NODE_TYPE_LABEL } from '../types';
import { mediaSrc } from '../project';

export interface Viewport {
  x: number;
  y: number;
  scale: number;
}

interface CanvasProps {
  project: DramaProject;
  selectedId: string | null;
  viewport: Viewport;
  onViewportChange: Dispatch<SetStateAction<Viewport>>;
  onSelect: (id: string | null) => void;
  onMoveNode: (id: string, position: { x: number; y: number }, phase: 'start' | 'move' | 'end') => void;
  onCreateLink: (fromId: string, toId: string) => void;
  onCreateNode: (position: { x: number; y: number }, screen: { x: number; y: number }) => void;
  onNodeMenu: (nodeId: string, position: { x: number; y: number }) => void;
  focusRequest: { nodeId: string; nonce: number } | null;
}

const NODE_W = 240;
const NODE_ANCHOR_Y = 30;
const MIN_SCALE = 0.3;
const MAX_SCALE = 2;
const OFFSET = 5000;

export default function Canvas({
  project,
  selectedId,
  viewport,
  onViewportChange,
  onSelect,
  onMoveNode,
  onCreateLink,
  onCreateNode,
  onNodeMenu,
  focusRequest,
}: CanvasProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const longPressRef = useRef<number | undefined>(undefined);
  const dragRef = useRef<{
    id: string;
    px: number;
    py: number;
    nx: number;
    ny: number;
    started: boolean;
  } | null>(null);
  const panRef = useRef<{ px: number; py: number; vx: number; vy: number } | null>(null);
  const [panning, setPanning] = useState(false);
  const [linkDrag, setLinkDrag] = useState<{ fromId: string; point: { x: number; y: number } } | null>(null);

  const toWorld = (clientX: number, clientY: number) => {
    const el = wrapRef.current;
    if (!el) return { x: 0, y: 0 };
    const rect = el.getBoundingClientRect();
    return {
      x: (clientX - rect.left - viewport.x) / viewport.scale,
      y: (clientY - rect.top - viewport.y) / viewport.scale,
    };
  };

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      onViewportChange((v) => {
        const nextScale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, v.scale * (e.deltaY < 0 ? 1.1 : 0.9)));
        const wx = (px - v.x) / v.scale;
        const wy = (py - v.y) / v.scale;
        return { scale: nextScale, x: px - wx * nextScale, y: py - wy * nextScale };
      });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [onViewportChange]);

  useEffect(() => {
    if (!linkDrag) return;
    const move = (e: PointerEvent) => {
      const point = toWorld(e.clientX, e.clientY);
      setLinkDrag((current) => (current ? { ...current, point } : current));
    };
    const up = (e: PointerEvent) => {
      const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
      const targetId = el?.closest('[data-node-id]')?.getAttribute('data-node-id');
      if (targetId && targetId !== linkDrag.fromId) onCreateLink(linkDrag.fromId, targetId);
      setLinkDrag(null);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
  }, [linkDrag, onCreateLink]);

  useEffect(() => {
    if (!focusRequest) return;
    const node = project.nodes.find((n) => n.id === focusRequest.nodeId);
    const el = wrapRef.current;
    if (!node || !el) return;
    const rect = el.getBoundingClientRect();
    onViewportChange((v) => ({
      scale: v.scale,
      x: rect.width / 2 - (node.position.x + NODE_W / 2) * v.scale,
      y: rect.height / 2 - (node.position.y + 70) * v.scale,
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusRequest?.nonce]);

  const onBackgroundPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    if (e.target !== e.currentTarget && !(e.target as HTMLElement).classList.contains('canvas-layer')) return;
    onSelect(null);
    panRef.current = { px: e.clientX, py: e.clientY, vx: viewport.x, vy: viewport.y };
    setPanning(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onBackgroundPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const start = panRef.current;
    if (!start) return;
    onViewportChange((v) => ({
      ...v,
      x: start.vx + (e.clientX - start.px),
      y: start.vy + (e.clientY - start.py),
    }));
  };

  const endPan = () => {
    panRef.current = null;
    setPanning(false);
  };

  const startNodeDrag = (e: ReactPointerEvent<HTMLDivElement>, node: DramaNode) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    onSelect(node.id);
    dragRef.current = {
      id: node.id,
      px: e.clientX,
      py: e.clientY,
      nx: node.position.x,
      ny: node.position.y,
      started: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
    // 长按节点：弹出删除/添加选项菜单
    window.clearTimeout(longPressRef.current);
    longPressRef.current = window.setTimeout(() => {
      dragRef.current = null;
      onNodeMenu(node.id, { x: e.clientX, y: e.clientY });
    }, 520);
  };

  const cancelLongPress = () => {
    window.clearTimeout(longPressRef.current);
    longPressRef.current = undefined;
  };

  const onNodeDragMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    if (!drag.started) {
      if (Math.abs(e.clientX - drag.px) < 3 && Math.abs(e.clientY - drag.py) < 3) return;
      cancelLongPress();
      drag.started = true;
      onMoveNode(drag.id, { x: drag.nx, y: drag.ny }, 'start');
    }
    const dx = (e.clientX - drag.px) / viewport.scale;
    const dy = (e.clientY - drag.py) / viewport.scale;
    onMoveNode(
      drag.id,
      { x: Math.round(drag.nx + dx), y: Math.round(drag.ny + dy) },
      'move',
    );
  };

  const endNodeDrag = () => {
    cancelLongPress();
    if (!dragRef.current) return;
    dragRef.current = null;
  };

  // 双击空白处：在光标位置弹出节点类型选择
  const onBackgroundDoubleClick = (e: ReactMouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest('[data-node-id]')) return;
    if (target.closest('.zoom-bar')) return;
    const point = toWorld(e.clientX, e.clientY);
    onCreateNode(
      { x: Math.round(point.x - NODE_W / 2), y: Math.round(point.y - 60) },
      { x: e.clientX, y: e.clientY },
    );
  };

  const startLink = (e: ReactPointerEvent<HTMLDivElement>, node: DramaNode) => {
    e.stopPropagation();
    e.preventDefault();
    setLinkDrag({ fromId: node.id, point: toWorld(e.clientX, e.clientY) });
  };

  const mediaById = new Map(project.media.map((m) => [m.id, m]));
  const nodeById = new Map(project.nodes.map((n) => [n.id, n]));

  const zoomBy = (factor: number) => {
    const el = wrapRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = rect.width / 2;
    const py = rect.height / 2;
    onViewportChange((v) => {
      const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, v.scale * factor));
      const wx = (px - v.x) / v.scale;
      const wy = (py - v.y) / v.scale;
      return { scale, x: px - wx * scale, y: py - wy * scale };
    });
  };

  const fitView = () => {
    const el = wrapRef.current;
    if (!el || project.nodes.length === 0) return;
    const rect = el.getBoundingClientRect();
    const xs = project.nodes.map((n) => n.position.x);
    const ys = project.nodes.map((n) => n.position.y);
    const minX = Math.min(...xs) - 80;
    const minY = Math.min(...ys) - 80;
    const maxX = Math.max(...xs) + NODE_W + 80;
    const maxY = Math.max(...ys) + 200;
    const scale = Math.min(
      MAX_SCALE,
      Math.max(MIN_SCALE, Math.min(rect.width / (maxX - minX), rect.height / (maxY - minY))),
    );
    onViewportChange({
      scale,
      x: (rect.width - (maxX - minX) * scale) / 2 - minX * scale,
      y: (rect.height - (maxY - minY) * scale) / 2 - minY * scale,
    });
  };

  const linkSource = linkDrag ? nodeById.get(linkDrag.fromId) : null;

  return (
    <div
      ref={wrapRef}
      className={`canvas-wrap canvas-grid${panning ? ' panning' : ''}`}
      onPointerDown={onBackgroundPointerDown}
      onPointerMove={onBackgroundPointerMove}
      onPointerUp={endPan}
      onPointerCancel={endPan}
      onDoubleClick={onBackgroundDoubleClick}
    >
      <div
        className="canvas-layer"
        style={{ transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.scale})` }}
      >
        <svg
          className="edge-layer"
          style={{ left: -OFFSET, top: -OFFSET, width: OFFSET * 2, height: OFFSET * 2 }}
        >
          <defs>
            <marker id="edge-arrow" markerWidth="10" markerHeight="10" refX="8" refY="4" orient="auto">
              <path d="M0,0 L8,4 L0,8 Z" fill="#4d5a74" />
            </marker>
          </defs>
          <g transform={`translate(${OFFSET}, ${OFFSET})`}>
            {project.nodes.flatMap((node) =>
              node.links.map((link) => {
                const target = link.target ? nodeById.get(link.target) : null;
                if (!target) return null;
                const sx = node.position.x + NODE_W;
                const sy = node.position.y + NODE_ANCHOR_Y;
                const tx = target.position.x;
                const ty = target.position.y + NODE_ANCHOR_Y;
                const bend = Math.max(70, Math.abs(tx - sx) * 0.45);
                const d = `M ${sx} ${sy} C ${sx + bend} ${sy}, ${tx - bend} ${ty}, ${tx} ${ty}`;
                return (
                  <g key={link.id}>
                    <path d={d} className="edge-hit" onPointerDown={(e) => { e.stopPropagation(); onSelect(node.id); }} />
                    <path d={d} className="edge" markerEnd="url(#edge-arrow)" />
                    {link.label && (
                      <text className="edge-label" x={(sx + tx) / 2} y={(sy + ty) / 2 - 6} textAnchor="middle">
                        {link.label}
                      </text>
                    )}
                  </g>
                );
              }),
            )}
            {linkDrag && linkSource && (
              <path
                className="edge temp"
                d={`M ${linkSource.position.x + NODE_W} ${linkSource.position.y + NODE_ANCHOR_Y} C ${
                  linkSource.position.x + NODE_W + 80
                } ${linkSource.position.y + NODE_ANCHOR_Y}, ${linkDrag.point.x - 80} ${linkDrag.point.y}, ${
                  linkDrag.point.x
                } ${linkDrag.point.y}`}
              />
            )}
          </g>
        </svg>

        {project.nodes.map((node) => {
          const media = node.mediaId ? mediaById.get(node.mediaId) : undefined;
          const isStart = node.id === project.startNodeId;
          return (
            <div
              key={node.id}
              data-node-id={node.id}
              className={`node node-${node.type}${node.id === selectedId ? ' selected' : ''}`}
              style={{ left: node.position.x, top: node.position.y, width: NODE_W }}
              onPointerDown={(e) => startNodeDrag(e, node)}
              onPointerMove={onNodeDragMove}
              onPointerUp={endNodeDrag}
              onPointerCancel={endNodeDrag}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                cancelLongPress();
                onSelect(node.id);
                onNodeMenu(node.id, { x: e.clientX, y: e.clientY });
              }}
            >
              <div className="node-head">
                <span className={`badge ${node.type}`}>{NODE_TYPE_LABEL[node.type]}</span>
                <span className="node-title">{node.title || '未命名节点'}</span>
                {isStart && <span className="start-flag">开场</span>}
              </div>
              <div className="node-body">
                {media && media.kind === 'image' && (
                  <img className="node-thumb" src={mediaSrc(media)} alt={media.name} />
                )}
                {media && media.kind === 'video' && (
                  <video className="node-thumb" src={`${mediaSrc(media)}#t=0.1`} muted playsInline preload="metadata" />
                )}
                <p>{node.content || '（暂无内容）'}</p>
              </div>
              <div className="node-foot">
                {node.type === 'ending' ? (
                  <span className="ending-tag">{node.endingLabel || '结局'}</span>
                ) : (
                  <span>{node.links.length} 个出口</span>
                )}
                <span>{media ? '含素材' : ''}</span>
              </div>
              {node.type !== 'ending' && (
                <div
                  className="link-handle"
                  title="拖拽到另一个节点建立连线"
                  onPointerDown={(e) => startLink(e, node)}
                />
              )}
            </div>
          );
        })}
      </div>

      {project.nodes.length === 0 && (
        <div className="canvas-empty">画布是空的，从左侧添加剧情片段或结局</div>
      )}

      <div className="zoom-bar">
        <button className="icon-btn" onClick={() => zoomBy(0.9)} title="缩小">−</button>
        <span className="zoom-value">{Math.round(viewport.scale * 100)}%</span>
        <button className="icon-btn" onClick={() => zoomBy(1.1)} title="放大">+</button>
        <button className="icon-btn wide" onClick={fitView} title="适应画布">适应</button>
      </div>
    </div>
  );
}
