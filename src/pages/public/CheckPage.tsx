/**
 * `/check` — why can't I sign in?
 *
 * `scripts/doctor.mjs` answers the same question, but it needs Node, a
 * terminal and a downloaded service-account key. This needs a browser and the
 * password you were trying anyway.
 *
 * It signs in through a **throwaway second Firebase app**, exactly the trick
 * `accounts.ts` uses to create accounts without logging the administrator out.
 * That matters here for a subtler reason: `AuthContext` signs an incomplete
 * account straight back out the moment it sees one, so by the time anything
 * could look at the profile, the session is already gone — which is precisely
 * why the fault is invisible from inside the app. On its own app instance,
 * nothing tears the session down and every check can be read off calmly.
 *
 * It writes nothing, and it holds the password only for the length of the call.
 */

import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { doc, getDoc, getFirestore } from 'firebase/firestore';
import { AlertTriangle, ArrowLeft, CheckCircle2, Stethoscope, XCircle } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { Mark } from '@/components/brand/Mark';
import { ThemeToggle } from '@/components/ThemeToggle';
import { LangToggle } from '@/components/LangToggle';
import { Alert, Button, Card, Field, Input } from '@/components/ui';
import { firebaseApp } from '@/lib/firebase';
import { isLegacyFamilyRole } from '@/lib/roles';
import { ROLES } from '@/types';
import { useBootDone } from '@/lib/boot';
import { useT } from '@/lib/i18n';

type Level = 'ok' | 'bad' | 'warn';
interface Line {
  level: Level;
  what: string;
  fix?: string;
}

const ICON = {
  ok: <CheckCircle2 size={17} className="text-status-good" />,
  bad: <XCircle size={17} className="text-status-critical" />,
  warn: <AlertTriangle size={17} className="text-status-warning" />,
};

export default function CheckPage() {
  const t = useT();
  useBootDone();
  const [lines, setLines] = useState<Line[] | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get('email') ?? '').trim().toLowerCase();
    const password = String(form.get('password') ?? '');

    setBusy(true);
    const out: Line[] = [];
    let secondary: FirebaseApp | null = null;

    try {
      /* 1 — is this build even wired to a project? ------------------------ */
      if (!firebaseApp) {
        out.push({
          level: 'bad',
          what: 'This build has no Firebase configuration at all.',
          fix: 'The five VITE_FIREBASE_* variables are missing from the deployment. Add them in Vercel → Settings → Environment Variables, then redeploy. They are read at build time, so an existing deployment will not pick them up.',
        });
        setLines(out);
        return;
      }
      out.push({
        level: 'ok',
        what: `Connected to Firebase project "${firebaseApp.options.projectId}".`,
      });

      secondary = initializeApp(firebaseApp.options, `check-${Date.now()}`);
      const auth = getAuth(secondary);
      const db = getFirestore(secondary);

      /* 2 — does the password work? -------------------------------------- */
      let uid: string;
      try {
        const credential = await signInWithEmailAndPassword(auth, email, password);
        uid = credential.user.uid;
        out.push({ level: 'ok', what: `Firebase Auth accepted the password. Your uid is ${uid}.` });
      } catch (err) {
        const code = (err as { code?: string })?.code ?? '';
        out.push({
          level: 'bad',
          what:
            code === 'auth/invalid-credential' || code === 'auth/user-not-found' || code === 'auth/wrong-password'
              ? 'Firebase Auth rejected that email and password.'
              : code === 'auth/user-disabled'
                ? 'That account is disabled in Firebase Authentication.'
                : code === 'auth/operation-not-allowed'
                  ? 'Email and password sign-in is switched off for this project.'
                  : `Firebase Auth refused the sign-in (${code || 'unknown error'}).`,
          fix:
            code === 'auth/operation-not-allowed'
              ? 'Firebase console → Build → Authentication → Sign-in method → Email/Password → Enable.'
              : code === 'auth/user-disabled'
                ? 'Firebase console → Authentication → find the row → ⋮ → Enable account.'
                : 'Check the spelling, or create the account in Firebase console → Authentication → Add user. If the email is right then the password is wrong. Use Forgot password.',
        });
        setLines(out);
        return;
      }

      /* 3 — is there a profile? ------------------------------------------ */
      let profile: Record<string, unknown> | undefined;
      try {
        const snap = await getDoc(doc(db, 'users', uid));
        profile = snap.exists() ? (snap.data() as Record<string, unknown>) : undefined;
      } catch {
        out.push({
          level: 'bad',
          what: 'Firestore refused to read your own profile document.',
          fix: 'The security rules in the console are older than this build, or were never published. Firebase console → Firestore Database → Rules → paste firestore.rules from the project → Publish.',
        });
        setLines(out);
        return;
      }

      if (!profile) {
        out.push({
          level: 'bad',
          what: `There is no document at users/${uid}. This is why the password is accepted and then nothing happens. The app signs the account straight back out rather than guess a role.`,
          fix: `Firebase console → Firestore Database → users → Add document, with the document ID exactly ${uid}, and fields: role (string), schoolId (string), email (string), firstName (string), lastName (string), status (string, "active").`,
        });
        setLines(out);
        return;
      }
      out.push({ level: 'ok', what: `Profile found at users/${uid}.` });

      /* 4 — the role ------------------------------------------------------ */
      const role = profile.role as string | undefined;
      if (!role) {
        out.push({ level: 'bad', what: 'The profile has no "role" field.', fix: `Add role (string). One of: ${ROLES.join(', ')}.` });
      } else if (isLegacyFamilyRole(role)) {
        /*
         * Not a fault. `parent` and `student` were merged into `pg`, the app
         * translates them as it reads a profile, and the security rules answer
         * to all three — so this account signs in and works exactly as it did.
         * Saying "matches nothing" here would send a working family to the
         * school office during precisely the window the merge is meant to be
         * invisible.
         */
        out.push({
          level: 'ok',
          what: `Role is "${role}", which the app reads as Parent / Guardian. It works as it is.`,
        });
      } else if (!ROLES.includes(role as never)) {
        out.push({
          level: 'bad',
          what: `The role is "${role}", which matches nothing.`,
          fix: `Use exactly one of: ${ROLES.join(', ')}. Note that "superadmin" has no underscore. "super_admin" matches nothing and is the usual typo.`,
        });
      } else {
        out.push({ level: 'ok', what: `Role is "${role}".` });
      }

      /* 5 — the school ---------------------------------------------------- */
      const schoolId = profile.schoolId as string | undefined;

      if (role === 'owner') {
        out.push({
          level: 'ok',
          what: 'This is the platform owner account, so it carries no school. That is correct. It lands on the Schools screen.',
        });
      } else if (!schoolId) {
        out.push({
          level: 'bad',
          what: 'The profile has no "schoolId". This is the single most common cause: the account exists, the password is right, and sign-in is refused with "This account is not attached to a school yet."',
          fix: 'Add schoolId (string) to this document, matching the id of a document in the schools collection. If you have not created a school yet, sign in as the owner account and create one from the Schools screen.',
        });
      } else {
        try {
          const school = await getDoc(doc(db, 'schools', schoolId));
          if (!school.exists()) {
            out.push({
              level: 'bad',
              what: `The profile points at school "${schoolId}", but no such document exists in the schools collection.`,
              fix: 'Either correct the schoolId on this profile, or create that school from the owner account.',
            });
          } else {
            out.push({ level: 'ok', what: `School "${schoolId}" exists: ${(school.data() as { name?: string }).name ?? 'unnamed'}.` });

            const settings = await getDoc(doc(db, 'schools', schoolId, 'settings', 'school'));
            if (!settings.exists()) {
              out.push({
                level: 'warn',
                what: `schools/${schoolId}/settings/school is missing. Sign-in will work and then screens will show "Your School" or fail.`,
                fix: 'Recreate the school from the owner account. The seed is a merge, so it repairs rather than duplicates.',
              });
            } else {
              out.push({ level: 'ok', what: 'The school has its settings document.' });
            }
          }
        } catch {
          out.push({
            level: 'warn',
            what: 'Could not read the school record. The rules may be older than this build.',
            fix: 'Firebase console → Firestore Database → Rules → paste firestore.rules → Publish.',
          });
        }
      }

      /* 6 — suspended? ---------------------------------------------------- */
      if (profile.status === 'suspended') {
        out.push({ level: 'bad', what: 'The profile status is "suspended".', fix: 'Set status to "active".' });
      }

      await signOut(auth).catch(() => {});
    } catch (err) {
      out.push({
        level: 'bad',
        what: err instanceof Error ? err.message : 'Something unexpected went wrong.',
      });
    } finally {
      if (secondary) await deleteApp(secondary).catch(() => {});
      setLines(out);
      setBusy(false);
    }
  };

  const verdict = lines?.some((l) => l.level === 'bad')
    ? 'bad'
    : lines?.some((l) => l.level === 'warn')
      ? 'warn'
      : 'ok';

  return (
    <>
      <Seo title={t('Check my sign-in')} description={t('Diagnose a sign-in problem.')} path="/check" icon="/icon.svg" noindex />

      <div className="min-h-[100dvh] surface-page">
        <header
          className="flex items-center justify-between px-5 pb-3 sm:px-8"
          style={{ paddingTop: 'calc(env(safe-area-inset-top) + 1rem)' }}
        >
          <Link to="/" aria-label={t('GetSchool home')}><Mark size={30} /></Link>
          <LangToggle compact />
          <ThemeToggle compact />
        </header>

        <main className="mx-auto max-w-2xl px-5 pb-20 sm:px-8">
          <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-brand-700/10 text-brand-700 dark:text-brand-700">
            <Stethoscope size={20} />
          </span>
          <h1 className="mt-4 font-display text-[1.9rem] font-bold leading-tight text-primary">
            {t("Why can't I sign in?")}
          </h1>
          <p className="mt-2 text-[14.5px] leading-relaxed text-secondary">
            {t('Type the email and password you were trying. This checks each step in the order the app checks them and tells you which one fails and how to fix it. Nothing is saved, and this page never changes anything.')}
          </p>

          <Card className="mt-7 p-6">
            <form onSubmit={run} className="space-y-4">
              <Field label={t('Email address')} required>
                <Input name="email" type="email" required autoComplete="off" placeholder="you@school.ng" />
              </Field>
              <Field label={t('Password')} required>
                <Input name="password" type="password" required autoComplete="off" />
              </Field>
              <Button type="submit" full size="lg" loading={busy}>
                {t('Run the check')}
              </Button>
            </form>
          </Card>

          {lines && (
            <div className="mt-8">
              <Alert
                tone={verdict === 'bad' ? 'critical' : verdict === 'warn' ? 'warning' : 'good'}
                title={
                  verdict === 'bad'
                    ? 'Found the problem'
                    : verdict === 'warn'
                      ? 'Sign-in works, but something is incomplete'
                      : 'Everything checks out. This account can sign in'
                }
              >
                {verdict === 'bad'
                  ? 'The first red line below is the one to fix. The rest may clear up on their own once it does.'
                  : verdict === 'warn'
                    ? 'You can sign in, but a screen will misbehave until the warning below is dealt with.'
                    : 'If it still will not let you in, the browser may be holding an old session. Try a private window.'}
              </Alert>

              <ol className="mt-5 space-y-3">
                {lines.map((line, i) => (
                  <li key={i} className="flex gap-3 rounded-xl border border-hairline p-4">
                    <span className="mt-0.5 shrink-0">{ICON[line.level]}</span>
                    <div className="min-w-0">
                      <p className="text-[14px] leading-relaxed text-primary">{line.what}</p>
                      {line.fix && (
                        <p className="mt-2 text-[13px] leading-relaxed text-secondary">
                          <strong className="text-primary">Fix:</strong> {line.fix}
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          )}

          <Link
            to="/login"
            className="mt-10 inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-secondary transition-colors hover:text-primary"
          >
            <ArrowLeft size={15} />
            {t('Back to sign in')}
          </Link>
        </main>
      </div>
    </>
  );
}
