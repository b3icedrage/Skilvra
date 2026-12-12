import { initializeApp, type FirebaseOptions } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile,
  sendEmailVerification,
  signOut,
  onAuthStateChanged,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  addDoc,
  orderBy,
  doc,
  getDocFromServer,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  onSnapshot,
  serverTimestamp,
  or,
} from 'firebase/firestore';
import { getStorage, ref, uploadBytes, getBlob, type FirebaseStorage } from 'firebase/storage';
import { Timestamp } from 'firebase/firestore';

declare const __FIREBASE_CONFIG__: FirebaseOptions & {
  firestoreDatabaseId?: string;
};

const firebaseConfig = __FIREBASE_CONFIG__;

// Keep the public workspace renderable when a Preview deployment has not yet
// received Firebase settings. Authentication and cloud data remain disabled
// until real project values are configured; never silently connect to a demo.
export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey?.trim() && firebaseConfig.projectId?.trim() && firebaseConfig.appId?.trim()
);

const app = initializeApp({
  ...firebaseConfig,
  apiKey: firebaseConfig.apiKey || 'skilvra-preview-not-configured',
  authDomain: firebaseConfig.authDomain || 'localhost',
  projectId: firebaseConfig.projectId || 'skilvra-preview-not-configured',
  appId: firebaseConfig.appId || '1:0:web:preview-not-configured',
  storageBucket: firebaseConfig.storageBucket || 'skilvra-preview-not-configured.appspot.com',
  messagingSenderId: firebaseConfig.messagingSenderId || '0',
});
export const db = firebaseConfig.firestoreDatabaseId
  ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
  : getFirestore(app);
export const auth = getAuth(app);
export const storage: FirebaseStorage = getStorage(app);
export const googleProvider = new GoogleAuthProvider();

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
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

if (isFirebaseConfigured) void testConnection();

export {
  signInWithPopup,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile,
  sendEmailVerification,
  signOut,
  onAuthStateChanged,
  doc,
  getDoc,
  getDocs,
  setDoc,
  addDoc,
  orderBy,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  onSnapshot,
  serverTimestamp,
  or,
  Timestamp,
  ref,
  uploadBytes,
  getBlob,
  type User,
};
