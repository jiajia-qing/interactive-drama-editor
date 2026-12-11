import type { DramaNode, DramaProject, EndingStats, MediaAsset } from './types';
import { createDefaultProject, uid } from './project';

const PROJECT_KEY = 'drama-editor:project:v1';

function statsKey(projectId: string) {
  return `drama-editor:stats:${projectId}:v1`;
}

type Loose = Record<string, any>;

export function normalizeProject(raw: unknown): DramaProject {
  const data = (raw ?? {}) as Loose;
  const rawNodes: unknown[] = Array.isArray(data.nodes) ? data.nodes : [];
  const nodes: DramaNode[] = rawNodes.map((item) => {
    const n = (item ?? {}) as Loose;
    const type = n.type === 'choice' || n.type === 'ending' ? n.type : 'scene';
    return {
      id: String(n.id ?? uid('n_')),
      type,
      title: String(n.title ?? ''),
      content: String(n.content ?? ''),
      mediaId: n.mediaId ? String(n.mediaId) : null,
      endingLabel: String(n.endingLabel ?? ''),
      position: {
        x: Number(n.position?.x) || 0,
        y: Number(n.position?.y) || 0,
      },
      links: Array.isArray(n.links)
        ? n.links.map((item2: unknown) => {
            const l = (item2 ?? {}) as Loose;
            return {
              id: String(l.id ?? uid('l_')),
              label: String(l.label ?? ''),
              target: l.target ? String(l.target) : null,
            };
          })
        : [],
    };
  });

  const media: MediaAsset[] = Array.isArray(data.media)
    ? data.media
        .map((item: unknown) => {
          const m = (item ?? {}) as Loose;
          const kind = m.kind === 'video' ? 'video' : 'image';
          return {
            id: String(m.id ?? uid('m_')),
            name: String(m.name ?? '素材'),
            kind,
            url: m.url ? String(m.url) : undefined,
            dataUrl: m.dataUrl ? String(m.dataUrl) : undefined,
          } as MediaAsset;
        })
        .filter((m: MediaAsset) => !!m.url || !!m.dataUrl)
    : [];

  return {
    id: String(data.id ?? uid('p_')),
    title: String(data.title ?? '未命名互动剧'),
    description: String(data.description ?? ''),
    author: data.author ? String(data.author) : '匿名',
    cover: data.cover ? String(data.cover) : '',
    startNodeId: String(data.startNodeId ?? nodes[0]?.id ?? ''),
    nodes,
    media,
  };
}

export function loadProject(): DramaProject {
  try {
    const raw = localStorage.getItem(PROJECT_KEY);
    if (raw) {
      const project = normalizeProject(JSON.parse(raw));
      if (project.nodes.length > 0) return project;
    }
  } catch {
    // 本地数据损坏时回退到示例项目
  }
  return createDefaultProject();
}

export function saveProject(project: DramaProject) {
  try {
    localStorage.setItem(PROJECT_KEY, JSON.stringify(project));
    return true;
  } catch {
    return false;
  }
}

export function loadStats(projectId: string): EndingStats {
  try {
    const raw = localStorage.getItem(statsKey(projectId));
    if (raw) {
      const data = JSON.parse(raw) as EndingStats;
      return {
        plays: Number(data.plays) || 0,
        endings: data.endings && typeof data.endings === 'object' ? data.endings : {},
      };
    }
  } catch {
    // 忽略损坏的统计数据
  }
  return { plays: 0, endings: {} };
}

export function saveStats(projectId: string, stats: EndingStats) {
  try {
    localStorage.setItem(statsKey(projectId), JSON.stringify(stats));
  } catch {
    // 统计体积很小，忽略失败
  }
}
