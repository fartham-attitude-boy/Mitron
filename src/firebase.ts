import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  reauthenticateWithPopup,
  signInWithPopup,
  User,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

// Minimal Gmail scopes requested ONLY when a user explicitly opts into Study Mail
export const SCOPES = [
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.modify',
  'https://www.googleapis.com/auth/gmail.compose',
  'https://www.googleapis.com/auth/gmail.send',
];

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

// Standard Google Sign-In provider (ZERO restricted Workspace scopes so any Google account can sign in)
const basicAuthProvider = new GoogleAuthProvider();
basicAuthProvider.setCustomParameters({
  prompt: 'select_account',
});

function buildGmailProvider(loginHint?: string | null): GoogleAuthProvider {
  const gmailProvider = new GoogleAuthProvider();
  for (const scope of SCOPES) {
    gmailProvider.addScope(scope);
  }
  const params: Record<string, string> = {
    prompt: 'consent',
    include_granted_scopes: 'true',
  };
  if (loginHint) {
    params.login_hint = loginHint;
  }
  gmailProvider.setCustomParameters(params);
  return gmailProvider;
}

let cachedAccessToken: string | null = null;
const tokenListeners = new Set<(token: string | null) => void>();

function notifyTokenListeners() {
  tokenListeners.forEach((cb) => cb(cachedAccessToken));
}

export function subscribeAccessToken(cb: (token: string | null) => void) {
  tokenListeners.add(cb);
  cb(cachedAccessToken);
  return () => {
    tokenListeners.delete(cb);
  };
}

export const initAuth = (
  onAuthChange: (user: User | null, accessToken: string | null) => void
) => {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      onAuthChange(user, cachedAccessToken);
    } else {
      cachedAccessToken = null;
      notifyTokenListeners();
      onAuthChange(null, null);
    }
  });
};

let signInInFlight: Promise<{ user: User; accessToken: string | null } | null> | null = null;

// Primary Login: Uses standard Google Auth only (no restricted Gmail scopes)
export const googleSignIn = async (): Promise<{ user: User; accessToken: string | null } | null> => {
  if (signInInFlight) {
    return signInInFlight;
  }
  signInInFlight = (async () => {
    try {
      const result = await signInWithPopup(auth, basicAuthProvider);
      cachedAccessToken = null;
      notifyTokenListeners();
      return { user: result.user, accessToken: null };
    } catch (error) {
      const code = (error as { code?: string })?.code ?? '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return null;
      }
      if (code !== 'auth/popup-blocked') {
        console.warn('Google sign-in failed:', code || error);
      }
      throw error;
    } finally {
      signInInFlight = null;
    }
  })();
  return signInInFlight;
};

// Optional Gmail Connect: Requests minimal Gmail scopes only inside Study Mail / Profile
export const connectGmail = async (): Promise<{ user: User; accessToken: string | null } | null> => {
  if (signInInFlight) {
    return signInInFlight;
  }
  signInInFlight = (async () => {
    try {
      const currentUser = auth.currentUser;
      const gmailProvider = buildGmailProvider(currentUser?.email);
      const result = currentUser
        ? await reauthenticateWithPopup(currentUser, gmailProvider)
        : await signInWithPopup(auth, gmailProvider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      cachedAccessToken = credential?.accessToken ?? null;
      notifyTokenListeners();
      return { user: result.user, accessToken: cachedAccessToken };
    } catch (error) {
      const code = (error as { code?: string })?.code ?? '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return null;
      }
      if (code !== 'auth/popup-blocked') {
        console.warn('Gmail connect failed:', code || error);
      }
      throw error;
    } finally {
      signInInFlight = null;
    }
  })();
  return signInInFlight;
};

export const getAccessToken = async (): Promise<string | null> => {
  return cachedAccessToken;
};

export const clearAccessToken = () => {
  cachedAccessToken = null;
  notifyTokenListeners();
};

export const logout = async () => {
  cachedAccessToken = null;
  notifyTokenListeners();
  await auth.signOut();
};

// Startup Firestore connection check
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

// Structured Firestore Error Handling
export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}
