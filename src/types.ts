import type { Timestamp } from 'firebase/firestore';

export type AppLanguage = 'en' | 'ne';
export type VehicleType = 'bike' | 'car';
export type RideStatus =
  | 'scheduled'
  | 'searching'
  | 'accepted'
  | 'driver_arriving'
  | 'in_progress'
  | 'completed'
  | 'cancelled';

export interface CustomerProfile {
  uid: string;
  name: string;
  email: string;
  phone: string;
  role: 'customer';
  isActive: boolean;
  publicKey?: string;
  createdAt?: Timestamp | Date | null;
  updatedAt?: Timestamp | Date | null;
}

export interface RideDocument {
  rideId: string;
  customerId: string;
  driverId: string | null;
  pickupAddress: string;
  pickupLat: number;
  pickupLng: number;
  destinationAddress: string;
  destinationLat: number;
  destinationLng: number;
  vehicleType: VehicleType;
  customerOfferNPR: number;
  agreedFareNPR: number | null;
  status: RideStatus;
  scheduledAt: Timestamp | Date | null;
  customerNote: string;
  driverRating?: number | null;
  reviewComment?: string | null;
  tipAmountNPR?: number | null;
  ratedAt?: Timestamp | Date | null;
  createdAt?: Timestamp | Date | null;
  updatedAt?: Timestamp | Date | null;
}

export interface BookingDraft {
  pickupAddress?: string;
  pickupLat?: number;
  pickupLng?: number;
  destinationAddress?: string;
  destinationLat?: number;
  destinationLng?: number;
  vehicleType?: VehicleType;
  customerOfferNPR?: number;
  customerNote?: string;
  scheduledAtIso?: string;
}

export interface DriverProfile {
  uid: string;
  name: string;
  phone: string;
  vehicleType: VehicleType;
  vehicleNumber: string;
  rating?: number;
  publicKey?: string;
}

export interface EncryptedRideMessage {
  messageId: string;
  senderId: string;
  ciphertext: string;
  iv: string;
  senderPublicKey: string;
  algorithm: 'ECDH-P256-AES-256-GCM';
  createdAt?: Timestamp | Date | null;
}

export interface DecryptedRideMessage extends EncryptedRideMessage {
  plaintext: string;
  decryptionError?: boolean;
}

export interface LocationPoint {
  address: string;
  lat: number;
  lng: number;
}

export type AppTab = 'home' | 'history' | 'assistant' | 'voice' | 'profile';
