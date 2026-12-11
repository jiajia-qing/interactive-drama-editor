import type { DramaNode, DramaProject, MediaAsset, NodeType } from './types';

export const mediaSrc = (asset?: MediaAsset | null) => asset?.url || asset?.dataUrl || '';

export const uid = (prefix = 'id_') =>
  prefix + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);

export function createNode(
  type: NodeType,
  position: { x: number; y: number },
  patch: Partial<DramaNode> = {},
): DramaNode {
  const base: DramaNode = {
    id: uid('n_'),
    type,
    title: type === 'ending' ? '新结局' : type === 'choice' ? '新选择' : '新片段',
    content: '',
    mediaId: null,
    endingLabel: type === 'ending' ? '结局名称' : '',
    position,
    links: [],
  };
  return { ...base, ...patch, id: patch.id ?? base.id };
}

export function createDefaultProject(): DramaProject {
  const startId = uid('n_');
  const choiceId = uid('n_');
  const endA = uid('n_');
  const endB = uid('n_');

  const nodes: DramaNode[] = [
    createNode('scene', { x: 80, y: 240 }, {
      id: startId,
      title: '雨夜重逢',
      content: '雨夜的车站，你看见一个熟悉的背影。列车进站的提示音响起，那个人似乎也在犹豫要不要回头。',
      links: [{ id: uid('l_'), label: '继续', target: choiceId }],
    }),
    createNode('choice', { x: 420, y: 240 }, {
      id: choiceId,
      title: '关键抉择',
      content: '你们之间的距离只剩十步。',
      links: [
        { id: uid('l_'), label: '追上去叫住 TA', target: endA },
        { id: uid('l_'), label: '转身走进雨里', target: endB },
      ],
    }),
    createNode('ending', { x: 760, y: 120 }, {
      id: endA,
      title: '重逢',
      content: 'TA 回过身，伞沿下的眼睛亮了一下。雨声忽然变得很远。',
      endingLabel: '重逢结局',
    }),
    createNode('ending', { x: 760, y: 360 }, {
      id: endB,
      title: '错过',
      content: '列车关上门。玻璃上映出你的脸，和一段没有说出口的话。',
      endingLabel: '错过结局',
    }),
  ];

  return {
    id: uid('p_'),
    title: '雨夜重逢',
    description: '一个关于选择与错过的短篇互动剧。',
    author: '匿名',
    cover: '',
    startNodeId: startId,
    nodes,
    media: [],
  };
}

const COL_WIDTH = 340;
const ROW_HEIGHT = 200;

/** 按最长路径分层，从左到右自动排版 */
export function autoLayout(project: DramaProject): DramaProject {
  const ids = new Set(project.nodes.map((n) => n.id));
  if (!ids.has(project.startNodeId)) return project;

  const levels = new Map<string, number>();
  levels.set(project.startNodeId, 0);
  const limit = project.nodes.length * project.nodes.length + 20;

  for (let i = 0; i < limit; i++) {
    let changed = false;
    for (const node of project.nodes) {
      const level = levels.get(node.id);
      if (level === undefined) continue;
      for (const link of node.links) {
        if (!link.target || !ids.has(link.target)) continue;
        const current = levels.get(link.target);
        const next = level + 1;
        if (current === undefined || next > current) {
          levels.set(link.target, next);
          changed = true;
        }
      }
    }
    if (!changed) break;
  }

  let maxLevel = 0;
  levels.forEach((v) => {
    if (v > maxLevel) maxLevel = v;
  });
  for (const node of project.nodes) {
    if (!levels.has(node.id)) levels.set(node.id, maxLevel + 1);
  }

  const groups = new Map<number, string[]>();
  for (const node of project.nodes) {
    const level = levels.get(node.id) ?? 0;
    const list = groups.get(level) ?? [];
    list.push(node.id);
    groups.set(level, list);
  }

  const positions = new Map<string, { x: number; y: number }>();
  groups.forEach((list, level) => {
    list.forEach((id, index) => {
      positions.set(id, {
        x: 80 + level * COL_WIDTH,
        y: 80 + index * ROW_HEIGHT,
      });
    });
  });

  return {
    ...project,
    nodes: project.nodes.map((node) => ({
      ...node,
      position: positions.get(node.id) ?? node.position,
    })),
  };
}

/** 结构检查，返回可读的问题列表 */
export function validateProject(project: DramaProject): string[] {
  const issues: string[] = [];
  const ids = new Set(project.nodes.map((n) => n.id));

  if (!ids.has(project.startNodeId)) {
    issues.push('开场节点丢失，请在右侧把某个片段设为开场');
  }

  let dangling = 0;
  for (const node of project.nodes) {
    for (const link of node.links) {
      if (link.target && !ids.has(link.target)) dangling++;
    }
  }
  if (dangling > 0) issues.push(`${dangling} 条连线指向了已删除的节点`);

  const ends = project.nodes.filter((n) => n.type === 'ending');
  if (ends.length === 0) issues.push('还没有结局节点，播放时无法收尾');

  const reachable = new Set<string>();
  const stack = [project.startNodeId];
  while (stack.length) {
    const id = stack.pop() as string;
    if (reachable.has(id) || !ids.has(id)) continue;
    reachable.add(id);
    const node = project.nodes.find((n) => n.id === id);
    node?.links.forEach((link) => {
      if (link.target) stack.push(link.target);
    });
  }
  const unreachable = project.nodes.filter((n) => !reachable.has(n.id)).length;
  if (unreachable > 0) issues.push(`${unreachable} 个节点从开场无法到达`);

  return issues;
}

export function downloadProject(project: DramaProject) {
  const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${(project.title || '互动剧').replace(/[\\/:*?"<>|]/g, '_')}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
