export interface ProjectSummary {
  id: string;
  title: string;
  author: string;
  description: string;
  cover: string;
  likes: number;
  commentCount?: number;
  updatedAt: string;
  createdAt?: string;
  nodeCount: number;
}

export const playUrl = (id: string) => `/play.html?id=${encodeURIComponent(id)}`;

export async function fetchProjects(): Promise<ProjectSummary[]> {
  const response = await fetch('/api/projects');
  if (!response.ok) throw new Error(`加载失败（${response.status}）`);
  return (await response.json()) as ProjectSummary[];
}

export async function likeProject(id: string): Promise<number> {
  const response = await fetch(`/api/projects/${encodeURIComponent(id)}/like`, { method: 'POST' });
  if (!response.ok) throw new Error('点赞失败');
  const data = (await response.json()) as { likes: number };
  return data.likes;
}

export interface ProjectComment {
  id: string;
  text: string;
  at: number;
}

export async function fetchComments(id: string): Promise<ProjectComment[]> {
  const response = await fetch(`/api/projects/${encodeURIComponent(id)}/comments`);
  if (!response.ok) throw new Error(`评论加载失败（${response.status}）`);
  return (await response.json()) as ProjectComment[];
}

export async function postComment(
  id: string,
  text: string,
): Promise<{ comment: ProjectComment; count: number }> {
  const response = await fetch(`/api/projects/${encodeURIComponent(id)}/comments`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  });
  if (!response.ok) {
    const detail = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(detail.error || '评论发送失败');
  }
  return (await response.json()) as { comment: ProjectComment; count: number };
}
