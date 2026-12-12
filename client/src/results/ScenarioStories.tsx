import type { Scenario } from '@urban2053/shared';
import { GOAL_STORY_TR, scenarioFacts } from './plain';

/** The three street options side by side, each explained in everyday words with its own numbers. */
export function ScenarioStories({ scenarios }: { scenarios: Scenario[] }) {
  if (scenarios.length === 0) return null;
  const recommended = scenarios.find((scenario) => scenario.valid)?.id;
  return <section className="result-card" aria-labelledby="options-heading">
    <h3 id="options-heading">Üç seçenek ne anlatıyor?</h3>
    <p className="note">Hepsi aynı kaldırım ölçüsüyle hesaplandı; fark, kalan alanın neye ayrıldığında.</p>
    <div className="story-grid">{scenarios.map((scenario) => <article key={scenario.id} className={`story${scenario.id === recommended ? ' recommended' : ''}${scenario.valid ? '' : ' invalid'}`} aria-labelledby={`${scenario.id}-story`}>
      <h4 id={`${scenario.id}-story`}>{GOAL_STORY_TR[scenario.goal].title}{scenario.id === recommended && <span className="pill">{scenario.id === scenarios[0]?.id ? 'Sizin seçiminiz' : 'Uygulanabilen'}</span>}</h4>
      <p>{GOAL_STORY_TR[scenario.goal].what}</p>
      {scenario.valid
        ? <ul className="fact-chips">{scenarioFacts(scenario).map((fact) => <li key={fact}>{fact}</li>)}</ul>
        : <p className="plant-warning">Bu sokakta uygulanamıyor: {scenario.invalid_reasons[0] ?? 'kısıtları sağlamıyor.'}</p>}
    </article>)}</div>
  </section>;
}
