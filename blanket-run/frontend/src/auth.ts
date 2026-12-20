import { Amplify } from 'aws-amplify';
import { fetchAuthSession, signInWithRedirect, signOut } from 'aws-amplify/auth';
import { cognitoUserPoolsTokenProvider } from 'aws-amplify/auth/cognito';
import { CookieStorage } from 'aws-amplify/utils';
import type { Role } from './api';

export const DEMO_BUILD = import.meta.env.VITE_DEMO_MODE === 'true';

const userPoolId = import.meta.env.VITE_COGNITO_USER_POOL_ID;
const userPoolClientId = import.meta.env.VITE_COGNITO_APP_CLIENT_ID;
export const COGNITO_DOMAIN = (import.meta.env.VITE_COGNITO_DOMAIN || '')
  .replace(/^https?:\/\//, '')
  .replace(/\/$/, '');
const redirectUrl = () => `${window.location.origin}/`;
const reauthenticationRedirectUrl = () => `${redirectUrl()}?reauth=1`;

export const COGNITO_CONFIGURED = Boolean(userPoolId && userPoolClientId && COGNITO_DOMAIN);

if (COGNITO_CONFIGURED && userPoolId && userPoolClientId && COGNITO_DOMAIN) {
  Amplify.configure({
    Auth: {
      Cognito: {
        userPoolId,
        userPoolClientId,
        loginWith: {
          email: true,
          oauth: {
            domain: COGNITO_DOMAIN,
            scopes: ['openid', 'email'],
            redirectSignIn: [redirectUrl()],
            redirectSignOut: [redirectUrl(), reauthenticationRedirectUrl()],
            responseType: 'code',
          },
        },
      },
    },
  });
  cognitoUserPoolsTokenProvider.setKeyValueStorage(
    new CookieStorage({
      path: '/',
      expires: 7,
      sameSite: 'lax',
      secure: true,
    })
  );
}

const GROUP_ROLES: Record<string, Role> = {
  Coordinator: 'coordinator',
  CollectionCentre: 'collection-centre',
  Shelter: 'shelter',
  Volunteer: 'volunteer',
};

function normalizeGroups(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.filter((group): group is string => typeof group === 'string');
  }
  if (typeof value !== 'string') {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(value);
    if (Array.isArray(parsed)) {
      return parsed.filter((group): group is string => typeof group === 'string');
    }
  } catch {
    return [value];
  }
  return [];
}

export function roleFromGroups(value: unknown): Role | null {
  const roles = new Set(
    normalizeGroups(value)
      .map((group) => GROUP_ROLES[group])
      .filter((role): role is Role => Boolean(role))
  );
  return roles.size === 1 ? [...roles][0] : null;
}

export async function startCognitoLogin(): Promise<void> {
  if (!COGNITO_CONFIGURED) {
    throw new Error('Cognito sign-in is not configured for this application.');
  }
  await signInWithRedirect();
}

export async function signOutCurrentIdentity(reauthenticate = false): Promise<void> {
  await signOut({
    global: false,
    oauth: reauthenticate ? { redirectUrl: reauthenticationRedirectUrl() } : undefined,
  });
}

export async function getCurrentIdentity(): Promise<{ userId: string; role: Role | null } | null> {
  if (!COGNITO_CONFIGURED) {
    return null;
  }
  const session = await fetchAuthSession();
  const token = session.tokens?.accessToken;
  const userId = token?.payload.sub;
  if (!token || typeof userId !== 'string') {
    return null;
  }
  return {
    userId,
    role: roleFromGroups(token.payload['cognito:groups']),
  };
}
