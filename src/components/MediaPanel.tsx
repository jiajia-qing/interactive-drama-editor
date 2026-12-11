import { useRef } from 'react';
import type { MediaAsset } from '../types';
import { mediaSrc } from '../project';

interface MediaPanelProps {
  media: MediaAsset[];
  selectedNodeId: string | null;
  attachedMediaId: string | null;
  uploading: boolean;
  onAddFile: (file: File) => void;
  onDelete: (id: string) => void;
  onAttach: (id: string | null) => void;
}

export default function MediaPanel({
  media,
  selectedNodeId,
  attachedMediaId,
  uploading,
  onAddFile,
  onDelete,
  onAttach,
}: MediaPanelProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="panel-body">
      <button className="btn primary" disabled={uploading} onClick={() => inputRef.current?.click()}>
        {uploading ? '正在上传到后台…' : '上传图片 / 视频'}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept="image/*,video/*"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onAddFile(file);
          e.target.value = '';
        }}
      />
      <div className="empty-hint">
        文件会上传到后台服务器（server/uploads），项目里只保存访问地址；若已选中节点，上传后会自动挂载。
      </div>

      <div className="section-title">素材库（{media.length}）</div>
      {media.length === 0 && <div className="empty-hint">还没有素材</div>}
      <div className="media-grid">
        {media.map((asset) => (
          <div key={asset.id} className="media-card">
            {asset.kind === 'image' ? (
              <img src={mediaSrc(asset)} alt={asset.name} className="media-thumb" />
            ) : (
              <video src={mediaSrc(asset)} className="media-thumb" muted preload="metadata" />
            )}
            <div className="media-name" title={asset.name}>{asset.name}</div>
            <div className="media-actions">
              <button
                className={`btn tiny${attachedMediaId === asset.id ? ' primary' : ''}`}
                disabled={!selectedNodeId}
                onClick={() => onAttach(attachedMediaId === asset.id ? null : asset.id)}
              >
                {attachedMediaId === asset.id ? '已挂载' : '挂载'}
              </button>
              <button className="btn ghost tiny" onClick={() => onDelete(asset.id)}>删除</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
