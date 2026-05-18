const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '';

type RequestOptions = RequestInit & {
  token?: string;
};

function buildUrl(path: string) {
  return `${API_BASE_URL}${path}`;
}

function isNetworkError(error: unknown) {
  return error instanceof TypeError;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}) {
  const headers = new Headers(options.headers);
  headers.set('Content-Type', 'application/json');
  if (options.token) {
    headers.set('Authorization', `Bearer ${options.token}`);
  }

  let response: Response;
  try {
    response = await fetch(buildUrl(path), {
      ...options,
      headers,
    });
  } catch (error) {
    if (isNetworkError(error)) {
      throw new Error('Сервер недоступен. Проверьте, что backend запущен.');
    }
    throw error;
  }

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || 'Ошибка запроса');
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}

export async function apiDownload(path: string, token?: string) {
  const headers = new Headers();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  let response: Response;
  try {
    response = await fetch(buildUrl(path), { headers });
  } catch (error) {
    if (isNetworkError(error)) {
      throw new Error('Сервер недоступен. Проверьте, что backend запущен.');
    }
    throw error;
  }

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || 'Ошибка загрузки');
  }
  return response.blob();
}
