import { useRef, useState } from 'react';
import type { LatLngLiteral } from 'leaflet';
import { geocode, type GeocodeResult } from './api';
import { MapView } from './map/MapView';

type LocationStepProps = {
  fullAddress?: string | undefined;
  placeLabel: string | null | undefined;
  selectedPosition: LatLngLiteral | null;
  onPositionSelect: (position: LatLngLiteral) => void;
};

export function LocationStep({ fullAddress, placeLabel, selectedPosition, onPositionSelect }: LocationStepProps) {
  const [draft, setDraft] = useState<string | null>(null);
  // Older servers only provide a short label.
  const address = fullAddress || placeLabel?.split(',').map(part => part.trim()).filter(Boolean).reverse().join(' / ');
  const resolving = selectedPosition && placeLabel === undefined;
  const query = draft ?? address ?? '';
  const searchId = useRef(0);
  const [results, setResults] = useState<GeocodeResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState<string | null>(null);

  async function handleSearch() {
    const id = ++searchId.current;
    setLoading(false);
    setNotFound(null);
    const trimmedQuery = query.trim();
    if (!trimmedQuery) {
      setError('Aramak için bir konum yazın.');
      setResults([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const found = await geocode(trimmedQuery);
      if (id !== searchId.current) return;
      setResults(found);
      if (found.length === 0) setNotFound(trimmedQuery);
    } catch (searchError) {
      if (id !== searchId.current) return;
      setResults([]);
      setError(searchError instanceof Error ? searchError.message : 'Konum aranamadı.');
    } finally {
      if (id === searchId.current) setLoading(false);
    }
  }

  function selectPosition(position: LatLngLiteral, label: string | null = null) {
    searchId.current++;
    setLoading(false);
    setResults([]);
    setNotFound(null);
    setError(null);
    setDraft(label);
    onPositionSelect(position);
  }

  return (
    <section aria-labelledby="location-heading" className="location-step">
      <h2 id="location-heading">Yer neresi?</h2>
      <p>Adres veya semt yazıp "Ara"ya basın ya da haritaya tıklayın. Sağ tıklayıp “Adresi göster” seçeneğini de kullanabilirsiniz.</p>
      <div className="location-search">
        <label htmlFor="location-query">Konum ara</label>
        <div className="location-search-controls">
          <input
            id="location-query"
            value={query}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') void handleSearch();
            }}
            placeholder={resolving ? 'Adres aranıyor…' : 'İlçe veya adres'}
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
              <button type="button" onClick={() => selectPosition({ lat: result.lat, lng: result.lon }, result.label)}>{result.label ?? 'İsimsiz konum'}</button>
            </li>
          ))}
        </ul>
      )}
      <MapView selectedPosition={selectedPosition} onPositionSelect={selectPosition} />
      <p aria-live="polite">
        {!selectedPosition ? 'Henüz yer seçilmedi. Haritaya tıklayın.'
          : resolving ? 'Adres aranıyor…'
          : address ? `Seçilen konum: ${address}`
          : 'Konum seçildi. Adres bilgisi alınamadı.'}
      </p>
      {selectedPosition && !resolving && !address && (
        <div className="location-search-controls">
          <button type="button" onClick={() => selectPosition({ ...selectedPosition })}>Tekrar dene</button>
          <button type="button" onClick={() => window.open(
            `https://www.openstreetmap.org/search?query=${selectedPosition.lat}%2C${selectedPosition.lng}`,
            '_blank', 'noopener,noreferrer'
          )}>
            OpenStreetMap’te aç
          </button>
        </div>
      )}
    </section>
  );
}
