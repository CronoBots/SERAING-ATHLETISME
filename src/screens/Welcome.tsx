import { CLUB } from '../club';
import { Icon, type IconName } from '../components/Icon';
import { KeyPrompt } from '../components/Invite';
import { Runner } from '../components/ui';
import { refresh, startDemo, useStore } from '../store';

const FEATURES: { icon: IconName; title: string; text: string }[] = [
  { icon: 'trophy', title: 'Tous les cross du club', text: 'Place dans la catégorie, temps et écarts, dès leur publication.' },
  { icon: 'chart', title: 'La progression de chacun', text: 'Cross après cross, et face aux adversaires réguliers.' },
  { icon: 'calendar', title: 'L’agenda', text: 'Prochaines compétitions, entraînements et sac à préparer.' },
];

export function Welcome() {
  const { status, club } = useStore();
  return (
    <main className="welcome">
      <header className="page-head welcome-head">
        <Runner size={132} />
        <h1>
          Seraing <span>Athlétisme</span>
        </h1>
        <p>Les résultats des athlètes du club, sur votre téléphone.</p>
      </header>
      <div className="page">
        {status === 'loading' ? (
          <p className="callout" role="status">
            Chargement des résultats…
          </p>
        ) : status === 'offline' ? (
          <div className="card pad key-form">
            <b>Pas de connexion internet</b>
            <p className="muted">Les résultats se chargent dès que le téléphone est en ligne, la première fois seulement.</p>
            <button type="button" className="btn block" onClick={() => void refresh()}>
              Réessayer
            </button>
          </div>
        ) : (
          <>
            {status === 'wrong-key' && <p className="callout warn">Le lien utilisé n’ouvre plus l’application. Demandez le lien à jour à une famille du club.</p>}
            <KeyPrompt />
          </>
        )}
        {status !== 'loading' && (
          <button type="button" className="btn secondary block" style={{ marginTop: 12 }} onClick={startDemo}>
            <Icon name="play" /> Essayer avec des athlètes fictifs
          </button>
        )}
        <div className="card features">
          {FEATURES.map((f) => (
            <div className="feature" key={f.title}>
              <span className="row-icon">
                <Icon name={f.icon} />
              </span>
              <div>
                <b>{f.title}</b>
                <span>{f.text}</span>
              </div>
            </div>
          ))}
        </div>
        <p className="section-foot">
          Le lien d’invitation vient du club ou d’une autre famille. Pas encore membre ?{' '}
          <a href={club?.source ?? CLUB.website} target="_blank" rel="noopener noreferrer">
            Site du club
          </a>
        </p>
      </div>
    </main>
  );
}
