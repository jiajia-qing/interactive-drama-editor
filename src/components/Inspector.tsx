import { useEffect, useState } from 'react';
import type { ChoiceLink, DramaNode, DramaProject } from '../types';
import { NODE_TYPE_LABEL } from '../types';
import { mediaSrc } from '../project';

type MetaPatch = Partial<Pick<DramaProject, 'title' | 'description' | 'author' | 'cover'>>;

interface InspectorProps {
  project: DramaProject;
  node: DramaNode | null;
  onUpdate: (patch: Partial<DramaNode>) => void;
  onDelete: () => void;
  onSetStart: () => void;
  onAddLink: () => void;
  onUpdateLink: (linkId: string, patch: Partial<ChoiceLink>) => void;
  onRemoveLink: (linkId: string) => void;
  onAttachMedia: (mediaId: string | null) => void;
  onUpdateMeta: (patch: MetaPatch) => void;
}

interface TextFieldProps {
  label: string;
  value: string;
  placeholder?: string;
  multiline?: boolean;
  onCommit: (value: string) => void;
}

function TextField({ label, value, placeholder, multiline, onCommit }: TextFieldProps) {
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    setDraft(value);
  }, [value]);

  const commit = () => {
    if (draft !== value) onCommit(draft);
  };

  return (
    <div className="field">
      <label>{label}</label>
      {multiline ? (
        <textarea
          className="textarea"
          value={draft}
          placeholder={placeholder}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
        />
      ) : (
        <input
          className="input"
          value={draft}
          placeholder={placeholder}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
          }}
        />
      )}
    </div>
  );
}

function ProjectMetaFields({ project, onUpdateMeta }: { project: DramaProject; onUpdateMeta: (patch: MetaPatch) => void }) {
  const covers = project.media.filter((media) => media.kind === 'image');
  const coverValues = covers.map((media) => mediaSrc(media));
  const currentCover = project.cover ?? '';
  const hasCurrent = !!currentCover && !coverValues.includes(currentCover);

  return (
    <>
      <div className="section-title">前台展示</div>
      <TextField
        label="作者"
        value={project.author ?? ''}
        placeholder="匿名"
        onCommit={(author) => onUpdateMeta({ author: author.trim() || '匿名' })}
      />
      <div className="field">
        <label>封面（从图片素材中选择）</label>
        <select
          className="select"
          value={currentCover}
          onChange={(e) => onUpdateMeta({ cover: e.target.value })}
        >
          <option value="">使用默认封面</option>
          {hasCurrent && <option value={currentCover}>当前封面</option>}
          {covers.map((media) => (
            <option key={media.id} value={mediaSrc(media)}>
              {media.name}
            </option>
          ))}
        </select>
      </div>
      {currentCover && <img className="media-thumb meta-cover" src={currentCover} alt="封面预览" />}
      <div className="tip-box">封面与作者会显示在观众前台的两列卡片上，发布后生效。</div>
    </>
  );
}

export default function Inspector({
  project,
  node,
  onUpdate,
  onDelete,
  onSetStart,
  onAddLink,
  onUpdateLink,
  onRemoveLink,
  onAttachMedia,
  onUpdateMeta,
}: InspectorProps) {
  if (!node) {
    return (
      <div className="panel-body">
        <div className="section-title">作品信息</div>
        <TextField label="作品名称" value={project.title} onCommit={(title) => onUpdateMeta({ title })} />
        <TextField
          label="简介"
          value={project.description}
          multiline
          onCommit={(description) => onUpdateMeta({ description })}
        />
        <ProjectMetaFields project={project} onUpdateMeta={onUpdateMeta} />
        <div className="empty-hint">在画布或大纲中选择一个节点后即可编辑内容。</div>
        <div className="section-title">节点类型说明</div>
        <div className="legend">
          <div><span className="otype scene" /> 剧情片段：播放内容后自动/手动继续</div>
          <div><span className="otype choice" /> 分支选择：给观众多个选项</div>
          <div><span className="otype ending" /> 结局：流程终点，计入结局统计</div>
        </div>
      </div>
    );
  }

  const isStart = node.id === project.startNodeId;
  const mediaOptions = project.media;

  return (
    <div className="panel-body">
      <div className="inspector-head">
        <span className={`badge ${node.type}`}>{NODE_TYPE_LABEL[node.type]}</span>
        {isStart && <span className="start-flag">开场节点</span>}
      </div>

      <TextField label="节点标题" value={node.title} onCommit={(title) => onUpdate({ title })} />
      <TextField
        label="正文 / 旁白"
        value={node.content}
        multiline
        placeholder="写下这一段剧情……"
        onCommit={(content) => onUpdate({ content })}
      />

      <div className="field">
        <label>节点类型</label>
        <select
          className="select"
          value={node.type}
          onChange={(e) => {
            const type = e.target.value as DramaNode['type'];
            onUpdate(type === 'ending' ? { type, links: [] } : { type });
          }}
        >
          {(Object.keys(NODE_TYPE_LABEL) as DramaNode['type'][]).map((type) => (
            <option key={type} value={type}>
              {NODE_TYPE_LABEL[type]}
            </option>
          ))}
        </select>
      </div>

      <div className="field">
        <label>挂载素材</label>
        <select
          className="select"
          value={node.mediaId ?? ''}
          onChange={(e) => onAttachMedia(e.target.value || null)}
        >
          <option value="">不使用素材</option>
          {mediaOptions.map((media) => (
            <option key={media.id} value={media.id}>
              {media.kind === 'video' ? '[视频] ' : '[图片] '}
              {media.name}
            </option>
          ))}
        </select>
      </div>

      {node.type === 'ending' ? (
        <>
          <TextField
            label="结局名称"
            value={node.endingLabel}
            placeholder="例如：重逢结局"
            onCommit={(endingLabel) => onUpdate({ endingLabel })}
          />
          <div className="tip-box">播放走到该节点时，会在「结局统计」里 +1。</div>
        </>
      ) : (
        <>
          <div className="section-title row-between">
            <span>出口与选项（{node.links.length}）</span>
            <button className="btn tiny" onClick={onAddLink}>+ 添加出口</button>
          </div>
          {node.links.length === 0 && <div className="empty-hint">还没有出口，也可以从节点右侧圆点拖线到目标节点。</div>}
          {node.links.map((link) => (
            <div className="link-card" key={link.id}>
              <TextField
                label="按钮文案"
                value={link.label}
                placeholder={node.type === 'scene' ? '继续' : '选项文案'}
                onCommit={(label) => onUpdateLink(link.id, { label })}
              />
              <div className="field">
                <label>跳转到</label>
                <select
                  className="select"
                  value={link.target ?? ''}
                  onChange={(e) => onUpdateLink(link.id, { target: e.target.value || null })}
                >
                  <option value="">未连接</option>
                  {project.nodes
                    .filter((n) => n.id !== node.id)
                    .map((n) => (
                      <option key={n.id} value={n.id}>
                        {NODE_TYPE_LABEL[n.type]} · {n.title || '未命名'}
                      </option>
                    ))}
                </select>
              </div>
              <button className="btn ghost tiny" onClick={() => onRemoveLink(link.id)}>删除出口</button>
            </div>
          ))}
        </>
      )}

      <div className="btn-row">
        {!isStart && node.type !== 'ending' && (
          <button className="btn" onClick={onSetStart}>设为开场节点</button>
        )}
        {!isStart && (
          <button className="btn danger" onClick={onDelete}>删除节点</button>
        )}
      </div>

      <ProjectMetaFields project={project} onUpdateMeta={onUpdateMeta} />
    </div>
  );
}
