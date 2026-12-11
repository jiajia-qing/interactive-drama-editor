export type NodeType = 'scene' | 'choice' | 'ending';

export interface ChoiceLink {
  id: string;
  label: string;
  target: string | null;
}

export interface DramaNode {
  id: string;
  type: NodeType;
  title: string;
  content: string;
  mediaId: string | null;
  endingLabel: string;
  position: { x: number; y: number };
  links: ChoiceLink[];
}

export interface MediaAsset {
  id: string;
  name: string;
  kind: 'image' | 'video';
  /** 后台上传后的访问地址，如 /uploads/xxx.mp4 */
  url?: string;
  /** 后台上传不可用时的本地回退数据 */
  dataUrl?: string;
}

export interface DramaProject {
  id: string;
  title: string;
  description: string;
  author?: string;
  cover?: string;
  startNodeId: string;
  nodes: DramaNode[];
  media: MediaAsset[];
}

export interface EndingStats {
  plays: number;
  endings: Record<string, number>;
}

export const NODE_TYPE_LABEL: Record<NodeType, string> = {
  scene: '剧情片段',
  choice: '分支选择',
  ending: '结局',
};
