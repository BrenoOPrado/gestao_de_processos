import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  User as FirebaseUser,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  setDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { getFirebaseAuth, getFirestoreDb, COLLECTIONS, isFirebaseConfigured } from '@/config/firebase';
import { User, UserRole, WEEKLY_WORK_HOURS, Organization } from '@/types';
import { api } from '@/services/api';
import { persistAuthToken } from '@/services/session-token';

export interface CreateOrganizationInput {
  organizationName: string;
  name: string;
  email: string;
  password: string;
  jobTitle?: string;
}

export interface AcceptInviteInput {
  inviteId: string;
  token: string;
  name: string;
  password: string;
}

export interface RegisterInput {
  email: string;
  password: string;
  name: string;
  role: UserRole;
  organizationId: string;
  jobTitle?: string;
  maxCapacityHours?: number;
}

export interface AuthSession {
  firebaseUser: FirebaseUser;
  profile: User;
  organization?: Organization;
}

/** Constrói uma sessão a partir de um perfil retornado pela API (modo demo/local). */
function sessionFromProfile(profile: User, organization?: Organization): AuthSession {
  return { firebaseUser: { uid: profile.id } as FirebaseUser, profile, organization };
}

export async function createOrganizationAccount(input: CreateOrganizationInput): Promise<AuthSession> {
  if (isFirebaseConfigured) {
    throw new Error('Cadastro de organização no Firebase ainda não está disponível.');
  }
  const { user, token, organization } = await api.auth.createOrganization(input);
  await persistAuthToken(token);
  return sessionFromProfile(user, organization);
}

export async function acceptInvite(input: AcceptInviteInput): Promise<AuthSession> {
  if (isFirebaseConfigured) {
    throw new Error('Aceite de convite no Firebase ainda não está disponível.');
  }
  const { user, token, organization } = await api.auth.acceptInvite(input);
  await persistAuthToken(token);
  return sessionFromProfile(user, organization);
}

export async function registerUser(input: RegisterInput): Promise<AuthSession> {
  if (!isFirebaseConfigured) {
    throw new Error('Firebase não configurado. Use o modo demonstração.');
  }

  const auth = getFirebaseAuth();
  const db = getFirestoreDb();
  const credential = await createUserWithEmailAndPassword(auth, input.email, input.password);

  const profile: User = {
    id: credential.user.uid,
    email: input.email,
    name: input.name,
    role: input.role,
    organizationId: input.organizationId,
    jobTitle: input.jobTitle,
    maxCapacityHours: input.maxCapacityHours ?? WEEKLY_WORK_HOURS,
    currentLoadHours: 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  await setDoc(doc(db, COLLECTIONS.users, profile.id), {
    ...profile,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  return { firebaseUser: credential.user, profile };
}

export async function loginUser(email: string, password: string): Promise<AuthSession> {
  if (!isFirebaseConfigured) {
    const { user, token, organization } = await api.auth.login(email, password);
    await persistAuthToken(token);
    return sessionFromProfile(user, organization);
  }

  const auth = getFirebaseAuth();
  const db = getFirestoreDb();
  const credential = await signInWithEmailAndPassword(auth, email, password);
  const snapshot = await getDoc(doc(db, COLLECTIONS.users, credential.user.uid));

  if (!snapshot.exists()) {
    throw new Error('Perfil de usuário não encontrado.');
  }

  return {
    firebaseUser: credential.user,
    profile: snapshot.data() as User,
  };
}

export async function logoutUser(): Promise<void> {
  await persistAuthToken(null);
  if (!isFirebaseConfigured) return;
  await signOut(getFirebaseAuth());
}

export function subscribeToAuth(callback: (session: AuthSession | null) => void): () => void {
  if (!isFirebaseConfigured) {
    callback(null);
    return () => undefined;
  }

  const auth = getFirebaseAuth();
  const db = getFirestoreDb();

  return onAuthStateChanged(auth, async (firebaseUser) => {
    if (!firebaseUser) {
      callback(null);
      return;
    }

    const snapshot = await getDoc(doc(db, COLLECTIONS.users, firebaseUser.uid));
    if (!snapshot.exists()) {
      callback(null);
      return;
    }

    callback({
      firebaseUser,
      profile: snapshot.data() as User,
    });
  });
}

export async function getDemoSession(role: UserRole = 'manager'): Promise<AuthSession> {
  const { user, token, organization } = await api.auth.demo(role === 'manager' ? 'manager' : 'employee');
  await persistAuthToken(token);
  return sessionFromProfile(user, organization);
}
