import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Info, Logo } from '../components/ui';
import Footer from '../components/Footer';
import Icon from '../components/Icons';
import { useAuth } from '../context/AuthContext';
import { COMPANY, ENTITY_LINE, LEGAL, UPDATED } from '../data/legal';
import { isPlayApp } from '../lib/site';

/** bare: shown inside the public site, which brings its own header and footer. base: the site's path prefix. */
export default function Legal({ page, bare = false, base = '' }) {
  const { user } = useAuth() || {};
  const doc = LEGAL[page];
  useEffect(() => { document.title = doc.title; }, [doc]);
  const tabs = [['terms', 'Terms'], ['privacy', 'Privacy'], ...(!isPlayApp() || page === 'refunds' ? [['refunds', 'Refunds']] : [])];
  return (
    <div className={`doc-page ${bare ? 'bare' : ''}`}>
      {!bare && (
        <header className="landing-nav doc-nav">
          <Link to="/"><Logo size={32} withName /></Link>
          {user
            ? <Link to="/" className="btn btn-white" style={{ height: 40, padding: '0 22px' }}>Back to Preplon</Link>
            : <Link to="/login" className="btn btn-white" style={{ height: 40, padding: '0 22px' }}>Log in</Link>}
        </header>
      )}
      <div className="doc-bar">
        <nav className="doc-tabs" aria-label="Legal pages">
          {tabs.map(([k, t]) => <Link key={k} to={`${base}/${k}`} className={page === k ? 'on' : ''} aria-current={page === k ? 'page' : undefined}>{t}</Link>)}
        </nav>
        <button type="button" className="doc-print" onClick={() => window.print()}><Icon name="download" size={16} />Save as PDF</button>
      </div>
      <main className="doc-wrap">
        <article className="doc-sheet">
          <header className="doc-head">
            <div className="doc-brand"><Logo size={28} /><span>{COMPANY.legalName}<br /><small>{COMPANY.rc} · Preplon</small></span></div>
            <h1>{doc.title}</h1>
            <p className="doc-date">Last updated {UPDATED}</p>
            <p className="doc-lead">{doc.lead}</p>
          </header>
          <nav className="doc-toc" aria-label="Contents">
            <b>Contents</b>
            <ol>{doc.sections.map(([heading], i) => <li key={heading}><a href={`#s${i + 1}`}>{heading}</a></li>)}</ol>
          </nav>
          {doc.sections.map(([heading, paras], i) => (
            <section key={heading} id={`s${i + 1}`} className="doc-sec">
              <h2><span>{i + 1}.</span>{heading}</h2>
              {paras.length > 1 ? <ul>{paras.map((p) => <li key={p}>{p}</li>)}</ul> : <p>{paras[0]}</p>}
            </section>
          ))}
          <footer className="doc-end">
            <p>Questions about this page? Email <a href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a>.</p>
            <p>{ENTITY_LINE}</p>
          </footer>
        </article>
      </main>
      {!bare && <Footer />}
    </div>
  );
}

/** Public certificate lookup by number (the footer's "Verify a certificate"). */
export function VerifyLookup({ bare = false, base = '' }) {
  const [no, setNo] = useState('');
  const nav = useNavigate();
  return (
    <div className="legal-page">
      {!bare && <header className="landing-nav"><Link to="/"><Logo size={32} withName /></Link></header>}
      <main className="legal-wrap" style={{ maxWidth: 520 }}>
        <h1 style={{ fontSize: 40, fontWeight: 900, letterSpacing: '-.03em' }}>Verify a certificate</h1>

        <form onSubmit={(e) => { e.preventDefault(); if (no.trim()) nav(`${base}/verify/${no.trim().toUpperCase()}`); }}>
          <div className="field" style={{ marginTop: 20 }}><label>Certificate number<Info title="Where to find it" icon="shield">It is printed on the certificate, for example PRP-2026-3F9A1C.</Info></label><input className="input" value={no} onChange={(e) => setNo(e.target.value)} placeholder="PRP-2026-3F9A1C" required /></div>
          <button className="btn btn-accent">Check</button>
        </form>
      </main>
      {!bare && <Footer />}
    </div>
  );
}
