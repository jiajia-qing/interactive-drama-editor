import type { DramaProject, NodeType } from '../types';
import { NODE_TYPE_LABEL } from '../types';

interface OutlineProps {
  project: DramaProject;
  selectedId: string | null;
  issues: string[];
  onSelect: (id: string) => void;
  onAdd: (type: NodeType) => void;
}

const ADD_TYPES: NodeType[] = ['scene', 'choice', 'ending'];

export default function Outline({ project, selectedId, issues, onSelect, onAdd }: OutlineProps) {
  return (
    <div className="panel-body">
      <div className="add-row">
        {ADD_TYPES.map((type) => (
          <button key={type} className="btn tiny" onClick={() => onAdd(type)}>
            + {NODE_TYPE_LABEL[type]}
          </button>
        ))}
      </div>

      <div className="section-title">节点大纲（{project.nodes.length}）</div>
      {project.nodes.length === 0 && <div className="empty-hint">还没有节点</div>}
      {project.nodes.map((node) => {
        const isStart = node.id === project.startNodeId;
        const preview =
          node.type === 'ending'
            ? node.endingLabel || '未命名结局'
            : `${node.links.length} 个出口`;
        return (
          <div
            key={node.id}
            className={`outline-item${node.id === selectedId ? ' selected' : ''}`}
            onClick={() => onSelect(node.id)}
          >
            <span className={`otype ${node.type}`} />
            <div className="outline-main">
              <div className="outline-title">{node.title || '未命名节点'}</div>
              <div className="outline-meta">
                {NODE_TYPE_LABEL[node.type]} · {preview}
                {isStart ? ' · 开场' : ''}
              </div>
            </div>
          </div>
        );
      })}

      {issues.length > 0 && (
        <>
          <div className="section-title">结构检查</div>
          <div className="warn-box">
            {issues.map((issue) => (
              <div key={issue}>· {issue}</div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
