import { useMemo, useState } from 'react';
import { encode } from 'uqr';
import { APP_NAME, CLUB } from '../club';
import { appUrl, inviteUrl, openWith } from '../store';
import { Icon } from './Icon';
import { SheetLayout, overlay } from './ui';

function QrCode({ text }: { text: string }) {
  const { path, size } = useMemo(() => {
    const qr = encode(text, { ecc: 'M', border: 0 });
    let d = '';
    qr.data.forEach((row, y) =>
      row.forEach((on, x) => {
        if (on) d += `M${x + 4} ${y + 4}h1v1h-1z`;
      }),
    );
    return { path: d, size: qr.size + 8 };
  }, [text]);
  return (
    <svg className="qr" viewBox={`0 0 ${size} ${size}`} role="img" aria-label="QR code du lien" shapeRendering="crispEdges">
      <rect width={size} height={size} fill="#fff" />
      <path d={path} fill="#000" />
    </svg>
  );
}

function ShareSheet({ close, demo }: { close: () => void; demo: boolean }) {
  const link = demo ? `${appUrl()}#/?demo=1` : inviteUrl();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      overlay.toast('Copie impossible : touchez longuement le lien', '⚠️');
    }
  };
  const share = async () => {
    if (!navigator.share) return copy();
    try {
      await navigator.share({ title: APP_NAME, text: demo ? `Découvrez l’application ${APP_NAME} (démo, athlètes fictifs)\u00a0:` : `Les résultats et la progression des athlètes de ${CLUB.name}\u00a0:`, url: link });
    } catch (e) {
      if ((e as Error).name !== 'AbortError') await copy();
    }
  };
  return (
    <SheetLayout title={demo ? 'Partager la démo' : 'Inviter une famille'} onCancel={close} cancelLabel="Fermer">
      <div className="invite">
        <QrCode text={link} />
        <p className="invite-lead">{demo ? 'Ce lien ouvre la démonstration, avec des athlètes fictifs.' : 'L’autre famille scanne ce code avec l’appareil photo de son téléphone, ou ouvre le lien.'}</p>
        <button type="button" className="btn block" onClick={share}>
          <Icon name="share" /> Partager le lien
        </button>
        <button type="button" className="btn ghost block" onClick={copy}>
          <Icon name={copied ? 'check' : 'link'} /> {copied ? 'Lien copié' : 'Copier le lien'}
        </button>
        <p className="invite-link">{link}</p>
        {!demo && <p className="section-foot">Ce lien contient la clé du club. Ne le donnez qu’à des familles du club, jamais sur un site ou un réseau public.</p>}
      </div>
    </SheetLayout>
  );
}
export const openInvite = (demo = false) => {
  overlay.sheet((close) => <ShareSheet close={close} demo={demo} />);
};

/** Coller le lien d'invitation : sur iPhone, l'application installée ne reçoit pas les liens ouverts dans Safari. */
export function KeyPrompt() {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async () => {
    setBusy(true);
    setError('');
    const ok = await openWith(text);
    setBusy(false);
    if (!ok) setError('Ce lien n’ouvre pas l’application. Demandez le lien à jour à une famille du club.');
  };
  return (
    <form
      className="card pad key-form"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <label htmlFor="cle">Lien d’invitation du club</label>
      <input id="cle" className="textinput" value={text} onChange={(e) => setText(e.target.value)} placeholder="Collez le lien ici" autoComplete="off" autoCapitalize="off" spellCheck={false} aria-describedby={error ? 'cle-err' : undefined} />
      {error && (
        <p id="cle-err" className="form-error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="btn block" disabled={busy || !text.trim()}>
        {busy ? 'Ouverture…' : 'Ouvrir l’application'}
      </button>
    </form>
  );
}
