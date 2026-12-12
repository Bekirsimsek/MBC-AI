import { MEASUREMENT_LABEL_TR, METHOD_LABEL_TR, type Measurement } from '@urban2053/shared';
import { UNIT_TR, displayValue } from './format';

export function MeasurementTable({ measurements }: { measurements: Measurement[] }) {
  return <section aria-labelledby="measurement-heading" className="result-card">
    <h3 id="measurement-heading">Ölçümler</h3>
    {measurements.length === 0 ? <p>Ölçüm bulunmuyor.</p> : <div className="table-scroll" tabIndex={0} role="region" aria-label="Ölçüm tablosu">
      <table>
        <caption className="sr-only">Alan ölçümleri</caption>
        <thead><tr><th scope="col">Ölçü</th><th scope="col">Değer</th><th scope="col">Yöntem</th><th scope="col">Kaynak ve belirsizlik</th></tr></thead>
        <tbody>{measurements.map((item) => <tr key={item.key}>
          <th scope="row">{MEASUREMENT_LABEL_TR[item.key]}</th>
          <td>{displayValue(item.value, UNIT_TR[item.unit])}</td>
          <td>{METHOD_LABEL_TR[item.method]}</td>
          <td>{item.source}
            {item.conflict_with.length > 0 && <span className="status-badge">Çelişki: {item.conflict_with.map((method) => METHOD_LABEL_TR[method]).join(', ')} ile %15'ten fazla fark</span>}
            {item.uncertainty && <small>Belirsizlik: {item.uncertainty}</small>}
          </td>
        </tr>)}</tbody>
      </table>
    </div>}
  </section>;
}
