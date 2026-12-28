import { initializeApp } from 'firebase/app';
import {
  browserPopupRedirectResolver, GoogleAuthProvider, initializeAuth, inMemoryPersistence,
  onAuthStateChanged, signInWithPopup, signOut,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

// Firebase sessions cannot refresh the Google provider's Sheets access token.
// Keep both in this tab and request a new popup after a 401 or reload.
const auth = initializeAuth(initializeApp(firebaseConfig), {
  persistence: inMemoryPersistence,
  popupRedirectResolver: browserPopupRedirectResolver,
});
const provider = new GoogleAuthProvider();
provider.addScope('https://www.googleapis.com/auth/spreadsheets.readonly');

export function watchLogout(clear: () => void) {
  return onAuthStateChanged(auth, user => { if (!user) clear(); });
}

export async function googleSignIn() {
  const result = await signInWithPopup(auth, provider);
  const token = GoogleAuthProvider.credentialFromResult(result)?.accessToken;
  if (!token) throw new Error('Google 未提供試算表讀取權杖，請重新授權。');
  return token;
}

export const logout = () => signOut(auth);
