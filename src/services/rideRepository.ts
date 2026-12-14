import {
  Timestamp,
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { decryptRideMessage, encryptRideMessage } from './crypto';
import { db, handleFirestoreError, OperationType } from './firebase';
import type {
  DecryptedRideMessage,
  DriverProfile,
  EncryptedRideMessage,
  RideDocument,
  VehicleType,
} from '../types';

export interface CreateRideInput {
  customerId: string;
  pickupAddress: string;
  pickupLat: number;
  pickupLng: number;
  destinationAddress: string;
  destinationLat: number;
  destinationLng: number;
  vehicleType: VehicleType;
  customerOfferNPR: number;
  customerNote: string;
  scheduledAt?: Date | null;
}

export function toDateValue(ts: unknown): Date | null {
  if (!ts) return null;
  if (ts instanceof Date) return Number.isNaN(ts.getTime()) ? null : ts;
  if (typeof ts === 'object' && ts !== null && 'toDate' in ts) {
    const d = (ts as { toDate: () => Date }).toDate();
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

function toEpochMs(ts: unknown): number {
  const d = toDateValue(ts);
  return d ? d.getTime() : 0;
}

export async function createRideRequest(input: CreateRideInput): Promise<RideDocument> {
  const ridesCol = collection(db, 'rides');
  const newRideRef = doc(ridesCol);
  const rideId = newRideRef.id;
  const path = `rides/${rideId}`;

  const scheduledDate = input.scheduledAt ?? null;
  const isScheduled = scheduledDate !== null;
  if (isScheduled) {
    if (Number.isNaN(scheduledDate.getTime()) || scheduledDate.getTime() <= Date.now() + 60_000) {
      throw new Error('Scheduled pickup time must be at least 2 minutes in the future.');
    }
  }

  const docData = {
    rideId,
    customerId: input.customerId,
    driverId: null,
    pickupAddress: input.pickupAddress.trim().slice(0, 300),
    pickupLat: Number(input.pickupLat),
    pickupLng: Number(input.pickupLng),
    destinationAddress: input.destinationAddress.trim().slice(0, 300),
    destinationLat: Number(input.destinationLat),
    destinationLng: Number(input.destinationLng),
    vehicleType: input.vehicleType,
    customerOfferNPR: Math.round(Number(input.customerOfferNPR)),
    agreedFareNPR: null,
    status: isScheduled ? ('scheduled' as const) : ('searching' as const),
    scheduledAt: isScheduled ? Timestamp.fromDate(scheduledDate) : null,
    customerNote: input.customerNote.trim().slice(0, 500),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(newRideRef, docData);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  return {
    ...docData,
    scheduledAt: isScheduled ? scheduledDate : null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

export async function cancelSearchingRide(rideId: string): Promise<void> {
  const path = `rides/${rideId}`;
  try {
    await updateDoc(doc(db, 'rides', rideId), {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function dispatchScheduledRideNow(rideId: string): Promise<void> {
  const path = `rides/${rideId}`;
  try {
    await updateDoc(doc(db, 'rides', rideId), {
      status: 'searching',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function rescheduleRide(rideId: string, newScheduledAt: Date): Promise<void> {
  if (Number.isNaN(newScheduledAt.getTime()) || newScheduledAt.getTime() <= Date.now() + 60_000) {
    throw new Error('Rescheduled pickup time must be at least 2 minutes in the future.');
  }
  const path = `rides/${rideId}`;
  try {
    await updateDoc(doc(db, 'rides', rideId), {
      scheduledAt: Timestamp.fromDate(newScheduledAt),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function submitRideRatingAndTip(
  rideId: string,
  rating: number,
  reviewComment: string,
  tipAmountNPR: number
): Promise<void> {
  const roundedRating = Math.round(Number(rating));
  if (!Number.isFinite(roundedRating) || roundedRating < 1 || roundedRating > 5) {
    throw new Error('Please choose a driver rating between 1 and 5 stars.');
  }
  const cleanTip = Math.round(Number(tipAmountNPR || 0));
  if (!Number.isFinite(cleanTip) || cleanTip < 0 || cleanTip > 50000) {
    throw new Error('Tip amount must be between NPR 0 and NPR 50,000.');
  }
  const cleanComment = reviewComment.trim().slice(0, 500);
  const path = `rides/${rideId}`;
  try {
    await updateDoc(doc(db, 'rides', rideId), {
      driverRating: roundedRating,
      reviewComment: cleanComment,
      tipAmountNPR: cleanTip,
      ratedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeToCustomerRides(
  uid: string,
  onData: (rides: RideDocument[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = 'rides';
  const q = query(
    collection(db, path),
    where('customerId', '==', uid),
    limit(30)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => d.data() as RideDocument);
      items.sort((a, b) => toEpochMs(b.createdAt) - toEpochMs(a.createdAt));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeToRide(
  rideId: string,
  onData: (ride: RideDocument | null) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = `rides/${rideId}`;
  return onSnapshot(
    doc(db, 'rides', rideId),
    (snapshot) => {
      onData(snapshot.exists() ? (snapshot.data() as RideDocument) : null);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function fetchMatchedDriver(driverId: string): Promise<DriverProfile | null> {
  const path = `drivers/${driverId}`;
  try {
    const snap = await getDoc(doc(db, 'drivers', driverId));
    return snap.exists() ? (snap.data() as DriverProfile) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeToRideMessages(
  rideId: string,
  uid: string,
  peerPublicKey: string | undefined,
  onData: (messages: DecryptedRideMessage[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = `rides/${rideId}/messages`;
  const q = query(collection(db, path), limit(50));

  return onSnapshot(
    q,
    async (snapshot) => {
      const rawMessages = snapshot.docs.map((d) => d.data() as EncryptedRideMessage);
      rawMessages.sort((a, b) => toEpochMs(a.createdAt) - toEpochMs(b.createdAt));

      const decrypted = await Promise.all(
        rawMessages.map(async (msg) => {
          const res = await decryptRideMessage(
            uid,
            msg.ciphertext,
            msg.iv,
            msg.senderPublicKey,
            peerPublicKey
          );
          return {
            ...msg,
            plaintext: res.plaintext,
            decryptionError: !res.ok,
          };
        })
      );
      onData(decrypted);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function sendEncryptedRideMessage(
  rideId: string,
  uid: string,
  plaintext: string,
  peerPublicKey?: string
): Promise<void> {
  const messagesCol = collection(db, `rides/${rideId}/messages`);
  const msgRef = doc(messagesCol);
  const messageId = msgRef.id;
  const path = `rides/${rideId}/messages/${messageId}`;

  const encrypted = await encryptRideMessage(uid, plaintext.trim(), peerPublicKey);

  try {
    await setDoc(msgRef, {
      messageId,
      senderId: uid,
      ciphertext: encrypted.ciphertext,
      iv: encrypted.iv,
      senderPublicKey: encrypted.senderPublicKey,
      algorithm: encrypted.algorithm,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}
