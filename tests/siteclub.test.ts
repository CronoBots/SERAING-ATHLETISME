import { describe, expect, it } from 'vitest';
import { parseFeed, parseRecords } from '../scripts/siteclub.mjs';

const cell = (...lines: string[]) => `<td>${lines.map((l) => `<p>${l}</p>`).join('')}</td>`;
const row = (...cells: string[]) => `<tr>${cells.join('')}</tr>`;

describe('Site du club', () => {
  it('range les records sous leur catégorie', () => {
    const html = `<h2>BENJAMINES</h2><table>${row(cell('Epreuve'), cell('Performance'), cell('Athlète'), cell('Année'))}${row(cell('60m'), cell('9&#39;&#39;24'), cell('TEST Alba'), cell('2016'))}${row(cell('Hauteur'), cell('\u200b'), cell(''), cell(''))}</table>
      <p>MASTERS</p><table>${row(cell('100m'), cell('13&#39;&#39;1', '14&#39;&#39;2'), cell('EXEMPLE Max', 'FICTIF Jean'), cell('2020', '2021'))}</table>`;
    const r = parseRecords(html, 'W');
    expect(r).toHaveLength(3);
    expect(r[0]).toEqual({ sex: 'W', cat: 'BEN', group: 'BENJAMINES', event: '60m', perf: "9''24", athlete: 'TEST Alba', year: '2016' });
    expect(r.slice(1).map((x) => [x.cat, x.event, x.athlete, x.year])).toEqual([
      ['MAS', '100m', 'EXEMPLE Max', '2020'],
      ['MAS', '100m', 'FICTIF Jean', '2021'],
    ]);
  });

  it('ne garde que les articles du site du club', () => {
    const item = (url: string) => `<item><title><![CDATA[Cross & fête]]></title><link>${url}</link><pubDate>Mon, 21 Dec 2026 17:54:54 GMT</pubDate></item>`;
    expect(parseFeed(item('https://www.seraingathle.com/post/a') + item('https://ailleurs.example/x'))).toEqual([{ title: 'Cross & fête', url: 'https://www.seraingathle.com/post/a', date: '2026-12-21' }]);
  });
});
