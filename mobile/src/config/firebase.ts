import { initializeApp, getApps, FirebaseApp } from 'firebase/app';
import { getAuth, Auth, connectAuthEmulator } from 'firebase/auth';
import { getFirestore, Firestore, connectFirestoreEmulator } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
    firebaseConfig.projectId &&
    firebaseConfig.appId,
);

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;

export function getFirebaseApp(): FirebaseApp {
  if (!isFirebaseConfigured) {
    throw new Error(
      'Firebase não configurado. Copie .env.example para .env e preencha as credenciais.',
    );
  }

  if (!app) {
    app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
  }

  return app;
}

export function getFirebaseAuth(): Auth {
  if (!auth) {
    auth = getAuth(getFirebaseApp());
  }
  return auth;
}

export function getFirestoreDb(): Firestore {
  if (!db) {
    db = getFirestore(getFirebaseApp());
  }
  return db;
}

export function connectFirebaseEmulators(host = 'localhost'): void {
  if (__DEV__) {
    connectAuthEmulator(getFirebaseAuth(), `http://${host}:9099`, { disableWarnings: true });
    connectFirestoreEmulator(getFirestoreDb(), host, 8080);
  }
}

export const COLLECTIONS = {
  users: 'users',
  processes: 'processes',
  steps: 'steps',
  assignments: 'assignments',
  taskPerformance: 'taskPerformance',
  monthlyHistory: 'monthlyHistory',
  managerEvaluations: 'managerEvaluations',
  conflictNotifications: 'conflictNotifications',
  comments: 'comments',
  feedbacks: 'feedbacks',
} as const;
