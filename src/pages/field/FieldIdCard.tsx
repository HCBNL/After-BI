/**
 * Field staff → My ID card.
 *
 * The staff member fills in their position, location and phone (saved to
 * their own profile, so the business card uses the same details), chooses a
 * photo and frames their face, and downloads the card. The card is the
 * Contoric ID card (components/cards/CardFaces), the same as AfterBI's. The photo is never
 * uploaded: it can be remembered on this device only, for the next visit.
 */

import { useT } from '@/lib/i18n';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Download, ImageOff, Save } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert, Button, Card, Field, Input, Select, Switch, useToast } from '@/components/ui';
import { Hint } from '@/components/ui/Hint';
import { PhotoCropper } from '@/components/PhotoCropper';
import { Mark } from '@/components/brand/Mark';
import { useAuth } from '@/context/AuthContext';
import { staffVerifyUrl } from '@/lib/verifyLinks';
import { saveFile } from '@/lib/download';
import { COMPANY, staffNumber } from '@/lib/staffCard';
import { CARD_PX, IdCardFace, ScaledCard, type CardIssuer } from '@/components/cards/CardFaces';
import { cardPdf, type CardSheet } from '@/lib/cardExport';

const photoKey = (uid: string) => `gs.field.photo.${uid}`;

function readStored(key: string): string {
  try {
    return localStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
}

/** The staff member's details, from their profile, editable and saveable. */
export function useFieldDetails() {
  const { user, patchProfile } = useAuth();
  const [details, setDetails] = useState({
    fullName: user ? `${user.firstName} ${user.lastName}` : '',
    position: user?.position ?? '',
    location: user?.location ?? '',
    phone: user?.phone ?? '',
  });
  const [saving, setSaving] = useState(false);
  const save = async () => {
    setSaving(true);
    try {
      await patchProfile({ position: details.position.trim(), location: details.location.trim(), phone: details.phone.trim() });
    } finally {
      setSaving(false);
    }
  };
  const staffNo = user ? staffNumber(user.id) : '';
  const email = user?.email ?? '';
  return { user, details, setDetails, save, saving, staffNo, email };
}

export default function FieldIdCard() {
  const t = useT();
  const toast = useToast();
  const { user, details, setDetails, save, saving, staffNo } = useFieldDetails();
  const [source, setSource] = useState('');
  const [photo, setPhoto] = useState(() => (user ? readStored(photoKey(user.id)) : ''));
  const [remember, setRemember] = useState(() => Boolean(user && readStored(photoKey(user.id))));
  const [sheet, setSheet] = useState<CardSheet>('a4');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [qr, setQr] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const frontRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLDivElement>(null);

  const onCrop = useCallback((data: string) => setPhoto(data), []);

  /* The QR opens GetSchool Verify, which confirms the holder and offers their contact. */
  useEffect(() => {
    let live = true;
    void import('qrcode')
      .then(({ default: QRCode }) => QRCode.toDataURL(staffVerifyUrl(staffNo, user?.id), { margin: 1, width: 320, errorCorrectionLevel: 'M' }))
      .then((url) => live && setQr(url))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [staffNo, user?.id]);

  /* Remember the framed photo on this device only, when asked to. */
  useEffect(() => {
    if (!user) return;
    try {
      if (remember && photo) localStorage.setItem(photoKey(user.id), photo);
      if (!remember) localStorage.removeItem(photoKey(user.id));
    } catch {
      /* storage full or blocked: it simply is not remembered */
    }
  }, [remember, photo, user]);

  const onFile = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setSource(String(reader.result));
    reader.onerror = () => setError(t('That picture could not be read. Try a JPG or PNG.'));
    reader.readAsDataURL(file);
    if (fileRef.current) fileRef.current.value = '';
  };

  const issuer: CardIssuer = {
    name: COMPANY.name,
    short: 'GetSchool',
    rc: COMPANY.rc,
    logoNode: <Mark size={24} />,
    address: COMPANY.address,
    phone: `${COMPANY.phone}, ${COMPANY.phone2}`,
    email: COMPANY.email,
    website: COMPANY.website,
    signature: '/proposal/signature.png',
    signatory: COMPANY.ceo,
    signatoryTitle: COMPANY.ceoTitle,
    notice: t('The holder of this card is a member of staff of GetSchool Technology Ltd. This card is the property of the company and is not transferable. If found, please return it to:'),
    color: '#26272b',
    accent: '#ff0a22',
    foot: t('Better schools, brighter futures.'),
  };
  const holder = {
    name: details.fullName,
    role: details.position || t('Position'),
    sub: details.location,
    photo,
    facts: [
      [t('Staff no'), staffNo],
      [t('Phone'), details.phone],
    ] as [string, string][],
  };

  const download = async () => {
    if (!details.fullName.trim() || !details.position.trim()) return setError(t('Fill in your name and position first.'));
    if (!frontRef.current || !backRef.current) return;
    setError('');
    setBusy(true);
    try {
      const blob = await cardPdf({
        front: frontRef.current,
        back: backRef.current,
        w: 54,
        h: 85.6,
        sheet,
        title: `GetSchool staff ID: ${details.fullName}`,
      });
      await saveFile(`GetSchool_staff_ID_${details.fullName.replace(/[^a-z0-9]+/gi, '_')}.pdf`, blob);
    } catch (err) {
      toast.error(t('Could not make the card'), err instanceof Error ? err.message : t('Try again.'));
    } finally {
      setBusy(false);
    }
  };

  const set = (key: keyof typeof details) => (e: { target: { value: string } }) => setDetails((d) => ({ ...d, [key]: e.target.value }));

  return (
    <>
      <PageHeader
        title={t('My ID card')}
        actions={
          <Hint label={t('About your ID card')}>
            {t('Your GetSchool staff ID, front and back. Download it and print at 100%, or take the card size PDF to a print shop. Your photo is not uploaded anywhere.')}
          </Hint>
        }
      />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,27rem)] lg:items-start">
        <div className="space-y-5">
          <Card>
            <h2 className="text-[15px] font-bold text-primary">{t('Your details')}</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field label={t('Full name')} hint={t('As your owner set it. Ask them to change it.')}>
                <Input value={details.fullName} readOnly />
              </Field>
              <Field label={t('Position')}>
                <Input value={details.position} onChange={set('position')} placeholder={t('Field Sales Executive')} maxLength={40} />
              </Field>
              <Field label={t('Location')}>
                <Input value={details.location} onChange={set('location')} placeholder={t('Ikeja, Lagos')} maxLength={40} />
              </Field>
              <Field label={t('Phone')}>
                <Input value={details.phone} onChange={set('phone')} placeholder="0803 000 0000" maxLength={20} />
              </Field>
            </div>
            <Button
              variant="outline"
              className="mt-4"
              icon={<Save size={16} />}
              loading={saving}
              onClick={() => void save().then(() => toast.success(t('Saved'), t('Your card details are updated.')))}
            >
              {t('Save my details')}
            </Button>
          </Card>

          <Card>
            <h2 className="text-[15px] font-bold text-primary">{t('Photo')}</h2>
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
            <div className="mt-3 flex flex-wrap gap-2">
              <Button icon={<Camera size={16} />} onClick={() => fileRef.current?.click()}>
                {photo ? t('Choose another photo') : t('Choose a photo')}
              </Button>
              {photo && (
                <Button
                  variant="ghost"
                  icon={<ImageOff size={16} />}
                  onClick={() => {
                    setPhoto('');
                    setSource('');
                  }}
                >
                  {t('Remove')}
                </Button>
              )}
            </div>
            {source && (
              <div className="mt-4">
                <PhotoCropper src={source} onChange={onCrop} />
              </div>
            )}
            <div className="mt-4">
              <Switch
                checked={remember}
                onChange={setRemember}
                label={t('Remember my photo on this device')}
                description={t('Kept in this browser only, so you do not have to choose it again. Never uploaded.')}
              />
            </div>
          </Card>
        </div>

        <Card className="space-y-5 lg:sticky lg:top-6">
          {/* Both faces at once: front and back, no switch. */}
          <div className="flex flex-wrap items-start justify-center gap-4">
            {(['front', 'back'] as const).map((side) => (
              <figure key={side} className="space-y-2 text-center">
                <ScaledCard width={CARD_PX.w} height={CARD_PX.h} scale={0.86}>
                  <IdCardFace ref={side === 'front' ? frontRef : backRef} side={side} kind={t('Staff identity card')} holder={holder} issuer={issuer} qr={qr} qrLabel={t('Scan to verify')} />
                </ScaledCard>
                <figcaption className="text-[11.5px] font-semibold uppercase tracking-[0.1em] text-muted">{side === 'front' ? t('Front') : t('Back')}</figcaption>
              </figure>
            ))}
          </div>
          <Field label={t('Print on')}>
            <Select value={sheet} onChange={(e) => setSheet(e.target.value as CardSheet)}>
              <option value="a4">{t('A4 paper (cut out)')}</option>
              <option value="card">{t('Card size')}</option>
            </Select>
          </Field>
          {error && <Alert tone="critical">{error}</Alert>}
          <Button full icon={<Download size={16} />} loading={busy} onClick={() => void download()}>
            {t('Download PDF')}
          </Button>
        </Card>
      </div>
    </>
  );
}
