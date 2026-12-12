import { useState } from 'react';
import type { LatLngLiteral } from 'leaflet';
import { geocode, type GeocodeResult } from './api';
import { MapView } from './map/MapView';

type LocationStepProps = {
  selectedPosition: LatLngLiteral | null;
  onPositionSelect: (position: LatLngLiteral) => void;
};

export function LocationStep({ selectedPosition, onPositionSelect }: LocationStepProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GeocodeResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState<string | null>(null);

  async function handleSearch() {
    const trimmedQuery = query.trim();
    if (!trimmedQuery) {
      setError('Aramak için bir konum yazın.');
      setResults([]);
      return;
    }
    setLoading(true);
    setError(null);
    setNotFound(null);
    try {
      const found = await geocode(trimmedQuery);
      setResults(found);
      if (found.length === 0) setNotFound(trimmedQuery);
    } catch (searchError) {
      setResults([]);
      setError(searchError instanceof Error ? searchError.message : 'Konum aranamadı.');
    } finally {
      setLoading(false);
    }
  }

  function selectResult(result: GeocodeResult) {
    onPositionSelect({ lat: result.lat, lng: result.lon });
    setQuery(result.label ?? `${result.lat}, ${result.lon}`);
    setResults([]); setNotFound(null);
  }

  return (
    <section aria-labelledby="location-heading" className="location-step">
      <h2 id="location-heading">Yer neresi?</h2>
      <p>Adres veya semt yazıp "Ara"ya basın ya da haritada yerin üstüne tıklayın.</p>
      <div className="location-search">
        <label htmlFor="location-query">Konum ara</label>
        <div className="location-search-controls">
          <input
            id="location-query"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') void handleSearch();
            }}
            placeholder="İlçe veya adres"
          />
          <button type="button" onClick={() => void handleSearch()} disabled={loading}>
            {loading ? 'Aranıyor…' : 'Ara'}
          </button>
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
      {notFound && <p role="status" className="search-empty">"{notFound}" için tam eşleşen bir adres bulunamadı. Yakındaki başka sokakları yanlışlıkla göstermemek için sonuç listelemedik. Mahalle ve ilçeyi yazıp arayın (ör. "Yeşilevler, Yenimahalle, Ankara"), sonra haritada sokağın üzerine tıklayın.</p>}
      {results.length > 0 && (
        <ul aria-label="Konum arama sonuçları">
          {results.map((result) => (
            <li key={`${result.lat}:${result.lon}:${result.label}`}>
              <button type="button" onClick={() => selectResult(result)}>{result.label ?? 'İsimsiz konum'}</button>
            </li>
          ))}
        </ul>
      )}
      <MapView selectedPosition={selectedPosition} onPositionSelect={onPositionSelect} />
      <p aria-live="polite">
        {selectedPosition
          ? `Seçilen konum: ${selectedPosition.lat.toFixed(6)}, ${selectedPosition.lng.toFixed(6)}`
          : 'Henüz yer seçilmedi. Haritaya tıklayın.'}
      </p>
    </section>
  );
}
