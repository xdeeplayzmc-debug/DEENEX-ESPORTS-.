import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const PRIMARY_ADMIN_EMAIL = 'xdeeplayzmc@gmail.com';

export const ASSETS = {
  heroFeatured: '/src/assets/images/hero_featured_tournament_1795679938038.jpg',
  bannerSquad: '/src/assets/images/banner_bermuda_clash_1795679939021.jpg',
  bannerDuo: '/src/assets/images/banner_purgatory_duo_1795679938241.jpg',
  bannerSolo: '/src/assets/images/banner_kalahari_solo_1795679940051.jpg',
  defaultAvatar: '/src/assets/images/avatar_pro_player_1795679939487.jpg',
  phonePeQr: '/assets/aistudio/IMG_20261203_233350_f619e4ea.jpg',
  brandLogo: '/assets/aistudio/file_000000008d5081f4b483e6962881d2d0_88fd1279.png',
  splashLoading: '/assets/aistudio/file_0000000036e88208aa65ed48148e563c_52197289.png',
};

export const BANNER_PRESETS = [
  { label: 'Championship Stage', url: ASSETS.heroFeatured },
  { label: 'Bermuda Ridge (Squad)', url: ASSETS.bannerSquad },
  { label: 'Purgatory Bridge (Duo)', url: ASSETS.bannerDuo },
  { label: 'Kalahari Canyon (Solo)', url: ASSETS.bannerSolo },
];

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
  path: string | null,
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

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();
