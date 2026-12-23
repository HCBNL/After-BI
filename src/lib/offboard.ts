/**
 * Removing someone from the business, cleanly, with their record kept.
 *
 * The account is switched off for good and marked removed: they are signed out
 * at once (AuthContext watches `active`), their ID card stops verifying, and
 * they leave the lists of people. The profile itself stays, because every
 * order, movement, invoice and audit line names them by uid; deleting it would
 * leave records that cannot say who acted.
 *
 * What they had finished stays exactly as it was, under their name. What was
 * still to be done moves to the successor chosen:
 *
 *   leads not yet confirmed, with a line on each trail saying so;
 *   the distributor accounts a sales rep managed, and the states they
 *   covered (to another sales rep);
 *   the depots a warehouse manager ran (to another warehouse manager);
 *   their targets for this period and later ones. Past targets stay theirs,
 *   since that is what they were measured against.
 */
import { collection, doc, getDocs, increment, query, serverTimestamp, updateDoc, where, addDoc, writeBatch } from 'firebase/firestore';
import { db } from './firebase';
import { orgPath } from './tenant';
import { setRepDistributors, updateProfile } from './db';
import { setIdCardActive } from './idCards';
import { logAudit } from './audit';
import { fullName, partnerScope } from './roles';
import type { Role, Target, UserProfile } from '@/types';

export interface OpenWork {
  /** Leads still being followed up (not confirmed). */
  leads: number;
  /** Distributor accounts they manage, as a sales rep. */
  accounts: number;
  /** Depots they run, as a warehouse manager. */
  depots: number;
  /** Targets for this period or later. */
  targets: number;
}

export const NOTHING_OPEN: OpenWork = { leads: 0, accounts: 0, depots: 0, targets: 0 };

export const openCount = (w: OpenWork) => w.leads + w.accounts + w.depots + w.targets;

/**
 * The role the successor must hold, when the work can only go to that role:
 * a sales rep's accounts to a sales rep, a warehouse manager's depots to a
 * warehouse manager. Leads and targets can go to anyone who sells.
 */
export function successorRole(work: OpenWork): Role | null {
  if (work.accounts > 0) return 'sales_rep';
  if (work.depots > 0) return 'warehouse_manager';
  return null;
}

/** Is this target's period now or still to come? `YYYY`, `YYYY-Qn` or `YYYY-MM`. */
function stillAhead(period: string, now = new Date()): boolean {
  const year = Number(period.slice(0, 4));
  const thisYear = now.getFullYear();
  if (year !== thisYear) return year > thisYear;
  const q = /^\d{4}-Q([1-4])$/.exec(period);
  if (q) return Number(q[1]) >= Math.floor(now.getMonth() / 3) + 1;
  const m = /^\d{4}-(\d{2})$/.exec(period);
  if (m) return Number(m[1]) >= now.getMonth() + 1;
  return true;
}

async function openLeads(uid: string) {
  const snap = await getDocs(query(collection(db, orgPath('leads')), where('ownerId', '==', uid)));
  return snap.docs.filter((d) => d.data().status !== 'confirmed');
}

async function aheadTargets(uid: string) {
  const snap = await getDocs(query(collection(db, orgPath('targets')), where('ownerId', '==', uid)));
  return snap.docs.filter((d) => {
    const t = d.data() as Target;
    return (t.ownerType ?? 'rep') === 'rep' && stillAhead(String(t.period ?? ''));
  });
}

/** What the person still has open: what their successor would take over. */
export async function openWorkOf(member: UserProfile): Promise<OpenWork> {
  const [leads, targets] = await Promise.all([openLeads(member.id).catch(() => []), aheadTargets(member.id).catch(() => [])]);
  return {
    leads: leads.length,
    accounts: member.role === 'sales_rep' ? (partnerScope(member) ?? []).length : 0,
    depots: member.role === 'warehouse_manager' ? (member.warehouseIds ?? []).length : 0,
    targets: targets.length,
  };
}

/**
 * Removes `member`, handing their open work to `successor` (required when
 * they have any). `by` is the administrator doing it.
 */
export async function removeMember(member: UserProfile, successor: UserProfile | null, by: Pick<UserProfile, 'id' | 'firstName' | 'lastName' | 'title'>): Promise<OpenWork> {
  if (member.id === by.id) throw new Error('You cannot remove your own account.');
  if (member.removed) throw new Error('They were already removed.');
  const work = await openWorkOf(member);
  if (openCount(work) > 0 && !successor) throw new Error('They still have open work. Choose who takes it over.');
  if (successor) {
    if (successor.id === member.id || successor.active === false || successor.removed) throw new Error('The person taking over must have an active account.');
    const needed = successorRole(work);
    if (needed && successor.role !== needed) throw new Error('Their accounts or depots can only go to someone in the same role.');
  }

  const byName = fullName(by);
  const moved: OpenWork = { ...NOTHING_OPEN };

  if (successor) {
    const toName = fullName(successor);
    const leads = await openLeads(member.id);
    for (const lead of leads) {
      await updateDoc(lead.ref, { ownerId: successor.id, ownerName: toName, updatedAt: serverTimestamp() });
      await addDoc(collection(db, `${orgPath('leads')}/${lead.id}/logs`), {
        kind: 'note',
        text: `Handed over from ${fullName(member)} to ${toName}.`,
        by: by.id,
        byName,
        at: serverTimestamp(),
      });
      await updateDoc(lead.ref, { lastLogAt: serverTimestamp(), logCount: increment(1) }).catch(() => {});
      moved.leads += 1;
    }

    const targets = await aheadTargets(member.id);
    for (let i = 0; i < targets.length; i += 400) {
      const batch = writeBatch(db);
      targets.slice(i, i + 400).forEach((t) => batch.update(t.ref, { ownerId: successor.id, ownerName: toName, updatedAt: serverTimestamp() }));
      await batch.commit();
    }
    moved.targets = targets.length;

    if (work.accounts > 0) {
      const accounts = partnerScope(member) ?? [];
      await setRepDistributors(successor.id, [...(partnerScope(successor) ?? []), ...accounts]);
      /* Their states too, unless the successor already covers the whole country (an empty list). */
      const theirs = member.territories ?? [];
      const mine = successor.territories ?? [];
      if (theirs.length && mine.length) {
        await updateDoc(doc(db, 'users', successor.id), { territories: [...new Set([...mine, ...theirs])], updatedAt: serverTimestamp() });
      }
      moved.accounts = accounts.length;
    }
    if (work.depots > 0) {
      const depots = member.warehouseIds ?? [];
      await updateDoc(doc(db, 'users', successor.id), { warehouseIds: [...new Set([...(successor.warehouseIds ?? []), ...depots])], updatedAt: serverTimestamp() });
      moved.depots = depots.length;
    }
  }

  /* The record stays; the access goes. */
  await updateProfile(member.id, {
    active: false,
    removed: true,
    removedAt: new Date().toISOString(),
    removedByName: byName,
    ...(successor ? { successorId: successor.id, successorName: fullName(successor) } : {}),
    ...(member.role === 'sales_rep' ? { distributorIds: [] } : {}),
    ...(member.role === 'warehouse_manager' ? { warehouseIds: [] } : {}),
  });
  await setIdCardActive(member.id, false);

  logAudit({
    area: 'people',
    action: 'user.removed',
    summary: successor
      ? `${fullName(member)} removed; open work to ${fullName(successor)}: ${moved.leads} leads, ${moved.accounts} accounts, ${moved.depots} depots, ${moved.targets} targets`
      : `${fullName(member)} removed`,
    ref: member.employeeCode || fullName(member),
  });
  return moved;
}
