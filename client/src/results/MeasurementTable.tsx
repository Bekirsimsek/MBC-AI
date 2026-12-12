import type { Measurement } from '@urban2053/shared';
import { displayValue } from './format';

const labels: Record<Measurement['key'], string> = {
  site_area: 'Saha alanı', protected_area: 'Korunan alan', candidate_area: 'Aday alan', corridor_length: 'Koridor uzunluğu', effective_length: 'Kullanılabilir uzunluk', sidewalk_width_min: 'En dar kaldırım', sidewalk_width_max: 'En geniş kaldırım', candidate_strip_width: 'Aday şerit genişliği',
};
export function MeasurementTable({ measurements }: { measurements: Measurement[] }) {
  return <section aria-labelledby="measurement-heading" className="result-card"><h3 id="measurement-heading">Ölçümler</h3><div className="table-scroll"><table><caption className="sr-only">Alan ölçümleri</caption><thead><tr><th scope="col">Değer</th><th scope="col">Yöntem</th><th scope="col">Kaynak</th><th scope="col">Belirsizlik</th></tr></thead><tbody>{measurements.map((item) => <tr key={item.key}><th scope="row">{labels[item.key]}</th><td>{displayValue(item.value, item.unit)}</td><td>{item.method}</td><td>{item.source}{item.conflict_with.length > 0 && <span className="status-badge">Çelişki: {item.conflict_with.join(', ')}</span>}{item.uncertainty && <small>{item.uncertainty}</small>}</td></tr>)}</tbody></table></div>{measurements.length === 0 && <p>Ölçüm bulunmuyor.</p>}</section>;
}
