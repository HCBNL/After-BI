import { useEffect, useState } from 'react';
import { doc, setDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { DEFAULT_PRICES, naira, useSettings } from '../../lib/hooks';
import { Info, Toggle, useToast } from '../../components/ui';
import { logActivity } from '../../lib/activity';

export default function AdminSettings() {
  const settings = useSettings();
  const [f, setF] = useState(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useToast();
  useEffect(() => { if (settings._loaded) setF((p) => p || { ...DEFAULT_PRICES, ...settings }); }, [settings]);
  if (!f) return null;

  const save = async () => {
    setBusy(true);
    try {
      await setDoc(doc(db, 'settings', 'public'), {
        monthlyNaira: Number(f.monthlyNaira) || 0,
        yearlyNaira: Number(f.yearlyNaira) || 0,
        yearlyMonths: Number(f.yearlyMonths) || 12,
        monthlyUsd: Number(f.monthlyUsd) || 0,
        yearlyUsd: Number(f.yearlyUsd) || 0,
        usdRate: Number(f.usdRate) || 1500,
        usdMode: f.usdMode === 'usd' ? 'usd' : 'ngn',
      }, { merge: true });
      logActivity('Changed prices', `₦${f.monthlyNaira}/month, ₦${f.yearlyNaira}/year · $${f.monthlyUsd}/month, $${f.yearlyUsd}/year · ${f.usdMode === 'usd' ? 'charged in dollars' : `₦${f.usdRate} per $1`}`);
      setToast('Settings saved');
    } catch (e) {
      setToast(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="card-plain">
        <div style={{ fontWeight: 800, fontSize: 16, marginBottom: 14 }}>Nigeria (Naira)</div>
        <div className="field"><label>Monthly price (₦)</label><input className="input" type="number" value={f.monthlyNaira} onChange={(e) => setF({ ...f, monthlyNaira: e.target.value })} /></div>
        <div className="row2">
          <div className="field"><label>Yearly price (₦)</label><input className="input" type="number" value={f.yearlyNaira} onChange={(e) => setF({ ...f, yearlyNaira: e.target.value })} /></div>
          <div className="field"><label>Months a yearly plan gives</label><input className="input" type="number" value={f.yearlyMonths} onChange={(e) => setF({ ...f, yearlyMonths: e.target.value })} /></div>
        </div>
        <p className="hint">Now: {naira(f.monthlyNaira)} a month, or {naira(f.yearlyNaira)} for {f.yearlyMonths} months.</p>
      </div>
      <div className="card-plain" style={{ marginTop: 16 }}>
        <div style={{ fontWeight: 800, fontSize: 16, marginBottom: 14 }}>Outside Nigeria (US dollars)<Info title="Who pays in dollars" icon="globe">Nigeria pays the Naira prices above. Every other country pays these dollar prices.</Info></div>
        <div className="row2">
          <div className="field"><label>Monthly price ($)</label><input className="input" type="number" step="0.01" value={f.monthlyUsd ?? 6.99} onChange={(e) => setF({ ...f, monthlyUsd: e.target.value })} /></div>
          <div className="field"><label>Yearly price ($)</label><input className="input" type="number" step="0.01" value={f.yearlyUsd ?? 83.88} onChange={(e) => setF({ ...f, yearlyUsd: e.target.value })} /></div>
        </div>
        <div style={{ padding: '6px 0 2px' }}>
          <Toggle on={f.usdMode === 'usd'} onClick={() => setF({ ...f, usdMode: f.usdMode === 'usd' ? 'ngn' : 'usd' })} label="Charge in real US dollars" />
        </div>
        {f.usdMode === 'usd' ? (
          <p className="hint">Charging in real dollars<Info title="Real US dollars is on" icon="alert">Cards are charged in dollars. Only use this once USD is enabled in Paystack, or payments will fail.</Info></p>
        ) : (
          <>
            <div className="field" style={{ marginTop: 10 }}><label>Naira per $1 (used to charge the dollar price in Naira)</label><input className="input" type="number" value={f.usdRate ?? 1500} onChange={(e) => setF({ ...f, usdRate: e.target.value })} /></div>
            <p className="hint">Now: ${f.monthlyUsd ?? 6.99} a month is charged as {naira(Math.round((Number(f.monthlyUsd ?? 6.99) || 0) * (Number(f.usdRate) || 1500)))}, and ${f.yearlyUsd ?? 83.88} a year as {naira(Math.round((Number(f.yearlyUsd ?? 83.88) || 0) * (Number(f.usdRate) || 1500)))}.<Info title="Real US dollars is off" icon="globe">The dollar price is charged in Naira at this rate, and the customer&apos;s bank converts it. Keep the rate close to the real one.</Info></p>
          </>
        )}
      </div>
      <button className="btn btn-accent" style={{ marginTop: 20 }} disabled={busy} onClick={save}>{busy ? 'Saving' : 'Save settings'}</button>
      {toast}
    </div>
  );
}
