import { useState } from 'react';
import type { IconName } from './Icon';
import { Row, SheetLayout, overlay } from './ui';

const VERSION = '2026-12-30b';
const KEY = 'sa-nouveautes';
const NEWS: { icon: IconName; title: string; text: string }[] = [
  { icon: 'flag', title: 'Une page par course', text: 'Touchez un résultat : place, allure, écarts, arrivée, répartition des temps, autres courses et image à partager, pour tous les athlètes du club.' },
  { icon: 'chart', title: 'Activités GPS', text: 'Ajoutez le fichier GPX de Strava ou de la montre sur la fiche de votre athlète : trace, allure, tronçons et meilleurs efforts.' },
  { icon: 'stopwatch', title: 'Revoir la course', text: 'Ouvrez une course de votre athlète et touchez lecture : tous les classés avancent d’après leur temps officiel.' },
  { icon: 'target', title: 'Objectifs', text: 'Les secondes à gagner pour la place suivante, le top 10 ou le podium.' },
  { icon: 'share', title: 'Bilan de saison', text: 'Une image à envoyer à la famille, préparée sur votre téléphone.' },
  { icon: 'calendar', title: 'Calendrier du mois', text: 'Cross, compétitions en salle et entraînements de vos athlètes, jour par jour.' },
  { icon: 'camera', title: 'Photo de l’athlète', text: 'Elle reste sur votre téléphone.' },
  { icon: 'bell', title: 'Notifications', text: 'Résultats, rappels et nouvelles du club, à activer dans Réglages.' },
];

export function WhatsNewRow() {
  const [fresh, setFresh] = useState(() => {
    try {
      return localStorage.getItem(KEY) !== VERSION;
    } catch {
      return false;
    }
  });
  const open = () => {
    try {
      localStorage.setItem(KEY, VERSION);
    } catch {
      /* stockage refusé */
    }
    setFresh(false);
    overlay.sheet((close) => (
      <SheetLayout title="Nouveautés" onCancel={close} cancelLabel="Fermer">
        <div className="list">
          {NEWS.map((n) => (
            <Row key={n.title} icon={n.icon} title={<b>{n.title}</b>} sub={n.text} />
          ))}
        </div>
      </SheetLayout>
    ));
  };
  return <Row icon="sparkles" title="Nouveautés" sub="Mise à jour du 30 décembre" value={fresh ? <span className="badge new">Nouveau</span> : undefined} chevron onClick={open} />;
}
