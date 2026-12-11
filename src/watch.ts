import type { ProjectSummary } from './api';

export interface WatchItem {
  id: string;
  title: string;
  author: string;
  cover: string;
  at: number;
}

const HISTORY_KEY = 'drama-history';
const LIKE_LIST_KEY = 'drama-like-list';
const MAX_ITEMS = 60;

function readList(key: string): WatchItem[] {
  try {
    const raw = localStorage.getItem(key);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as WatchItem[]) : [];
  } catch {
    return [];
  }
}

function writeList(key: string, list: WatchItem[]) {
  try {
    localStorage.setItem(key, JSON.stringify(list.slice(0, MAX_ITEMS)));
  } catch {
    // 存储不可用时忽略
  }
}

function toItem(summary: ProjectSummary): WatchItem {
  return {
    id: summary.id,
    title: summary.title,
    author: summary.author || '匿名',
    cover: summary.cover || '',
    at: Date.now(),
  };
}

export const readHistory = () => readList(HISTORY_KEY);

/** 进入某部剧的播放时记录浏览历史（同一部剧移到最前） */
export function pushHistory(summary: ProjectSummary) {
  const list = readList(HISTORY_KEY).filter((item) => item.id !== summary.id);
  list.unshift(toItem(summary));
  writeList(HISTORY_KEY, list);
}

export const readLikeList = () => readList(LIKE_LIST_KEY);

export function pushLike(summary: ProjectSummary) {
  const list = readList(LIKE_LIST_KEY).filter((item) => item.id !== summary.id);
  list.unshift(toItem(summary));
  writeList(LIKE_LIST_KEY, list);
}

export function removeLike(id: string) {
  writeList(
    LIKE_LIST_KEY,
    readList(LIKE_LIST_KEY).filter((item) => item.id !== id),
  );
}

export function formatWatchTime(at: number) {
  const diff = Date.now() - at;
  if (diff < 60 * 1000) return '刚刚';
  if (diff < 60 * 60 * 1000) return `${Math.floor(diff / 60000)} 分钟前`;
  if (diff < 24 * 60 * 60 * 1000) return `${Math.floor(diff / 3600000)} 小时前`;
  const date = new Date(at);
  return `${date.getMonth() + 1}月${date.getDate()}日`;
}
