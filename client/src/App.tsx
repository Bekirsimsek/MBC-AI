import { CONTRACT_VERSION } from '@urban2053/shared';
import { useState } from 'react';
import type { LatLngLiteral } from 'leaflet';
import { LocationStep } from './LocationStep';
import { DrawStep } from './DrawStep';

// C1 skeleton only. The 5-step wizard is built by P1 (C3, C4, C8, C9).
export function App() {
  const [selectedPosition, setSelectedPosition] = useState<LatLngLiteral | null>(null);

  return (
    <main>
      <h1>URBAN2053</h1>
      <p>Önce alanı anla, sonra ölç, kısıtları kontrol et, en son tasarla.</p>
      <p>Arayüz iskeleti hazır (sözleşme sürümü {CONTRACT_VERSION}).</p>
      <LocationStep selectedPosition={selectedPosition} onPositionSelect={setSelectedPosition} />
      <DrawStep center={selectedPosition} />
    </main>
  );
}
