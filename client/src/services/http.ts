const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

function getAuthHeaders(): Record<string, string> {
  const token = localStorage.getItem('token');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const hadToken = Boolean(localStorage.getItem('token'));
  let response: Response;

  try {
    response = await fetch(`${API_URL}${path}`, init);
  } catch {
    throw new Error('Error connecting to the server');
  }

  const data = (await response.json()) as T & { error?: string };

  if (!response.ok) {
    if (response.status === 401 && hadToken) {
      localStorage.removeItem('token');
    }
    throw new ApiError(response.status, data.error ?? 'Request failed');
  }

  return data;
}

export function getJson<T>(path: string): Promise<T> {
  return request<T>(path, {
    headers: getAuthHeaders(),
  });
}

export function postJson<T>(path: string, body: unknown): Promise<T> {
  return request<T>(path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getAuthHeaders(),
    },
    body: JSON.stringify(body),
  });
}

export function deleteJson<T>(path: string): Promise<T> {
  return request<T>(path, {
    method: 'DELETE',
    headers: getAuthHeaders(),
  });
}