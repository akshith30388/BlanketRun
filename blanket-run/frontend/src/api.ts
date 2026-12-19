export type Role = 'coordinator' | 'shelter-hope' | 'shelter-haven' | 'volunteer-ava' | 'volunteer-raj';
export type Item = Record<string, any>;

export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

export const ROLE_TOKENS: Record<Role, string> = {
  coordinator: 'coordinator-demo',
  'shelter-hope': 'shelter-hope-demo',
  'shelter-haven': 'shelter-haven-demo',
  'volunteer-ava': 'volunteer-ava-demo',
  'volunteer-raj': 'volunteer-raj-demo',
};

export const ROLE_LABELS: Record<Role, string> = {
  coordinator: 'Coordinator',
  'shelter-hope': 'Hope Shelter',
  'shelter-haven': 'Haven Shelter',
  'volunteer-ava': 'Ava · Volunteer',
  'volunteer-raj': 'Raj · Volunteer',
};

export const ROLE_SUBTITLES: Record<Role, string> = {
  coordinator: 'Network Command · CO-001',
  'shelter-hope': 'Shelter Workspace · SH-001',
  'shelter-haven': 'Shelter Workspace · SH-002',
  'volunteer-ava': 'Field Runner · VO-001',
  'volunteer-raj': 'Field Runner · VO-002',
};

export async function apiCall(path: string, role: Role, method = 'GET', body?: Item) {
  if (!API_BASE_URL) {
    throw new Error('Set VITE_API_BASE_URL in frontend/.env.local');
  }
  const response = await fetch(API_BASE_URL + path, {
    method,
    headers: {
      'content-type': 'application/json',
      'x-demo-token': ROLE_TOKENS[role],
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status})`);
  }
  return data;
}
