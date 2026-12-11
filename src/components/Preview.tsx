import { useEffect, useRef, useState } from 'react';
import type { DramaProject, EndingStats } from '../types';
import { NODE_TYPE_LABEL } from '../types';
import { mediaSrc } from '../project';

interface PreviewProps {
  project: DramaProject;
  stats: EndingStats;
  onClose: () => void;
  onPlay: () => void;
  onEnding: (nodeId: string) => void;
  /** 观众端独立播放页使用全屏布局 */
  standalone?: boolean;
}

export default function Preview({ project, stats, onClose, onPlay, onEnding, standalone = false }: PreviewProps) {
  const [currentId, setCurrentId] = useState(project.startNodeId);
  const [trail, setTrail] = useState<string[]>([]);
  const [mediaDone, setMediaDone] = useState(false);
  const recorded = useRef<Set<string>>(new Set());

  useEffect(() => {
    onPlay();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !standalone) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, standalone]);

  const node = project.nodes.find((n) => n.id === currentId) ?? null;
  const media = node?.mediaId ? project.media.find((m) => m.id === node.mediaId) : undefined;
  const source = mediaSrc(media);
  const hasMedia = !!source;
  const isVideo = media?.kind === 'video';
  // 视频播放结束（或本身是图片）后才出现分支选项，避免选项一直挡住画面
  const showActions = hasMedia ? !isVideo || mediaDone : true;

  useEffect(() => {
    setMediaDone(false);
  }, [currentId]);

  useEffect(() => {
    if (node && node.type === 'ending' && !recorded.current.has(node.id)) {
      recorded.current.add(node.id);
      onEnding(node.id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [node?.id]);

  const goTo = (target: string) => {
    if (!project.nodes.some((n) => n.id === target)) return;
    setTrail((prev) => [...prev, currentId]);
    setCurrentId(target);
  };

  const restart = () => {
    setTrail([]);
    setCurrentId(project.startNodeId);
  };

  const goBack = () => {
    setTrail((prev) => {
      if (prev.length === 0) return prev;
      const next = prev.slice(0, -1);
      setCurrentId(prev[prev.length - 1]);
      return next;
    });
  };

  const choiceButtons = node
    ? node.links.map((link) => {
        const valid = !!link.target && project.nodes.some((n) => n.id === link.target);
        return (
          <button
            key={link.id}
            className="choice-btn"
            disabled={!valid}
            title={valid ? '' : '目标节点未连接或已删除'}
            onClick={() => link.target && goTo(link.target)}
          >
            {link.label || (node.type === 'scene' ? '继续' : '未命名选项')}
          </button>
        );
      })
    : null;

  const endingBlock = node ? (
    <div className="ending-screen">
      <div className="ending-name">{node.endingLabel || node.title || '结局'}</div>
      <div className="ending-sub">该结局已被记录 {stats.endings[node.id] ?? 0} 次</div>
    </div>
  ) : null;

  return (
    <div
      className={standalone ? 'modal player-page' : 'modal'}
      onPointerDown={(e) => {
        if (e.target === e.currentTarget && !standalone) onClose();
      }}
    >
      <div className="preview-card">
        <div className="preview-head">
          <div className="preview-title">
            <span className="preview-tag">{standalone ? '互动剧' : '预览'}</span>
            {project.title}
          </div>
          <div className="preview-tools">
            {trail.length > 0 && (
              <button className="btn ghost tiny" onClick={goBack}>上一步</button>
            )}
            <button className="btn ghost tiny" onClick={restart}>重新开始</button>
            {standalone ? (
              <a className="btn tiny" href="/index.html">返回剧场</a>
            ) : (
              <button className="btn tiny" onClick={onClose}>退出预览</button>
            )}
          </div>
        </div>

        <div className={`preview-stage${hasMedia ? ' has-media' : ''}`}>
          {!node ? (
            <div className="preview-text">
              开场节点不存在，请回到编辑器把某个节点设为开场。
            </div>
          ) : hasMedia ? (
            <div className={`media-frame${isVideo ? ' video-frame' : ''}`}>
              {isVideo ? (
                <video
                  key={currentId}
                  className="media-el"
                  src={source}
                  controls
                  autoPlay
                  playsInline
                  onEnded={() => setMediaDone(true)}
                  onError={() => setMediaDone(true)}
                />
              ) : (
                <img className="media-el" src={source} alt={media?.name} />
              )}
              <div className={`media-overlay${showActions ? '' : ' minimal'}`}>
                {node.content && <p className="media-text">{node.content}</p>}
                {showActions && (
                  <>
                    {node.type === 'ending' && endingBlock}
                    <div className="preview-choices">
                      {node.type === 'ending' ? (
                        <>
                          <button className="choice-btn" onClick={restart}>再玩一次</button>
                          {standalone ? (
                            <a className="choice-btn ghost" href="/index.html">返回剧场</a>
                          ) : (
                            <button className="choice-btn ghost" onClick={onClose}>结束预览</button>
                          )}
                        </>
                      ) : (
                        choiceButtons
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>
          ) : (
            <>
              <div className="preview-node-type">
                {NODE_TYPE_LABEL[node.type]}
                {node.title ? ` · ${node.title}` : ''}
              </div>
              <p className="preview-text">{node.content || '（这一段还没有正文）'}</p>
              {node.type === 'ending' ? (
                <>
                  {endingBlock}
                  <div className="preview-choices">
                    <button className="choice-btn" onClick={restart}>再玩一次</button>
                    {!standalone && (
                      <button className="choice-btn ghost" onClick={onClose}>结束预览</button>
                    )}
                  </div>
                </>
              ) : (
                <div className="preview-choices">
                  {node.links.length === 0 && <div className="empty-hint">这个节点没有出口</div>}
                  {choiceButtons}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
