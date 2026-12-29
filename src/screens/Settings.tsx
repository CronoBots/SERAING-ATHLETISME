import { APP_NAME, CLUB, TIMING } from '../club';
import { AthleteRow } from '../components/bits';
import { openInvite } from '../components/Invite';
import { NotificationsSection } from '../components/Notifications';
import { WhatsNewRow } from '../components/WhatsNew';
import { NavBar, Row, Section, Segmented, SheetLayout, overlay } from '../components/ui';
import { shortDate, time } from '../lib/format';
import { hasActivities } from '../lib/activities';
import { catName } from '../lib/model';
import { hasPhotos } from '../lib/photo';
import { type ThemePref, setThemePref, useThemePref } from '../lib/theme';
import { navigate } from '../router';
import { followed, forget, getState, stopDemo, useStore } from '../store';

declare const __BUILD_TIME__: string;

const cell = (v: unknown) => {
  const s = String(v ?? '');
  // Une cellule qui commence par =, +, - ou @ serait lue comme une formule par un tableur
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return /[";\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};
function exportCsv() {
  const s = getState();
  const list = followed(s);
  if (!list.length) {
    overlay.toast('Choisissez d’abord les athlètes à exporter', '👋');
    return navigate('/athletes');
  }
  const rows = list.flatMap((a) =>
    a.races.map((r) => [a.name, a.yob, catName(a.cat, a.sex), r.comp.date, r.comp.title, r.event.title, r.relay ? 'relais' : '', r.place, r.of, r.overall, r.overallOf, r.time == null ? '' : time(r.time), r.distance]),
  );
  const head = ['Athlète', 'Naissance', 'Catégorie', 'Date', 'Compétition', 'Course', 'Relais', 'Place', 'Classés', 'Place générale', 'Classés général', 'Temps', 'Distance (m)'];
  const csv = `\ufeff${[head, ...rows].map((r) => r.map(cell).join(';')).join('\r\n')}`;
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: 'resultats-seraing-athletisme.csv' });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

const openInstall = () => {
  overlay.sheet((close) => (
    <SheetLayout title="Installer l’application" onCancel={close} cancelLabel="Fermer">
      <Section title="iPhone et iPad">
        <ol className="card pad steps">
          <li>Copiez votre lien d’invitation : Réglages, puis « Inviter une famille ».</li>
          <li>Dans Safari, touchez Partager, puis « Sur l’écran d’accueil ».</li>
          <li>Ouvrez la nouvelle icône et collez le lien, une seule fois.</li>
        </ol>
      </Section>
      <Section title="Android">
        <ol className="card pad steps">
          <li>Dans Chrome, ouvrez le menu ⋮.</li>
          <li>Touchez « Installer l’application » ou « Ajouter à l’écran d’accueil ».</li>
        </ol>
      </Section>
    </SheetLayout>
  ));
};

export function Settings() {
  const s = useStore();
  const theme = useThemePref();
  const mine = followed(s);
  return (
    <>
      <NavBar title="Réglages" subtitle="Athlètes suivis, notifications et application" back="/" />
      <div className="page">
        <Section title="Athlètes suivis" footer="Ce choix reste sur cet appareil.">
          <div className="list">
            {mine.map((a) => (
              <AthleteRow key={a.id} athlete={a} />
            ))}
            <Row icon="heart" accent title="Choisir des athlètes" chevron onClick={() => navigate('/athletes')} />
          </div>
        </Section>
        <NotificationsSection />
        <Section title="Thème">
          <Segmented<ThemePref>
            value={theme}
            onChange={setThemePref}
            ariaLabel="Thème"
            options={[
              { id: 'auto', label: 'Automatique' },
              { id: 'light', label: 'Clair' },
              { id: 'dark', label: 'Foncé' },
            ]}
          />
        </Section>
        <Section title="Application">
          <div className="list">
            {!s.demo && <Row icon="qr" className="ic-ink" title="Inviter une famille" sub="Lien ou QR code" chevron onClick={() => openInvite()} />}
            <Row icon="install" className="ic-blue" title="Installer sur le téléphone" chevron onClick={openInstall} />
            <Row icon="download" className="ic-green" title="Exporter les résultats" sub="Fichier CSV pour Excel, athlètes suivis" chevron onClick={exportCsv} />
            <WhatsNewRow />
          </div>
        </Section>
        <Section title="Confidentialité" footer={`${APP_NAME} · version du ${shortDate(__BUILD_TIME__.slice(0, 10))}`}>
          <div className="card pad about">
            <p>Pas de compte, pas de publicité, pas de mesure d’audience. Les noms sont publiés chiffrés et ne se lisent qu’avec le lien d’invitation du club.</p>
            <p>Les photos et les activités GPS restent sur ce téléphone. Elles ne sont envoyées ni au club, ni à personne.</p>
            <p>Avec les notifications, l’application enregistre l’adresse de notification du téléphone, un code calculé à partir du nom de chaque athlète suivi et les catégories choisies ; ni le nom lui-même, ni e-mail. Si l’activation échoue, l’erreur du navigateur est transmise au club.</p>
            <p>
              Les résultats viennent des pages publiques d’
              <a href={TIMING.url} target="_blank" rel="noopener noreferrer">
                {TIMING.name}
              </a>
              , qui seules font foi. Les records, les horaires et les nouvelles viennent du{' '}
              <a href={CLUB.website} target="_blank" rel="noopener noreferrer">
                site du club
              </a>
              .
            </p>
            <p>Une erreur, ou un nom à retirer ? Contactez le secrétariat du club, et AB Timing pour la page d’origine : contact@abtiming.be.</p>
          </div>
        </Section>
        <div className="list" style={{ marginTop: 20 }}>
          {s.demo ? (
            <Row title="Quitter la démonstration" accent onClick={stopDemo} />
          ) : (
            <Row
              title="Retirer l’accès de cet appareil"
              danger
              onClick={() =>
                void overlay
                  .confirm({ title: 'Retirer l’accès ?', message: `Les athlètes suivis et la clé du club seront effacés de cet appareil. Il faudra le lien d’invitation pour revenir.${hasPhotos() || hasActivities() ? ' Les photos et les activités GPS ajoutées ici seront aussi effacées, définitivement.' : ''}`, confirmLabel: 'Retirer l’accès', destructive: true })
                  .then((ok) => ok && forget())
              }
            />
          )}
        </div>
      </div>
    </>
  );
}
