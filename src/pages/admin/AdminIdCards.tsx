/**
 * Admin → ID cards. Pick a pupil, add a photo, download the card as a PDF.
 *
 * NOTHING IS SAVED
 *
 * The photo is read from the device into memory, cropped on a canvas and
 * drawn into the PDF. It is never uploaded, and nothing on this screen writes
 * to the database: the details come from the pupil's record, can be edited
 * here for this one card, and are forgotten when the page is left. So the
 * feature costs no storage however many cards a school prints, and a
 * correction made here never changes the real record.
 */

import { useT } from '@/lib/i18n';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Camera, Download, IdCard, ImageOff, RotateCcw } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert, Button, Card, Field, Input, Select, useToast } from '@/components/ui';
import { Hint } from '@/components/ui/Hint';
import { ClassPicker } from '@/components/ClassPicker';
import { useSchool } from '@/context/SchoolContext';
import { useAsync } from '@/hooks/useAsync';
import { getGuardian, listStudents } from '@/lib/db';
import { toDataUrl } from '@/lib/cloudinary';
import { saveFile } from '@/lib/download';
import { formatLongDate } from '@/lib/format';
import { cn } from '@/lib/cn';
import { studentVerifyUrl } from '@/lib/verifyLinks';
import { requireSchool } from '@/lib/tenant';
import { CARD_PX, IdCardFace, ScaledCard, type CardIssuer } from '@/components/cards/CardFaces';
import { cardPdf, type CardSheet } from '@/lib/cardExport';

/** What the office can edit on one card. */
interface IdCardData {
  fullName: string;
  className: string;
  admissionNo: string;
  gender: string;
  dateOfBirth: string;
  bloodGroup: string;
  guardianPhone: string;
  validity: string;
}

function idCardFilename(fullName: string, admissionNo: string): string {
  const bit = `${fullName}_${admissionNo}`.replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '');
  return `ID_card_${bit || 'student'}.pdf`;
}
import type { Student } from '@/types';

const SWATCHES = ['#26272b', '#b91c1c', '#1d4ed8', '#047857', '#7e22ce', '#b45309'];

/**
 * Any picture, as a JPEG or PNG data URL jsPDF can read.
 *
 * `aspect` crops from the centre (3/4 for a passport photo); without it the
 * picture keeps its shape. Everything stays in memory.
 */
function normalise(src: string, maxW: number, aspect?: number, png = false): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      let sw = img.naturalWidth;
      let sh = img.naturalHeight;
      let sx = 0;
      let sy = 0;
      if (aspect) {
        if (sw / sh > aspect) {
          const w = sh * aspect;
          sx = (sw - w) / 2;
          sw = w;
        } else {
          const h = sw / aspect;
          sy = (sh - h) / 2;
          sh = h;
        }
      }
      const scale = Math.min(1, maxW / sw);
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(sw * scale);
      canvas.height = Math.round(sh * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) return reject(new Error('This browser cannot prepare the picture.'));
      if (!png) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL(png ? 'image/png' : 'image/jpeg', 0.88));
    };
    img.onerror = () => reject(new Error('That picture could not be read. Try a JPG or PNG.'));
    img.src = src;
  });
}

function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('That file could not be read.'));
    reader.readAsDataURL(file);
  });
}

function fullName(s: Student): string {
  return [s.firstName, s.middleName, s.lastName].filter(Boolean).join(' ');
}

type Fields = Pick<
  IdCardData,
  'fullName' | 'className' | 'admissionNo' | 'gender' | 'dateOfBirth' | 'bloodGroup' | 'guardianPhone' | 'validity'
>;

const EMPTY: Fields = {
  fullName: '',
  className: '',
  admissionNo: '',
  gender: '',
  dateOfBirth: '',
  bloodGroup: '',
  guardianPhone: '',
  validity: '',
};

export default function AdminIdCards() {
  const t = useT();
  const toast = useToast();
  const { classes, settings, currentSession } = useSchool();
  const [classId, setClassId] = useState('');
  const [studentId, setStudentId] = useState('');
  const [fields, setFields] = useState<Fields>(EMPTY);
  const [photo, setPhoto] = useState('');
  const [sheet, setSheet] = useState<CardSheet>('a4');
  const [colour, setColour] = useState(settings.brandPrimary || '#26272b');
  const [qr, setQr] = useState('');
  const frontRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  /* Bumped by "Reset from record" to refill the details without touching the photo. */
  const [refill, setRefill] = useState(0);

  /* The school's logo and the principal's signature, read once into memory. */
  const { data: brand } = useAsync(async () => {
    const [logo, signature] = await Promise.all([
      settings.logoURL ? toDataUrl(settings.logoURL).then((d) => (d ? normalise(d, 300, undefined, true) : '')).catch(() => '') : '',
      settings.principalSignatureURL
        ? toDataUrl(settings.principalSignatureURL).then((d) => (d ? normalise(d, 400, undefined, true) : '')).catch(() => '')
        : '',
    ]);
    return { logo, signature };
  }, [settings.logoURL, settings.principalSignatureURL]);

  const { data: students, loading } = useAsync(
    () => (classId ? listStudents({ classId }) : Promise.resolve([] as Student[])),
    [classId],
  );
  const roster = useMemo(
    () => [...(students ?? [])].sort((a, b) => fullName(a).localeCompare(fullName(b))),
    [students],
  );
  const student = roster.find((s) => s.id === studentId);

  /* Picking a pupil fills the card from their record. The photo starts empty. */
  const lastStudent = useRef<string>('');
  useEffect(() => {
    if (!student) {
      setFields(EMPTY);
      return;
    }
    if (lastStudent.current !== student.id) setPhoto('');
    lastStudent.current = student.id;
    setError('');
    setFields({
      fullName: fullName(student),
      className: student.className,
      admissionNo: student.admissionNo,
      gender: student.gender,
      dateOfBirth: student.dateOfBirth ? formatLongDate(student.dateOfBirth) : '',
      bloodGroup: student.bloodGroup ?? '',
      guardianPhone: '',
      validity: currentSession?.name ?? '',
    });
    let live = true;
    void getGuardian(student.id)
      .then((g) => {
        if (live && g?.guardianPhone) setFields((f) => ({ ...f, guardianPhone: g.guardianPhone }));
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [student, currentSession?.name, refill]);

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    try {
      setPhoto(await normalise(await readFile(file), 600, 3 / 4));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That picture could not be used.');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const useRecordPhoto = async () => {
    if (!student?.photoURL) return;
    const data = await toDataUrl(student.photoURL).catch(() => null);
    if (!data) return setError('The photo on the record could not be loaded. Add one from this device instead.');
    setPhoto(await normalise(data, 600, 3 / 4));
  };

  /* The QR opens GetSchool Verify for this pupil. */
  useEffect(() => {
    if (!studentId) return setQr('');
    let live = true;
    void import('qrcode')
      .then(({ default: QRCode }) => QRCode.toDataURL(studentVerifyUrl(requireSchool(), studentId), { margin: 1, width: 300, errorCorrectionLevel: 'M' }))
      .then((url) => live && setQr(url))
      .catch(() => live && setQr(''));
    return () => {
      live = false;
    };
  }, [studentId]);

  const issuer: CardIssuer = {
    name: settings.name || t('School'),
    short: settings.name || t('School'),
    rc: settings.motto ?? '',
    logo: brand?.logo || undefined,
    address: [settings.address, settings.city, settings.state].filter((s) => s?.trim()).join(', '),
    phone: (settings.phone ?? []).filter(Boolean).join(', '),
    email: settings.email ?? '',
    signature: brand?.signature || undefined,
    signatory: settings.principalName ?? '',
    signatoryTitle: t('Principal'),
    notice: t('This card belongs to the school and identifies the holder as a student. It is not transferable. If found, please return it to the school.'),
    color: colour,
    foot: t('Valid for {session}', { session: fields.validity || '…' }),
  };
  const holder = {
    name: fields.fullName,
    role: fields.className,
    photo,
    facts: [
      [t('Admission no'), fields.admissionNo],
      [t('Session'), fields.validity],
    ] as [string, string][],
    more: [
      [t('Date of birth'), fields.dateOfBirth],
      [t('Gender'), fields.gender],
      [t('Blood group'), fields.bloodGroup],
      [t('Emergency contact'), fields.guardianPhone],
    ].filter(([, v]) => v) as [string, string][],
  };

  const download = async () => {
    if (!fields.fullName.trim()) return setError(t('Choose a student first.'));
    if (!frontRef.current || !backRef.current) return;
    setBusy(true);
    setError('');
    try {
      const blob = await cardPdf({ front: frontRef.current, back: backRef.current, w: 54, h: 85.6, sheet, title: `${issuer.name}: ${fields.fullName}` });
      const outcome = await saveFile(idCardFilename(fields.fullName, fields.admissionNo), blob);
      if (outcome.status === 'saved') toast.success(t('ID card downloaded'), t('Nothing was saved to the school’s records.'));
      else if (outcome.status === 'unsupported') setError(outcome.reason);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('The card could not be made.'));
    } finally {
      setBusy(false);
    }
  };

  const index = roster.findIndex((s) => s.id === studentId);
  const next = index >= 0 ? roster[index + 1] : undefined;
  const set = (key: keyof Fields) => (event: { target: { value: string } }) =>
    setFields((f) => ({ ...f, [key]: event.target.value }));

  /* Named in the order they appear on the card, so the sentence reads the way
     the card is laid out rather than the way the object is. */
  const missingSchoolDetails = useMemo(
    () =>
      [
        !settings.address?.trim() && t('the school address'),
        !(settings.phone ?? []).filter(Boolean).length && t('a telephone number'),
        !settings.principalSignatureURL && t("the principal's signature"),
      ].filter((label): label is string => Boolean(label)),
    [settings.address, settings.phone, settings.principalSignatureURL, t],
  );

  return (
    <>
      <PageHeader
        title={t('ID cards')}
        actions={
          <Hint label={t('About ID cards')}>
            {t('Choose a student and add a photo; the card fills in from their record. Edits here are for this card only. Nothing is saved: the photo stays on this device and is gone when you leave the page. Download the PDF and print it at 100%.')}
          </Hint>
        }
      />

      {/*
        WHAT THE CARD FILLS IN BY ITSELF, AND WHERE FROM.

        The school's address, its telephone number and the principal's
        signature are not typed on this screen — they are read from Settings
        and printed on every card the school makes. That is the right design
        and it has one failure mode: when a school has not filled them in, the
        card simply prints without them and nothing on this screen says why,
        so the office concludes the card "does not have an address on it".

        This is that missing sentence. It names only what is actually absent,
        and it is a notice rather than a block — a card without a motto is a
        perfectly good card, and nobody should be stopped from printing one
        the afternoon before resumption.
      */}
      {missingSchoolDetails.length > 0 && (
        <Alert tone="info" className="mb-5">
          {t('These are printed on every card and come from Settings, where they are not filled in yet:')}{' '}
          <strong>{missingSchoolDetails.join(', ')}</strong>.{' '}
          <Link to="/admin/settings" className="font-semibold underline underline-offset-2">
            {t('Open Settings')}
          </Link>
        </Alert>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,25rem)] lg:items-start">
        {/* -------------------------------------------------------- the form */}
        <div className="space-y-5">
          <Card>
            <div className="grid gap-4 sm:grid-cols-2">
              <ClassPicker
                classes={classes}
                value={{ classId: classId || undefined }}
                onChange={(filter) => {
                  setClassId(filter.classId ?? '');
                  setStudentId('');
                }}
              />
              <Field label={t('Student')}>
                <Select value={studentId} onChange={(e) => setStudentId(e.target.value)} disabled={!classId || loading}>
                  <option value="">{!classId ? 'Choose a class first' : loading ? 'Loading…' : 'Choose a student'}</option>
                  {roster.map((s) => (
                    <option key={s.id} value={s.id}>
                      {fullName(s)} · {s.admissionNo}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
          </Card>

          {student && (
            <>
              <Card>
                <h2 className="text-[15px] font-bold text-primary">{t('Photo')}</h2>
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => void onFile(e.target.files?.[0])}
                  />
                  <Button icon={<Camera size={16} />} onClick={() => fileRef.current?.click()}>
                    {photo ? 'Change photo' : 'Add photo'}
                  </Button>
                  {student.photoURL && !photo && (
                    <Button variant="outline" onClick={() => void useRecordPhoto()}>
                      {t('Use photo on record')}
                    </Button>
                  )}
                  {photo && (
                    <Button variant="ghost" icon={<ImageOff size={16} />} onClick={() => setPhoto('')}>
                      {t('Remove')}
                    </Button>
                  )}
                </div>
                <p className="mt-2 text-[12.5px] text-muted">{t('Cropped to passport shape from the centre. Not uploaded.')}</p>
              </Card>

              <Card>
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-[15px] font-bold text-primary">{t('Details on the card')}</h2>
                  <button
                    type="button"
                    onClick={() => setRefill((n) => n + 1)}
                    className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-secondary hover:text-primary"
                  >
                    <RotateCcw size={13} aria-hidden /> {t('Reset from record')}
                  </button>
                </div>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <Field label={t('Full name')} className="sm:col-span-2">
                    <Input value={fields.fullName} onChange={set('fullName')} maxLength={60} />
                  </Field>
                  <Field label={t('Class')}>
                    <Input value={fields.className} onChange={set('className')} maxLength={30} />
                  </Field>
                  <Field label={t('Admission number')}>
                    <Input value={fields.admissionNo} onChange={set('admissionNo')} maxLength={30} />
                  </Field>
                  <Field label={t('Gender')}>
                    <Input value={fields.gender} onChange={set('gender')} maxLength={12} />
                  </Field>
                  <Field label={t('Blood group')}>
                    <Input value={fields.bloodGroup} onChange={set('bloodGroup')} maxLength={6} placeholder={t('Optional')} />
                  </Field>
                  <Field label={t('Date of birth')}>
                    <Input value={fields.dateOfBirth} onChange={set('dateOfBirth')} maxLength={30} />
                  </Field>
                  <Field label={t('Emergency contact')}>
                    <Input value={fields.guardianPhone} onChange={set('guardianPhone')} maxLength={30} placeholder={t('Guardian’s phone')} />
                  </Field>
                  <Field label={t('Valid for')}>
                    <Input value={fields.validity} onChange={set('validity')} maxLength={24} placeholder="2026/2027" />
                  </Field>
                </div>
              </Card>
            </>
          )}
        </div>

        {/* ----------------------------------------- preview and download */}
        <div className="space-y-4 lg:sticky lg:top-20">
          <Card>
            {student ? (
              <div className="flex flex-wrap items-start justify-center gap-4">
                {(['front', 'back'] as const).map((side) => (
                  <figure key={side} className="space-y-2 text-center">
                    <ScaledCard width={CARD_PX.w} height={CARD_PX.h} scale={0.86}>
                      <IdCardFace ref={side === 'front' ? frontRef : backRef} side={side} kind={t('Student identity card')} holder={holder} issuer={issuer} qr={qr} qrLabel={t('Scan to verify')} />
                    </ScaledCard>
                    <figcaption className="text-[11.5px] font-semibold uppercase tracking-[0.1em] text-muted">{side === 'front' ? t('Front') : t('Back')}</figcaption>
                  </figure>
                ))}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">
                  <IdCard size={22} aria-hidden />
                </span>
                <p className="text-[14px] text-muted">{t('Choose a class and a student to see their card.')}</p>
              </div>
            )}

            <div className="mt-5 space-y-4 border-t border-hairline pt-4">
              <div>
                <p className="mb-2 text-[13px] font-semibold text-primary">{t('Card colour')}</p>
                <div className="flex flex-wrap items-center gap-2">
                  {[...new Set([settings.brandPrimary, ...SWATCHES].filter(Boolean) as string[])].map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setColour(hex)}
                      aria-label={`Colour ${hex}`}
                      className={cn(
                        'h-8 w-8 rounded-full ring-offset-2 ring-offset-[var(--surface-card)] transition',
                        colour.toLowerCase() === hex.toLowerCase() ? 'ring-2 ring-[var(--text-primary)]' : 'ring-1 ring-black/10',
                      )}
                      style={{ background: hex }}
                    />
                  ))}
                  <label className="relative h-8 w-8 cursor-pointer overflow-hidden rounded-full ring-1 ring-black/10" title={t('Any colour')}>
                    <span className="absolute inset-0" style={{ background: 'conic-gradient(red, yellow, lime, cyan, blue, magenta, red)' }} />
                    <input type="color" value={colour} onChange={(e) => setColour(e.target.value)} className="absolute inset-0 opacity-0" aria-label={t('Pick any colour')} />
                  </label>
                </div>
              </div>

              <div>
                <p className="mb-2 text-[13px] font-semibold text-primary">{t('Print on')}</p>
                <Select value={sheet} onChange={(e) => setSheet(e.target.value as CardSheet)} aria-label={t('Print on')}>
                  <option value="a4">{t('A4 paper (cut out)')}</option>
                  <option value="card">{t('Card size')}</option>
                </Select>
                <p className="mt-1.5 text-[12px] text-muted">
                  {sheet === 'a4'
                    ? t('Front and back side by side with cut marks. Any printer.')
                    : t('Two pages, 54 × 85.6 mm. For an ID card printer or a print shop.')}
                </p>
              </div>

              {error && <Alert tone="critical">{error}</Alert>}

              <Button full icon={<Download size={16} />} loading={busy} disabled={!student} onClick={() => void download()}>
                {t('Download PDF')}
              </Button>
              {next && (
                <Button full variant="outline" onClick={() => setStudentId(next.id)}>
                  Next: {fullName(next)} <ArrowRight size={15} aria-hidden />
                </Button>
              )}
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
