import { plainNote } from './plain';
import { METHOD_LABEL_TR, type Measurement } from '@urban2053/shared';
import { HOW_FOUND_TR, MEASUREMENT_LABEL_TR } from '../measurementFormat';
import { UNIT_TR, displayValue } from './format';

export function MeasurementTable({ measurements }: { measurements: Measurement[] }) {
  return <section aria-labelledby="measurement-heading" className="result-card">
    <h3 id="measurement-heading">Ölçümler</h3>
    {measurements.length === 0 ? <p>Ölçüm bulunmuyor.</p> : <div className="table-scroll" tabIndex={0} role="region" aria-label="Ölçüm tablosu">
      <table>
        <caption className="sr-only">Alan ölçümleri</caption>
        <thead><tr><th scope="col">Ölçü</th><th scope="col">Değer</th><th scope="col">Nasıl bulundu</th></tr></thead>
        <tbody>{measurements.map((item) => <tr key={item.key}>
          <th scope="row">{MEASUREMENT_LABEL_TR[item.key]}</th>
          <td>{displayValue(item.value, UNIT_TR[item.unit])}</td>
          <td>{HOW_FOUND_TR[item.method]} <span className="sr-only">({METHOD_LABEL_TR[item.method]})</span>
            {item.conflict_with.length > 0 && <span className="status-badge">{item.conflict_with.map((method) => HOW_FOUND_TR[method]).join(', ')} değerden belirgin farklı; sahada tekrar ölçün</span>}
            {item.uncertainty && plainNote(item.uncertainty, item.unit, item.unit === 'm' ? item.value : null) && <small>Not: {plainNote(item.uncertainty, item.unit, item.unit === 'm' ? item.value : null)}</small>}
          </td>
        </tr>)}</tbody>
      </table>
    </div>}
  </section>;
}
