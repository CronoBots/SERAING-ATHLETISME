import { describe, expect, it } from 'vitest';
import { countsOf, poorer, inClub, metres, parseCompetition, parseIndex, parseMeta, seconds } from '../scripts/abtiming.mjs';

// Noms fictifs, même forme que les pages d'AB Timing
const head = (cols: string[]) => `<thead><tr>${cols.map((c) => `<th>${c}</th>`).join('')}</tr></thead>`;
const INDEX = `<main><a class="card is-new" href="competition.php?id=aa-11"><span>20/12/2026</span><h2>Cross d&#039;Essai</h2>
<div class="place">Challenge de Cross - 2026/2027</div><div class="place place-meta"><svg><path/></svg>Bois · Nord · CLUB A</div></a>
<a class="card" href="competition.php?id=bb-22"><span>01/11/2026</span><h2>Cross du Pr&eacute;</h2></a><a class="card" href="autre.php">Pub</a></main>`;
const PAGE = `<body data-revision="42" data-updated="2026-12-20T17:00:00+01:00">
<details class="event-block" data-event-key="ev-1" data-race-status="official"><summary><span class="event-time">12:15</span><span class="event-title">Cross court dames</span><span class="event-meta">JUN W 4580m · ESP/SEN W 6120m · W</span></summary>
<button type="button"  class="ranking-tab" data-ranking-code="scratch">Scratch</button><button type="button" class="ranking-tab" data-ranking-code="JUN W">Junior</button>
<div class="ranking-pane is-active" data-ranking-code="scratch"><table>${head(['#', 'Dossard', 'Athlète', 'AdN', 'Club', 'Cat.', 'Temps', 'Pl.cat.'])}<tbody>
<tr class=""><td><span class="medal"></span><span class="pos-num">1</span></td><td><span class="bib"><span class="bib-num">7</span></span></td><td>Alba Test</td><td>2002</td><td>XYZ</td><td>SEN W</td><td>20:10.50</td><td>1</td></tr>
<tr class=""><td><span class="pos-num">2</span></td><td><span class="bib-num">8</span></td><td>Léa Fictive</td><td>2008</td><td>SER</td><td>JUN W</td><td>21:00.00</td><td>1</td></tr>
<tr class="result-dnf"><td>DNF</td><td><span class="bib-num">9</span></td><td>Zoé Exemple</td><td>2009</td><td>SER</td><td>JUN W</td><td></td><td></td></tr></tbody></table></div>
<div class="ranking-pane" data-ranking-code="JUN W"><table>${head(['#', 'Dossard', 'Athlète', 'Temps'])}<tbody><tr class=""><td><span class="pos-num">1</span></td><td><span class="bib-num">8</span></td><td>Léa Fictive</td><td>21:00.00</td></tr></tbody></table></div></details>
<details class="event-block" data-event-key="ev-2" data-race-status="provisional"><span class="event-title">Relais</span><span class="event-meta">Relais · X</span>
<table>${head(['#', 'Dossard', 'Équipe', 'Club', 'Cat.', 'Temps'])}<tbody><tr class=""><td>1</td><td><span class="bib-num">3</span></td><td><span class="team-name">Trio</span><div class="team-members"><div class="team-member"><span class="tm-bib">1</span><span class="tm-name">Fictive Léa</span><span class="tm-club">SER</span></div></div></td><td>XYZ</td><td>MIN W</td><td>26:46.41</td></tr></tbody></table></details>`;

describe('AB Timing', () => {
  it('lit la liste des compétitions', () => {
    const list = parseIndex(INDEX);
    expect(list).toHaveLength(2);
    expect(list[0]).toEqual({ id: 'aa-11', date: '2026-12-20', title: "Cross d'Essai", series: 'Challenge de Cross - 2026/2027', place: 'Bois · Nord', organizer: 'CLUB A' });
    expect(list[1]).toMatchObject({ date: '2026-11-01', place: '', organizer: '' });
  });

  it('lit temps, distances et description d’une course', () => {
    expect(seconds('26:46.41')).toBe(1606.41);
    expect(seconds('1:02:03.5')).toBe(3723.5);
    expect(seconds('DNF')).toBeNull();
    expect([metres('1.450m'), metres('3040m'), metres('2km'), metres('2,5 km'), metres('Bois')]).toEqual([1450, 3040, 2000, 2500, null]);
    expect(parseMeta('JUN W 4580m · ESP/SEN W 6120m · W')).toEqual({ sex: 'W', relay: false, distance: null, distances: { JUN: 4580, ESP: 6120, SEN: 6120 } });
  });

  it('lit une compétition : général, catégories, abandon, relais', () => {
    const c = parseCompetition(PAGE);
    expect([c.revision, c.events.length]).toEqual([42, 2]);
    const [race, relay] = c.events;
    expect(race).toMatchObject({ id: 'ev-1', time: '12:15', status: 'official', sex: 'W' });
    expect(race.rows[1]).toEqual({ pos: 2, bib: '8', name: 'Léa Fictive', club: 'SER', cat: 'JUN W', time: 1260, catPos: 1, yob: 2008 });
    expect(race.rows[2]).toMatchObject({ pos: null, status: 'DNF', time: null });
    expect(race.ranks).toEqual([{ code: 'JUN W', title: 'Junior', rows: [[1, 1]] }]);
    expect(relay.relay).toBe(true);
    // Une athlète du club dans une équipe d'un autre club compte aussi
    expect(inClub(relay.rows[0], 'SER')).toBe(true);
    expect(inClub(race.rows[0], 'SER')).toBe(false);
  });

  it('reconnaît « Ser » comme « SER », et refuse une page tronquée ou des colonnes renommées', () => {
    const c = parseCompetition(PAGE.replaceAll('<td>SER</td>', '<td>Ser</td>'));
    expect(c.events[0].rows[1].club).toBe('SER');
    const now = countsOf(c, 'SER');
    expect(now).toEqual({ races: 2, rows: 4, times: 3, ours: 3 });
    expect([poorer(now, undefined), poorer(now, now), poorer({ ...now, races: 1, rows: 3 }, now), poorer({ ...now, times: 0 }, now), poorer({ ...now, races: 1 }, now)]).toEqual([false, false, true, true, false]);
    expect(() => parseCompetition(PAGE.replaceAll('<th>Temps</th>', '<th>Chrono</th>'))).toThrow('colonnes');
  });
});
