import React, {useCallback, useEffect, useState} from 'react';
import PlantScene from './PlantScene';
import {FacilityEquipment, FacilityMeters} from './FacilityControls';
import {assets, assetsById, colors, rooms, systems} from './plantLayout.js';
import {defaults, eqCapacity, initial, plant, step, storageCapacity} from './hydraulicScenario.js';
import {assetTelemetry, MGD_GPM, sceneTelemetry} from './plantTelemetry.js';
import './plantWorkspace.css';

const cameras = {
  iso: 'Isometric',
  plan: 'Plan',
  process: 'Process block',
  facilities: 'Facilities',
};

const number = (value, digits = 2) => value == null ? '—' : Number(value).toFixed(digits);
const MGD = value => value == null ? '—' : `${number(value)} MGD`;
const concentration = value => value == null ? '—' : `${number(value)} mg/L`;

function Readings({items}) {
  return <dl className="plant-readings">
    {items.map(([label, value]) => <React.Fragment key={label}>
      <dt>{label}</dt><dd>{value}</dd>
    </React.Fragment>)}
  </dl>;
}

function EquipmentDetails({asset, snapshot, manual, stuckLevel}) {
  if (!asset) return null;
  const water = assetTelemetry(asset, snapshot, manual, stuckLevel);
  const room = rooms.find(item => item.id === asset.id);
  const well = snapshot?.injection_well;
  const tmp = asset.id.startsWith('MBR-') ? snapshot?.membrane_tmp_kpa?.[asset.id.slice(4)] : undefined;

  return <>
    <div className="plant-asset-heading">
      <span>{systems[asset.system]} · {room?.number ?? asset.id}</span>
      <h3>{asset.name}</h3>
    </div>
    <Readings items={[
      ['Model envelope', `${number(asset.w, 1)} × ${number(asset.d, 1)} × ${number(asset.h, 1)} m`],
      ...(room ? [['Room layout', room.detail]] : []),
      ...(water ? [
        [water.shared ? 'Shared level' : water.sensorFault ? 'EQ1 sensor (stuck)' : 'Water level', `${number(water.pct, 1)}%`],
        [water.shared ? 'Shared volume' : 'Simulated volume', `${number(water.volume_m3, 1)} m³`],
      ] : []),
      ...(water?.quality ? [
        ['COD', concentration(water.quality.cod)], ['TSS', concentration(water.quality.tss)],
        ['NH₄-N', concentration(water.quality.nh4)],
      ] : []),
      ...(tmp != null ? [['TMP proxy', `${number(tmp)} kPa`]] : []),
      ...(asset.id === 'WELL' ? [
        ['Maximum capacity', MGD(plant.injectionMgd)],
        ['Well feed', MGD(manual ? manual.rates?.injection ?? 0 : well && well.flow_gpm / MGD_GPM)],
      ] : []),
      ...(asset.id === 'REUSE' && manual ? [['Reuse delivery', MGD(manual.rates?.reuse ?? 0)]] : []),
    ]}/>
    {asset.note && <p>{asset.note}</p>}
    {manual && !water && !room && asset.id !== 'WELL' && !(asset.id === 'REUSE' && manual)
      && <p>Schematic equipment. Individual equipment readings are unavailable in this mode.</p>}
    {asset.type === 'pump' && <p>Reported plant pump ratings are 6,000 and 1,500 gpm. Individual duty points are unconfirmed.</p>}
  </>;
}

const manualFields = [
  ['inflow','Influent flow (MGD)',30],
  ['reuse','Reuse demand (MGD)',30],
  ['injection','Well setpoint (MGD)',30],
  ['bod','Influent BOD (mg/L)',10000],
  ['tss','Influent TSS (mg/L)',10000],
  ['power','Measured power (kW)',100000],
];

function RoutingInputs({inputs, setInputs, run}) {
  const rates = run.rates ?? {};
  const change = (key, value) => setInputs(previous => ({...previous, [key]: value}));
  return <>
    <h3>Manual routing inputs</h3>
    {manualFields.map(([key,label,max]) => <label className="plant-field" key={key}>
      <span>{label}</span>
      <input type="number" min="0" max={max} step="any" value={inputs[key]}
        placeholder={key === 'power' ? 'Optional' : undefined}
        onChange={event => change(key, key === 'power' && event.target.value === ''
          ? '' : Math.max(0, Math.min(max, Number(event.target.value) || 0)))}/>
    </label>)}
    <div className="plant-checks">
      <label><input type="checkbox" checked={inputs.treatment} onChange={e => change('treatment', e.target.checked)}/> Treatment available</label>
      <label><input type="checkbox" checked={inputs.injectionOnline} onChange={e => change('injectionOnline', e.target.checked)}/> Well available</label>
    </div>
    <Readings items={[
      ['EQ storage', `${number(run.eq, 3)} / ${number(eqCapacity, 3)} MG`],
      ['Reclaimed storage', `${number(run.storage, 3)} / ${number(storageCapacity, 3)} MG`],
      ['Reuse delivered', MGD(rates.reuse ?? 0)],
      ['Well feed', MGD(rates.injection ?? 0)],
      ['Entered-power energy', run.measuredPowerHours > 0 ? `${number(run.energy)} kWh` : '—'],
      ['Requested BOD load', `${number(inputs.bod * inputs.inflow * 3.785411784, 1)} kg/day`],
      ['Requested TSS load', `${number(inputs.tss * inputs.inflow * 3.785411784, 1)} kg/day`],
    ]}/>
    <p className={run.unmet > 1e-8 || run.excess > 1e-8 ? 'plant-shortfall' : 'plant-balanced'} aria-live="polite">
      {run.unmet > 1e-8 || run.excess > 1e-8
        ? `${number(run.unmet, 3)} MG unaccepted influent · ${number(run.excess, 3)} MG excess treated water`
        : 'No routing shortfall recorded'}
    </p>
  </>;
}

function ModelBasis({manual}) {
  return <>
    <h3>Model basis</h3>
    {manual ? <>
      <p>The manual scenario tracks water through shared EQ and reclaimed storage. It applies a 7.5 MGD treatment cap, gives reuse first draw up to 3.1 MGD, and caps well feed at 10 MGD.</p>
      <p>Both EQ basins use the 66 ft × 15 ft envelope provisionally. The combined reclaimed operating capacity is assumed to be 0.40 MG.</p>
      <p>BOD and TSS inputs report influent loads. The scenario integrates entered power and omits biological treatment, process transit time and effluent quality prediction.</p>
    </> : <>
      <p>The process twin calculates tank levels, treatment, air transfer, chemical usage, sludge handling, water routing and electrical demand. Plant water, reuse and injection share a 3.1 MGD outlet limit.</p>
      <p>Contact and reclaimed tanks are modeled separately. Residual chlorine, dissolved oxygen, nutrient removal and odor use simplified models. Residual and contact time do not establish disinfection performance.</p>
    </>}
    <p>Equipment envelopes, pipe elevations, equipment curves and chemistry coefficients are illustrative. Flow markers indicate direction and activity. Plant measurements and equipment specifications are needed for calibration.</p>
    <h3>Reported plant references</h3>
    <Readings items={[
      ['Circular tank', `${plant.diameterFt} ft Ø × ${plant.depthFt} ft`],
      ['Pump ratings', '6,000 / 1,500 gpm'],
      ['Influent BOD', '20–50 mg/L · avg 35'],
      ['Influent TSS', '5 mg/L'],
      ['Treated COD', '5 mg/L'],
      ['Treated TSS', '2 mg/L'],
      ['Electricity entry', plant.reportedElectricity],
    ]}/>
  </>;
}

function downloadRun(filename, payload) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], {type: 'application/json'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function PlantWorkspace({
  snapshot, appliedControls, playing, setPlaying, reset, stepTwin, speed, setSpeed, error,
  selected, selectionRevision, setSelected, stuckLevel, manual, setManual, facilityControls, updateFacility,
}) {
  const [view, setView] = useState({mode: 'iso'});
  const [cutaway, setCutaway] = useState(false);
  const [labels, setLabels] = useState(true);
  const [layers, setLayers] = useState(() => Object.fromEntries(Object.keys(systems).map(key => [key, true])));
  const [inspector, setInspector] = useState(null);
  const [inputs, setInputs] = useState(defaults);
  const [run, setRun] = useState(initial);
  const [routingPlaying, setRoutingPlaying] = useState(false);
  const [routingSpeed, setRoutingSpeed] = useState(12);

  useEffect(() => {
    if (!manual || !routingPlaying) return;
    const timer = setInterval(() => setRun(previous => step(previous, inputs, routingSpeed / 240)), 250);
    return () => clearInterval(timer);
  }, [manual, routingPlaying, inputs, routingSpeed]);

  const selectedAsset = assetsById[selected];
  const pane = inspector ?? (manual ? 'scenario' : 'equipment');
  const active = manual ? routingPlaying : playing;
  const {levels, rates} = sceneTelemetry(snapshot, manual ? run : null, appliedControls, stuckLevel);

  useEffect(() => {
    if (!selectionRevision) return;
    setInspector('equipment');
    if (selectedAsset?.type === 'room' || selected?.startsWith('PROC-B-')) {
      setCutaway(true);
      setView({mode: 'facilities'});
    }
  }, [selected, selectedAsset, selectionRevision]);

  const inspect = useCallback(asset => {
    setSelected(asset.id);
    setInspector('equipment');
  }, [setSelected]);

  function changeMode(isManual) {
    setManual(isManual);
    setInspector(null);
    setRoutingPlaying(false);
    setPlaying(false);
  }

  function exportScenario() {
    if (manual) {
      downloadRun('stp-routing-scenario.json', {
        ...run, inputs, eqCapacityMG: eqCapacity, storageCapacityMG: storageCapacity, dataSource: 'manual scenario',
      });
    } else {
      downloadRun('stp-process-twin.json', {
        snapshot, appliedControls, dataSource: 'process twin simulation',
      });
    }
  }

  const elapsedHours = manual ? run.hours : (snapshot?.time_s ?? 0) / 3600;
  const treatmentFlow = manual ? run.rates?.process ?? 0 : snapshot
    ? [1,2,3,4].reduce((sum,i) => sum + (snapshot.flows_gpm?.[`feed${i}`] ?? 0), 0) / MGD_GPM
    : null;

  return <section className="plant-workspace" aria-labelledby="plant-title">
    <div className="plant-workspace-head">
      <h2 id="plant-title">3D Plant</h2>
      <div className="plant-buttons" aria-label="Simulation mode">
        <button aria-pressed={!manual} onClick={() => changeMode(false)}>Process twin</button>
        <button aria-pressed={manual} onClick={() => changeMode(true)}>Manual routing scenario</button>
      </div>
    </div>
    <div className="plant-kpis">
      {[['Design capacity', MGD(plant.designMgd)], ['Treatment feed', MGD(treatmentFlow)],
        [manual ? 'Reuse limit' : 'Treated outlet limit', MGD(plant.reuseMgd)],
        ['Well maximum', MGD(plant.injectionMgd)], ['Simulated time', `${number(elapsedHours)} h`]].map(([label,value]) =>
        <div key={label}><span>{label}</span><strong>{value}</strong></div>
      )}
    </div>
    <div className="plant-grid">
      <div className="plant-visual">
        <nav className="plant-viewbar" aria-label="3D view">
          <div className="plant-buttons">
            {Object.entries(cameras).map(([mode,label]) => <button key={mode}
              aria-pressed={view.mode === mode} onClick={() => setView({mode})}>{label}</button>)}
          </div>
          <div className="plant-buttons">
            <button aria-pressed={labels} onClick={() => setLabels(v => !v)}>Labels</button>
            <button aria-pressed={cutaway} onClick={() => setCutaway(v => !v)}>Roof cutaway</button>
          </div>
        </nav>
        <div className="plant-canvas" aria-label="Interactive 3D plant model">
          <PlantScene {...{levels, rates, view, layers, labels, cutaway, selected}} disabled={manual ? undefined : snapshot?.facility?.disabled} playing={active} onSelect={inspect}/>
          <div className="plant-hint">Drag to orbit · Right-drag to pan · Scroll to zoom</div>
        </div>
        <div className="plant-buttons plant-layers" aria-label="Pipe layers">
          {Object.entries(systems).map(([key,label]) => <button key={key} aria-pressed={layers[key]}
            onClick={() => setLayers(previous => ({...previous, [key]: !previous[key]}))}>
            <i style={{background: colors[key]}}/>{label}
          </button>)}
        </div>
      </div>
      <aside className="plant-inspector" aria-label="Plant inspector">
        <nav className="plant-buttons plant-tabs" aria-label="Inspector sections">
          {Object.entries(manual
            ? {scenario: 'Scenario', equipment: 'Equipment', basis: 'Model basis'}
            : {equipment: 'Equipment', services: 'Services', basis: 'Model basis'}).map(([key,label]) =>
            <button key={key} aria-pressed={pane === key} onClick={() => setInspector(key)}>{label}</button>)}
        </nav>
        <div className="plant-inspector-body">
          {pane === 'equipment' && <>
            <label className="plant-equipment-label" htmlFor="plant-equipment">Equipment register</label>
            <select id="plant-equipment" value={selected} onChange={event => inspect(assetsById[event.target.value])}>
              {Object.entries(systems).map(([key,label]) => <optgroup key={key} label={label}>
                {assets.filter(asset => asset.system === key).map(asset =>
                  <option key={asset.id} value={asset.id}>{asset.name}</option>)}
              </optgroup>)}
            </select>
            <EquipmentDetails asset={selectedAsset} snapshot={manual ? null : snapshot}
              manual={manual ? run : null} stuckLevel={stuckLevel}/>
            {!manual && selectedAsset && <FacilityEquipment key={selected} asset={selectedAsset}
              controls={facilityControls} update={updateFacility} snapshot={snapshot}/>}
          </>}
          {pane === 'services' && <FacilityMeters snapshot={snapshot} selectEquipment={id => inspect(assetsById[id])}/>}
          {pane === 'scenario' && <RoutingInputs {...{inputs, setInputs, run}}/>}
          {pane === 'basis' && <ModelBasis manual={manual}/>}
          {!manual && error && <p className="plant-shortfall" role="alert">{error}</p>}
        </div>
        <div className="plant-buttons plant-transport">
          <button className="plant-primary" onClick={() => manual ? setRoutingPlaying(!active) : setPlaying(!active)}>
            {active ? 'Pause' : 'Play'}
          </button>
          {!manual && <button disabled={active} onClick={() => stepTwin(60)}>+60s</button>}
          <button onClick={() => {
            if (manual) {
              setRoutingPlaying(false);
              setRun(initial());
            } else reset();
          }}>Reset</button>
          <select aria-label="Simulation speed" value={manual ? routingSpeed : speed}
            onChange={event => (manual ? setRoutingSpeed : setSpeed)(Number(event.target.value))}>
            {(manual ? [3,12,24,60] : [1,10,60,300]).map(value => <option key={value} value={value}>
              {value} {manual ? 'min/s' : 's/s'}
            </option>)}
          </select>
          <button disabled={!manual && !snapshot} onClick={exportScenario}>Export JSON</button>
        </div>
      </aside>
    </div>
  </section>;
}
