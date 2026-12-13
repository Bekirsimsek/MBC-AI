import express from 'express';
import { CONTRACT_VERSION, computeMeasurements, filterPlants, buildScenarios, SATELLITE_ATTRIBUTION_TR, SATELLITE_MAX_NATIVE_ZOOM, SATELLITE_TILE_URL } from '@urban2053/shared';
import { createAnalysisStore } from './store.js';
import { createAnalysesRouter, type AnalysisDependencies } from './routes/analyses.js';
import { createCatalogRouter } from './routes/catalog.js';
import { createGeocodeRouter } from './routes/geocode.js';
import { createDemoRouter } from './routes/demo.js';
import { createMapRouter } from './routes/map.js';
import { createSatelliteRouter } from './routes/satellite.js';
import { createCitiesRouter } from './routes/cities.js';
import { createCitySource, type CitySource } from './services/cityData.js';
import { createCityPlanWriter, type CityPlanWriter } from './services/ai/cityPlan.js';
import { createSatelliteReader, createSatelliteService, eoxImageFetcher, type EarthSources, type SatelliteService } from './services/satellite.js';
import { publicMapTilerConfig } from './services/maptiler.js';
import { publicDataTransport } from './services/publicDataTransport.js';
import { publicOverpassPost } from './services/overpassTransport.js';
import { createBuildingSource, DEFAULT_OVERPASS_URL, type BuildingSource } from './services/overpass.js';
import { createClimateService } from './services/openMeteo.js';
import { createGeocoder, type Geocoder } from './services/nominatim.js';
import { createLandScanRouter, type LandScanSources } from './routes/landScan.js';
import { createElevationSource, createScanMapSource } from './services/landScan.js';


/** Identifies the app to Nominatim when APP_CONTACT is not set (usage policy asks for an identifying User-Agent). */
export const DEFAULT_APP_CONTACT = 'https://github.com/Bekirsimsek/MBC-AI';
import { loadCatalog } from './services/catalog.js';
import { createNdviSource, createSoilSource, offNdviSource, offSoilSource } from './services/earthData.js';
import { createPhotoAnalyzer } from './services/ai/index.js';
import { createAdviceWriter } from './services/ai/advice.js';
import { apiError, errorHandler } from './errors.js';

export interface AppOptions {
  env?: NodeJS.ProcessEnv;
  dependencies?: Partial<AnalysisDependencies>;
  geocode?: Geocoder;
  buildings?: BuildingSource;
  demoDirectory?: string;
  /** Land scan inputs (tests pass mocks). */
  landScan?: Partial<LandScanSources>;
  satellite?: SatelliteService;
  /** City report inputs (tests pass mocks). */
  cities?: CitySource;
  cityPlan?: CityPlanWriter;
}

export function createApp(options: AppOptions = {}) {
  const app = express();
  const env = options.env ?? process.env;
  const publicFetch = publicDataTransport(env);
  const earthOn = env.EARTH_DATA?.trim().toLowerCase() !== 'off';
  const maptiler = publicMapTilerConfig(env);
  const deps: AnalysisDependencies = {
    measure: computeMeasurements, plants: filterPlants, scenarios: buildScenarios,
    climate: createClimateService(publicFetch), catalog: loadCatalog, photo: createPhotoAnalyzer(env),
    advice: createAdviceWriter(env), ...options.dependencies,
  };
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));
  app.get('/api/health', (_req, res) => {
    const ai_configured = (env.AI_PROVIDER === 'gemini' && Boolean(env.GEMINI_API_KEY?.trim())) ||
      (env.AI_PROVIDER === 'groq' && Boolean(env.GROQ_API_KEY?.trim()));
    // Only report readiness; never expose private API keys in this response.
    // Satellite layer: a custom one from server/.env stays private (its URL may carry a key); otherwise the open
    // EOX Sentinel-2 cloudless layer, which needs no key, is offered with its attribution.
    const custom = Boolean(env.SATELLITE_TILE_URL?.trim() && env.SATELLITE_ATTRIBUTION?.trim());
    // live: real model with a key; mock: labelled test data; off: photo analysis cannot run.
    const ai_mode = ai_configured ? 'live' : env.AI_PROVIDER === 'mock' ? 'mock' : 'off';
    res.json({ ok: true, contract_version: CONTRACT_VERSION, ai_configured, ai_mode, satellite_configured: true, earth_data: earthOn,
      maptiler,
      ...(custom ? {} : { satellite_tile_url: SATELLITE_TILE_URL, satellite_attribution: SATELLITE_ATTRIBUTION_TR, satellite_max_native_zoom: SATELLITE_MAX_NATIVE_ZOOM }) });
  });
  app.use('/api/analyses', createAnalysesRouter(createAnalysisStore(), deps, options.demoDirectory));
  app.use('/api/catalog', createCatalogRouter(deps.catalog));
  app.use('/api/cities', createCitiesRouter(options.cities ?? createCitySource(), options.cityPlan ?? createCityPlanWriter(env)));
  const contact = env.APP_CONTACT?.trim() || DEFAULT_APP_CONTACT;
  app.use('/api/geocode', createGeocodeRouter(options.geocode ?? createGeocoder(contact, publicFetch)));
  // Measured NDVI (Planetary Computer) and modelled soil (SoilGrids); EARTH_DATA=off turns both off without code changes.
  const earth: EarthSources = earthOn
    ? { mode: 'on', ndvi: createNdviSource({ fetcher: publicFetch }), soil: createSoilSource({ fetcher: publicFetch, userAgent: 'URBAN2053/0.1 (' + contact + ')' }) }
    : { mode: 'off', ndvi: offNdviSource, soil: offSoilSource };
  app.use('/api/satellite', createSatelliteRouter(options.satellite ?? createSatelliteService(eoxImageFetcher(publicFetch), createSatelliteReader(env), undefined, earth)));
  const overpassUrl = env.OVERPASS_URL?.trim() || DEFAULT_OVERPASS_URL;
  app.use('/api/map', createMapRouter(options.buildings ?? createBuildingSource(
    contact, overpassUrl, overpassUrl === DEFAULT_OVERPASS_URL ? publicOverpassPost(env) : fetch,
  )));
  app.use('/api/land-scan', createLandScanRouter({
    map: createScanMapSource(contact, overpassUrl, env.OVERPASS_URL?.trim()
      ? { urls: [overpassUrl] }
      : { fetcher: publicOverpassPost(env) }),
    elevation: createElevationSource(publicFetch), climate: deps.climate, ...earth, ...options.landScan,
  }));
  app.use('/api/demo', createDemoRouter(options.demoDirectory));
  app.use((_req, res) => apiError(res, 404, 'NOT_FOUND', 'İstenen servis bulunamadı.'));
  app.use(errorHandler);
  return app;
}
