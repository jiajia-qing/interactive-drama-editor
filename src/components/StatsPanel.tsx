import type { DramaProject, EndingStats } from '../types';

interface StatsPanelProps {
  project: DramaProject;
  stats: EndingStats;
  onReset: () => void;
}

export default function StatsPanel({ project, stats, onReset }: StatsPanelProps) {
  const endings = project.nodes.filter((n) => n.type === 'ending');
  const reached = endings.reduce((sum, node) => sum + (stats.endings[node.id] ?? 0), 0);
  const max = Math.max(1, ...endings.map((node) => stats.endings[node.id] ?? 0));

  return (
    <div className="panel-body">
      <div className="stat-cards">
        <div className="stat-card">
          <div className="stat-value">{stats.plays}</div>
          <div className="stat-label">播放次数</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{reached}</div>
          <div className="stat-label">到达结局次数</div>
        </div>
      </div>

      <div className="section-title">结局分布（{endings.length} 个结局）</div>
      {endings.length === 0 && <div className="empty-hint">还没有结局节点</div>}
      {endings.map((node) => {
        const count = stats.endings[node.id] ?? 0;
        const percent = reached > 0 ? Math.round((count / reached) * 100) : 0;
        return (
          <div className="ending-row" key={node.id}>
            <div className="ending-row-head">
              <span>{node.endingLabel || node.title || '未命名结局'}</span>
              <span className="ending-count">{count} 次 · {percent}%</span>
            </div>
            <div className="bar">
              <i style={{ width: `${Math.round((count / max) * 100)}%` }} />
            </div>
          </div>
        );
      })}

      <div className="empty-hint">
        统计保存在当前浏览器本地，与项目 ID 关联；导入其他项目后会切换到对应统计。
      </div>
      <button
        className="btn danger"
        onClick={() => {
          if (window.confirm('确定清空本项目的播放与结局统计？')) onReset();
        }}
      >
        清空统计
      </button>
    </div>
  );
}
