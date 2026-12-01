import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';
import { getFunctions, type Functions } from 'firebase/functions';

/**
 * Firebase, and nothing behind it.
 *
 * There is no sample dataset and no offline mode. Without these keys the public
 * site still renders — it needs no database — and the portal says plainly that
 * it has not been connected yet, rather than pretending to sign someone in.
 *
 * `storageBucket` is deliberately absent: images go to Cloudinary
 * (`src/lib/cloudinary.ts`), so this project never needs a Storage bucket and
 * therefore never needs Blaze for one.
 */
const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

/** True when this build has a Firebase project behind it. */
export const firebaseConfigured = Boolean(config.apiKey && config.projectId && config.appId);

/**
 * Cloud Functions run here. It must match the region the functions are deployed
 * to (see `functions/index.js`) or every call 404s.
 */
export const FUNCTIONS_REGION = 'europe-west1';

let app: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;
let functionsInstance: Functions | null = null;

if (firebaseConfigured) {
  app = initializeApp(config);
  authInstance = getAuth(app);

  /*
   * `initializeFirestore`, not `getFirestore`, for two settings that matter
   * more here than they would in San Francisco.
   *
   * `experimentalAutoDetectLongPolling`
   *     Firestore's default transport is a streaming connection. A lot of the
   *     networks this app runs on will not carry one: MTN and Glo mobile data
   *     behind a transparent proxy, school Wi-Fi behind a filtering appliance,
   *     an office firewall that buffers responses. The stream never
   *     establishes, the SDK gives up and reports
   *     "Failed to get document because the client is offline" — on a phone
   *     with four bars and a working browser. It is the single most reported
   *     symptom of "the app went offline", and it is not the connection, it is
   *     the transport. This makes the SDK probe first and fall back to long
   *     polling, which goes through anything that carries ordinary HTTP.
   *
   * `ignoreUndefinedProperties`
   *     Firestore rejects a whole write if any field is `undefined`. One
   *     optional field nobody filled in — a middle name, a room number — threw
   *     "Unsupported field value: undefined" and lost the entire form. The
   *     field is simply left off the document instead, which is what every
   *     caller here already meant.
   *
   * `persistentLocalCache`
   *     The class list, the subject list, the terms and the school settings do
   *     not change from one minute to the next, and before this every one of
   *     them was fetched over the network every time somebody opened a screen.
   *     On a Nigerian mobile connection that is most of the wait.
   *
   *     With a persistent cache those reads are served out of IndexedDB
   *     immediately and revalidated in the background, so a second visit to a
   *     screen paints before the network has answered, and a lift with no
   *     signal shows the last known data instead of an error. It also removes
   *     most of the Firestore bill, which starts to matter once this is more
   *     than one school.
   *
   *     `persistentMultipleTabManager` is what makes that safe when the office
   *     has the app open in three tabs: one tab owns the connection and the
   *     others share the same cache, instead of the second tab failing to take
   *     the lock and silently losing persistence.
   */
  dbInstance = initializeFirestore(app, {
    experimentalAutoDetectLongPolling: true,
    ignoreUndefinedProperties: true,
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  });

  functionsInstance = getFunctions(app, FUNCTIONS_REGION);
}

export const firebaseApp = app;
export const auth = authInstance;
export const db = dbInstance;
export const functions = functionsInstance;

const NOT_CONNECTED =
  'This site has not been connected to its database yet. Add the VITE_FIREBASE_* variables and redeploy.';

/** Throws a readable sentence instead of a null-dereference deep inside a page. */
export function requireDb(): Firestore {
  if (!dbInstance) throw new Error(NOT_CONNECTED);
  return dbInstance;
}

export function requireAuth(): Auth {
  if (!authInstance) throw new Error(NOT_CONNECTED);
  return authInstance;
}

export function requireFunctions(): Functions {
  if (!functionsInstance) throw new Error(NOT_CONNECTED);
  return functionsInstance;
}

/**
 * The collection names, which now live in `src/lib/collections.ts`.
 *
 * Re-exported here so every existing importer is unchanged. They moved because
 * they are plain strings and this file is not: importing this module starts
 * the Firebase app, the auth client and the Firestore client, and a file that
 * only wanted the word "users" was paying for all three. See the note in
 * `collections.ts`.
 */
export { COLLECTIONS } from './collections';
