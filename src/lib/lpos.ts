/**
 * Saved Smart LPOs: kept only when somebody presses Save.
 *
 * `orgs/{orgId}/lpos/{id}`. Each person sees their own; administrators and
 * the office can read everyone's (firestore.rules). Nothing here touches
 * orders, stock or invoices.
 */
import { collection, deleteDoc, doc, getDocs, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { db } from './firebase';
import { orgPath } from './tenant';
import type { PriceTier } from '@/types';

export interface SavedLpoLine {
  productId: string | null;
  name: string;
  unit: string;
  qty: number;
  price: number;
}

export interface SavedLpo {
  id: string;
  number: string;
  customer: string;
  phone: string;
  tier: PriceTier;
  note: string;
  lines: SavedLpoLine[];
  total: number;
  by: string;
  byName: string;
  /** ISO time it was last saved. */
  savedAt: string;
}

const col = () => collection(db, orgPath('lpos'));

export async function listMyLpos(uid: string): Promise<SavedLpo[]> {
  const snap = await getDocs(query(col(), where('by', '==', uid)));
  return snap.docs
    .map((d) => ({ ...(d.data() as Omit<SavedLpo, 'id'>), id: d.id }))
    .sort((a, b) => (b.savedAt ?? '').localeCompare(a.savedAt ?? ''))
    .slice(0, 100);
}

export async function saveLpo(lpo: Omit<SavedLpo, 'id' | 'savedAt'> & { id?: string }): Promise<string> {
  const ref = lpo.id ? doc(col(), lpo.id) : doc(col());
  const { id: _drop, ...rest } = lpo;
  void _drop;
  await setDoc(ref, { ...rest, savedAt: new Date().toISOString(), updatedAt: serverTimestamp() });
  return ref.id;
}

export function deleteLpo(id: string): Promise<void> {
  return deleteDoc(doc(col(), id));
}
