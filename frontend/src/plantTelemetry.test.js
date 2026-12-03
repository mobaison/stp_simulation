import assert from 'node:assert/strict';
import {test} from 'node:test';
import {initial} from './hydraulicScenario.js';
import {assets, assetsById, routes} from './plantLayout.js';
import {assetTelemetry, MGD_GPM, sceneTelemetry} from './plantTelemetry.js';

test('scene uses each train’s process flows and the common outlet telemetry', () => {
  const snapshot = {
    tanks: {eq1: {pct: 30}, mbr4: {pct: 55}, outlet: {pct: 80}},
    flows_gpm: {
      feed4: MGD_GPM / 2, permeate4: MGD_GPM / 4, ras4: MGD_GPM / 8, treated_out: MGD_GPM,
    },
  };
  const {levels, rates} = sceneTelemetry(snapshot, null, {air_scour: 1.5}, true);
  const rate = key => rates[routes.find(route => route.twinRate === key).id];

  assert.equal(rate('feed4'), 0.5);
  assert.equal(rate('permeate4'), 0.25);
  assert.equal(rate('ras4'), 0.125);
  assert.equal(rate('treated_out'), 1);
  assert.equal(rate('air_scour'), 1.5);
  assert.equal(levels['MBR-4'], 0.55);
  assert.equal(levels['RW-1'], 0.8);
  assert.equal(levels['RW-2'], 0.8);
  assert.equal(levels['EQ-1'], 0.5);
  assert.equal(assetTelemetry(assetsById['FS-3'], snapshot, null), undefined);
  assert.equal(new Set(assets.map(asset => asset.id)).size, assets.length);
});

test('manual scenario uses its own levels and branch flows', () => {
  const scenario = {...initial(), rates: {injection: 0, reuse: 3.1, process: 2}};
  const snapshot = {tanks: {outlet: {pct: 90}}, flows_gpm: {treated_out: MGD_GPM}};
  const {levels, rates} = sceneTelemetry(snapshot, scenario, null, true);

  assert.equal(levels['RW-2'], 0.25);
  assert.equal(levels['EQ-1'], 0.25);
  assert.equal(rates[routes.find(route => route.manualRate === 'injection').id], 0);
  assert.equal(rates[routes.find(route => route.manualRate === 'reuse').id], 3.1);
});
