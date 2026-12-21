import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from './Icons';
import { Info, useToast } from './ui';
import { useAuth } from '../context/AuthContext';
import { call } from '../lib/firebase';
import { money, priceFor, useSettings } from '../lib/hooks';
import { isPlayApp } from '../lib/site';

/*
 * Getting full access, with no pricing page.
 *
 * "Get full access" (top bar, the free limit notices, the menu) opens one short checkout sheet: the person
 * taps Monthly or Yearly and the secure payment window opens straight away. Access is the same either
 * way; only the period differs, and the Preplon API (paystackVerify, or the payment webhook) grants that
 * period: 1 month for Monthly, the yearly months (13) for Yearly. Prices come from the Owner section,
 * Settings, so the amounts shown are always the ones the API checks.
 *
 * The payment window can only take one fixed amount, so the choice between the two is made here, at the
 * moment of paying, and nowhere else in the app.
 */

const CheckoutCtx = createContext({ open: () => {} });
export const useCheckout = () => useContext(CheckoutCtx);

/** A button that opens the checkout sheet. Used wherever the free limit stops someone. */
export function GetAccess({ className = 'btn btn-accent', style, children = 'Get full access' }) {
  const { open } = useCheckout();
  if (isPlayApp()) return null;
  return <button type="button" className={className} style={style} onClick={open}>{children}</button>;
}

function loadPaystack() {
  if (window.PaystackPop) return Promise.resolve(window.PaystackPop);
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://js.paystack.co/v1/inline.js';
    s.onload = () => resolve(window.PaystackPop);
    s.onerror = () => reject(new Error('Could not open the payment window. Check your connection and try again.'));
    document.body.appendChild(s);
  });
}

export function CheckoutProvider({ children }) {
  const [shown, setShown] = useState(false);
  const open = useCallback(() => { if (!isPlayApp()) setShown(true); }, []);
  const value = useMemo(() => ({ open }), [open]);
  return (
    <CheckoutCtx.Provider value={value}>
      {children}
      {shown && <CheckoutSheet onClose={() => setShown(false)} />}
    </CheckoutCtx.Provider>
  );
}

function CheckoutSheet({ onClose }) {
  const { profile, paid, isAdmin } = useAuth();
  const settings = useSettings();
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const [toast, setToast] = useToast();
  const price = priceFor(settings, profile?.country);
  const months = price.months;
  const until = profile?.planExpiresAt?.toDate?.();
  const key = import.meta.env.VITE_PAYSTACK_PUBLIC_KEY;

  /* Escape closes it, and nothing behind it scrolls while it is up. */
  useEffect(() => {
    const esc = (e) => e.key === 'Escape' && !busy && onClose();
    window.addEventListener('keydown', esc);
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', esc); document.body.style.overflow = before; };
  }, [busy, onClose]);

  const pay = async (plan) => {
    setErr('');
    if (!key) {
      setErr(isAdmin ? 'Payments are switched off: the payment public key is not set yet. See the setup guide.' : 'Payments are not available right now. Please try again later.');
      return;
    }
    setBusy(plan);
    try {
      const Pop = await loadPaystack();
      Pop.setup({
        key,
        email: profile.email,
        amount: price[plan].charge,
        currency: price[plan].chargeCurrency,
        ref: `PRP_${profile.id.slice(0, 6)}_${Date.now()}`,
        metadata: { uid: profile.id, plan, custom_fields: [{ display_name: 'Name', variable_name: 'name', value: profile.name }] },
        callback: (res) => {
          call('paystackVerify', { reference: res.reference })
            .then(() => { setToast('Payment confirmed. Full access is on.'); window.setTimeout(onClose, 1600); })
            .catch((e) => setErr(e.message))
            .finally(() => setBusy(''));
        },
        onClose: () => setBusy(''),
      }).openIframe();
    } catch (e) {
      setErr(e.message);
      setBusy('');
    }
  };

  const option = (plan, label, p, period) => (
    <button type="button" className="pay-opt" disabled={!!busy} onClick={() => pay(plan)}>
      <span className="pay-opt-t">{label}</span>
      <span className="pay-opt-s">{period}</span>
      <span className="pay-opt-a">{busy === plan ? 'Opening' : money(p.show, p.showCurrency)}</span>
      <Icon name="forward" size={18} />
    </button>
  );

  return (
    <div className="sheet-back" onClick={() => !busy && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label="Get full access" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-grip" aria-hidden />
        <button type="button" className="sheet-x" onClick={onClose} disabled={!!busy} aria-label="Close"><Icon name="x" size={20} /></button>
        <h3>{paid && until ? 'Add more time' : paid ? 'Full access is on' : 'Get full access'}</h3>
        <p className="hint" style={{ margin: '4px 0 18px' }}>
          {paid && until
            ? <>Your access runs until <b style={{ color: 'var(--text)' }}>{until.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</b>. Paying again adds time on top.</>
            : paid ? 'Full access was switched on for you by Preplon. Paying adds time on top of it.' : 'Choose how you want to pay. The secure payment window opens next.'}
        </p>
        {option('monthly', 'Monthly', price.monthly, '1 month')}
        {option('yearly', 'Yearly', price.yearly, `${months} months`)}
        {!price.nigeria && price.monthly.chargeCurrency === 'NGN' && (
          <p className="hint" style={{ margin: '10px 0 0', fontSize: 13, lineHeight: 1.6 }}>
            Charged as {money(price.monthly.chargeShown, 'NGN')} (Monthly) or {money(price.yearly.chargeShown, 'NGN')} (Yearly)
            <Info title="Paying from outside Nigeria" icon="globe">Your card is charged {money(price.monthly.chargeShown, 'NGN')} (Monthly) or {money(price.yearly.chargeShown, 'NGN')} (Yearly). Your bank converts it, so your statement may differ slightly.</Info>
          </p>
        )}
        {err && <div className="err" style={{ marginTop: 12 }}><Icon name="info" size={16} />{err}</div>}
        <p className="hint" style={{ marginTop: 16, fontSize: 12, lineHeight: 1.6 }}>
          <Icon name="lock" size={13} /> Secure payment. No automatic renewal. <Link to="/refunds" className="link" onClick={onClose}>Refunds</Link>
        </p>
      </div>
      {toast}
    </div>
  );
}
