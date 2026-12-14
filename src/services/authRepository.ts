import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { ensureUserKeyPair } from './crypto';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './firebase';
import type { CustomerProfile } from '../types';

export async function signInWithGooglePopup(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function registerCustomerWithEmail(params: {
  name: string;
  email: string;
  phone: string;
  password: string;
}): Promise<CustomerProfile> {
  const cleanName = params.name.trim().slice(0, 100);
  const cleanEmail = params.email.trim().slice(0, 200);
  const cleanPhone = params.phone.trim().slice(0, 30);

  const cred = await createUserWithEmailAndPassword(auth, cleanEmail, params.password);
  await updateProfile(cred.user, { displayName: cleanName });

  const { publicKeyBase64 } = await ensureUserKeyPair(cred.user.uid);
  const userRef = doc(db, 'users', cred.user.uid);
  const payload = {
    uid: cred.user.uid,
    name: cleanName,
    email: cleanEmail,
    phone: cleanPhone,
    role: 'customer' as const,
    isActive: true,
    publicKey: publicKeyBase64,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(userRef, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${cred.user.uid}`);
  }

  return {
    uid: cred.user.uid,
    name: cleanName,
    email: cleanEmail,
    phone: cleanPhone,
    role: 'customer',
    isActive: true,
    publicKey: publicKeyBase64,
  };
}

export async function loginCustomerWithEmail(email: string, password: string): Promise<User> {
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  return cred.user;
}

export async function sendCustomerPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function logoutCustomer(): Promise<void> {
  await signOut(auth);
}

export async function ensureAndLoadCustomerProfile(user: User): Promise<CustomerProfile> {
  const path = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);
  const { publicKeyBase64 } = await ensureUserKeyPair(user.uid);

  let snap;
  try {
    snap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (!snap.exists()) {
    const cleanName = (user.displayName || user.email?.split('@')[0] || 'Customer')
      .trim()
      .slice(0, 100);
    const cleanEmail = (user.email || `${user.uid}@nepalride.local`).trim().slice(0, 200);
    const cleanPhone = (user.phoneNumber || '').trim().slice(0, 30);

    try {
      await setDoc(userRef, {
        uid: user.uid,
        name: cleanName,
        email: cleanEmail,
        phone: cleanPhone,
        role: 'customer',
        isActive: true,
        publicKey: publicKeyBase64,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }

    return {
      uid: user.uid,
      name: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      role: 'customer',
      isActive: true,
      publicKey: publicKeyBase64,
    };
  }

  const data = snap.data() as CustomerProfile;
  if (data.publicKey !== publicKeyBase64) {
    try {
      await updateDoc(userRef, {
        publicKey: publicKeyBase64,
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Non-fatal if key sync hits an offline window
    }
  }

  return {
    ...data,
    publicKey: publicKeyBase64,
  };
}

export async function updateCustomerProfile(
  uid: string,
  updates: { name: string; phone: string; publicKey?: string }
): Promise<void> {
  const path = `users/${uid}`;
  const userRef = doc(db, 'users', uid);
  const payload: Record<string, unknown> = {
    name: updates.name.trim().slice(0, 100),
    phone: updates.phone.trim().slice(0, 30),
    updatedAt: serverTimestamp(),
  };
  if (updates.publicKey !== undefined) {
    payload.publicKey = updates.publicKey.slice(0, 512);
  }

  try {
    await updateDoc(userRef, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
