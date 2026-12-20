import { fetchAuthSession } from 'aws-amplify/auth';
import { DEMO_BUILD } from './auth';

export type Role =
  | 'coordinator'
  | 'collection-centre'
  | 'shelter'
  | 'volunteer'
  | 'shelter-hope'
  | 'shelter-haven'
  | 'volunteer-ava'
  | 'volunteer-raj';
export type Item = Record<string, any>;

export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

const DEMO_TOKENS: Partial<Record<Role, string>> =
  import.meta.env.VITE_DEMO_MODE === 'true'
    ? {
        coordinator: 'coordinator-demo',
        'collection-centre': 'collection-centre-demo',
        'shelter-hope': 'shelter-hope-demo',
        'shelter-haven': 'shelter-haven-demo',
        'volunteer-ava': 'volunteer-ava-demo',
        'volunteer-raj': 'volunteer-raj-demo',
      }
    : {};

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

interface ApiAuthorizationFailure {
  status: 401 | 403;
  message: string;
}

function notifyAuthorizationFailure(status: 401 | 403, message: string) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<ApiAuthorizationFailure>('blanket-run:api-auth', {
      detail: { status, message },
    }));
  }
}

export const DEMO_ROLES: Role[] = [
  'coordinator',
  'collection-centre',
  'shelter-hope',
  'shelter-haven',
  'volunteer-ava',
  'volunteer-raj',
];

export const ROLE_LABELS: Record<Role, string> = {
  coordinator: 'Coordinator',
  'collection-centre': 'Collection Centre',
  shelter: 'Shelter',
  volunteer: 'Volunteer',
  'shelter-hope': 'Hope Shelter',
  'shelter-haven': 'Haven Shelter',
  'volunteer-ava': 'Ava · Volunteer',
  'volunteer-raj': 'Raj · Volunteer',
};

export const ROLE_SUBTITLES: Record<Role, string> = {
  coordinator: 'Network Command · CO-001',
  'collection-centre': 'Collection Centre Workspace',
  shelter: 'Shelter Workspace',
  volunteer: 'Field Runner Workspace',
  'shelter-hope': 'Shelter Workspace · SH-001',
  'shelter-haven': 'Shelter Workspace · SH-002',
  'volunteer-ava': 'Field Runner · VO-001',
  'volunteer-raj': 'Field Runner · VO-002',
};

export async function getBackendMode(): Promise<boolean> {
  if (!API_BASE_URL) {
    throw new Error('Set VITE_API_BASE_URL in frontend/.env.local');
  }
  const response = await fetch(`${API_BASE_URL}/health`);
  if (!response.ok) {
    throw new Error(`Backend health check failed (${response.status})`);
  }
  const health: unknown = await response.json();
  if (
    typeof health !== 'object'
    || health === null
    || !('demoMode' in health)
    || typeof health.demoMode !== 'boolean'
  ) {
    throw new Error('Backend health response is missing its demo mode.');
  }
  return health.demoMode;
}

export async function apiCall(path: string, role: Role, method = 'GET', body?: Item) {
  if (!API_BASE_URL) {
    throw new Error('Set VITE_API_BASE_URL in frontend/.env.local');
  }
  const backendDemoMode = await getBackendMode();
  if (backendDemoMode !== DEMO_BUILD) {
    throw new Error('Frontend build mode does not match the backend demo mode.');
  }
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (DEMO_BUILD) {
    const token = DEMO_TOKENS[role];
    if (!token) {
      throw new Error('Choose a configured demo identity.');
    }
    headers['x-demo-token'] = token;
  } else {
    let session;
    try {
      session = await fetchAuthSession();
    } catch {
      const message = 'Your sign-in session has expired. Sign in again to continue.';
      notifyAuthorizationFailure(401, message);
      throw new ApiError(401, message);
    }
    const accessToken = session.tokens?.accessToken?.toString();
    if (!accessToken) {
      const message = 'Your sign-in session has expired. Sign in again to continue.';
      notifyAuthorizationFailure(401, message);
      throw new ApiError(401, message);
    }
    headers.authorization = `Bearer ${accessToken}`;
  }
  const response = await fetch(API_BASE_URL + path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  let data: Item;
  try {
    data = await response.json();
  } catch {
    throw new Error('The backend returned an invalid response.');
  }
  if (!response.ok) {
    const message = typeof data.error === 'string' ? data.error : `Request failed (${response.status})`;
    if (response.status === 401 || response.status === 403) {
      notifyAuthorizationFailure(response.status, message);
      throw new ApiError(response.status, message);
    }
    throw new ApiError(response.status, message);
  }
  return data;
}
