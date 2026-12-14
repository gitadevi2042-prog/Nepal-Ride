// End-to-End Encryption (ECDH P-256 + AES-256-GCM) via Web Crypto API + IndexedDB key storage

const DB_NAME = 'nepal_ride_keystore_v1';
const STORE_NAME = 'ecdh_keys';

interface StoredKeyPair {
  uid: string;
  publicJwk: JsonWebKey;
  privateJwk: JsonWebKey;
  publicKeyBase64: string;
  fingerprint: string;
}

function openKeyDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE_NAME)) {
        req.result.createObjectStore(STORE_NAME, { keyPath: 'uid' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function readKeyRecord(uid: string): Promise<StoredKeyPair | null> {
  const db = await openKeyDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(uid);
    req.onsuccess = () => resolve((req.result as StoredKeyPair) ?? null);
    req.onerror = () => reject(req.error);
  });
}

async function writeKeyRecord(record: StoredKeyPair): Promise<void> {
  const db = await openKeyDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.put(record);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

async function computeFingerprint(spkiBuffer: ArrayBuffer): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', spkiBuffer);
  const bytes = Array.from(new Uint8Array(hash)).slice(0, 8);
  return bytes.map((b) => b.toString(16).padStart(2, '0').toUpperCase()).join(':');
}

export async function ensureUserKeyPair(
  uid: string,
  forceRotate = false
): Promise<{ publicKeyBase64: string; fingerprint: string; privateKey: CryptoKey }> {
  if (!forceRotate) {
    const existing = await readKeyRecord(uid);
    if (existing) {
      const privateKey = await crypto.subtle.importKey(
        'jwk',
        existing.privateJwk,
        { name: 'ECDH', namedCurve: 'P-256' },
        false,
        ['deriveKey']
      );
      return {
        publicKeyBase64: existing.publicKeyBase64,
        fingerprint: existing.fingerprint,
        privateKey,
      };
    }
  }

  const keyPair = await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveKey']
  );

  const spki = await crypto.subtle.exportKey('spki', keyPair.publicKey);
  const publicKeyBase64 = arrayBufferToBase64(spki);
  const fingerprint = await computeFingerprint(spki);
  const publicJwk = await crypto.subtle.exportKey('jwk', keyPair.publicKey);
  const privateJwk = await crypto.subtle.exportKey('jwk', keyPair.privateKey);

  await writeKeyRecord({
    uid,
    publicJwk,
    privateJwk,
    publicKeyBase64,
    fingerprint,
  });

  return {
    publicKeyBase64,
    fingerprint,
    privateKey: keyPair.privateKey,
  };
}

async function deriveSharedAesKey(
  privateKey: CryptoKey,
  peerPublicKeyBase64: string
): Promise<CryptoKey> {
  const spkiBuffer = base64ToArrayBuffer(peerPublicKeyBase64);
  const peerPublicKey = await crypto.subtle.importKey(
    'spki',
    spkiBuffer,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    []
  );
  return crypto.subtle.deriveKey(
    { name: 'ECDH', public: peerPublicKey },
    privateKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptRideMessage(
  uid: string,
  plaintext: string,
  peerPublicKeyBase64?: string
): Promise<{
  ciphertext: string;
  iv: string;
  senderPublicKey: string;
  algorithm: 'ECDH-P256-AES-256-GCM';
}> {
  const { publicKeyBase64, privateKey } = await ensureUserKeyPair(uid);
  const targetPeerKey = peerPublicKeyBase64 || publicKeyBase64;
  const aesKey = await deriveSharedAesKey(privateKey, targetPeerKey);
  const ivBytes = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(plaintext);

  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: ivBytes },
    aesKey,
    encoded
  );

  return {
    ciphertext: arrayBufferToBase64(encrypted),
    iv: arrayBufferToBase64(ivBytes.buffer),
    senderPublicKey: publicKeyBase64,
    algorithm: 'ECDH-P256-AES-256-GCM',
  };
}

export async function decryptRideMessage(
  uid: string,
  ciphertextBase64: string,
  ivBase64: string,
  senderPublicKeyBase64: string,
  peerPublicKeyBase64?: string
): Promise<{ plaintext: string; ok: boolean }> {
  try {
    const { publicKeyBase64, privateKey } = await ensureUserKeyPair(uid);
    const keyToDeriveFrom =
      senderPublicKeyBase64 === publicKeyBase64
        ? peerPublicKeyBase64 || publicKeyBase64
        : senderPublicKeyBase64;
    const aesKey = await deriveSharedAesKey(privateKey, keyToDeriveFrom);
    const decrypted = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: base64ToArrayBuffer(ivBase64) },
      aesKey,
      base64ToArrayBuffer(ciphertextBase64)
    );
    return { plaintext: new TextDecoder().decode(decrypted), ok: true };
  } catch {
    return { plaintext: '[Encrypted with a rotated or external key]', ok: false };
  }
}

export function deriveRideVerificationPin(rideId: string, customerId: string): string {
  let hash = 2166136261;
  const input = `${rideId}:${customerId}`;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const pin = Math.abs(hash) % 10000;
  return pin.toString().padStart(4, '0');
}
