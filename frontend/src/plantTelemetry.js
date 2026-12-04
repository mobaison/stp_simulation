import {eqCapacity, storageCapacity} from './hydraulicScenario.js';
import {assets, routes} from './plantLayout.js';

export const MGD_GPM = 1_000_000 / 1440;
export const M3_PER_MG = 3785.411784;

export function assetTelemetry(asset, snapshot, manual, stuckLevel = false) {
  if (manual) {
    if (asset.id.startsWith('EQ-')) {
      return {pct: 100 * manual.eq / eqCapacity, volume_m3: manual.eq * M3_PER_MG, shared: true};
    }
    if (asset.id.startsWith('RW-')) {
      return {pct: 100 * manual.storage / storageCapacity, volume_m3: manual.storage * M3_PER_MG, shared: true};
    }
    return undefined;
  }

  const facility = snapshot?.facility;
  const tank = snapshot?.tanks?.[(facility && asset.facilityTankKey) || asset.tankKey];
  if (asset.id === 'EQ-1' && tank && stuckLevel) {
    return {...tank, pct: 50, sensorFault: true};
  }
  if (((asset.id.startsWith('RW-') && !facility) || asset.id.startsWith('CS-') || asset.id.startsWith('FS-')) && tank) {
    return {...tank, shared: true};
  }
  return tank;
}

export function sceneTelemetry(snapshot, manual, appliedControls, stuckLevel) {
  const levels = Object.fromEntries(assets.flatMap(asset => {
    const water = assetTelemetry(asset, snapshot, manual, stuckLevel);
    return water ? [[asset.id, water.pct / 100]] : [];
  }));
  const flows = snapshot?.flows_gpm ?? {};
  const rates = routes.map(({manualRate, twinRate, facilityRate}) => {
    if (manual) return manual.rates?.[manualRate] ?? 0;
    if (snapshot?.facility) {
      const keys = Array.isArray(facilityRate) ? facilityRate : [facilityRate];
      return keys.reduce((sum, key) => {
        if (!key) return sum;
        if (key.startsWith('@')) {
          const rate = snapshot.facility.service_rates[key.slice(1)] ?? 0;
          return sum + (rate > 0 ? Math.max(.2, rate / 450) : 0);
        }
        if (key.startsWith('!')) return sum + (snapshot.facility.power_kw[key.slice(1)] ?? 0) / 18;
        return sum + (flows[key] ?? 0) / MGD_GPM;
      }, 0);
    }
    if (twinRate === 'aeration' || twinRate === 'air_scour') return appliedControls?.[twinRate] ?? 0;
    const keys = Array.isArray(twinRate) ? twinRate : [twinRate];
    return keys.reduce((sum, key) => sum + (flows[key] ?? 0), 0) / MGD_GPM;
  });
  return {levels, rates};
}
