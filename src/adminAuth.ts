const ADMIN_KEY = 'drama-admin-password';

export const getAdminPassword = () => {
  try {
    return localStorage.getItem(ADMIN_KEY) || '';
  } catch {
    return '';
  }
};

export const setAdminPassword = (password: string) => {
  try {
    localStorage.setItem(ADMIN_KEY, password);
  } catch {
    // 存储不可用时忽略
  }
};

/** 后台写操作的统一请求：自动带上密码，遇到 401 时提示输入并重试一次 */
export async function adminFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const send = () => {
    const headers = new Headers(init.headers);
    const password = getAdminPassword();
    if (password) headers.set('x-admin-password', password);
    return fetch(input, { ...init, headers });
  };

  const response = await send();
  if (response.status !== 401) return response;

  const next = window.prompt('请输入后台密码') || '';
  if (!next) return response;
  setAdminPassword(next);
  return send();
}
