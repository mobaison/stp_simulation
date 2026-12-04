import React from 'react';
import {MGD_GPM} from './plantTelemetry.js';

export const facilityDefaults = {
  disabled: ['FS-3'], transfer_fraction: 0, ras_to_aerobic: .5, chlorine_mg_l: 2,
  carbon_mg_l: 0, alum_mg_l: 0, alkalinity_mg_l: 190, sludge_gpm: 40,
  plant_water_gpm: 0, reuse_gpm: 0, injection_gpm: 3.1 * MGD_GPM,
  reject_return_gpm: 100, reject: false, minimum_residual_mg_l: 0,
  cip_train: 0, cip_reagent: 'citric', refill: false,
};

const fields = {
  transfer_fraction: ['Influent diverted to transfer (fraction)', 1, .01],
  ras_to_aerobic: ['RAS to aerobic zone (fraction)', 1, .01],
  chlorine_mg_l: ['Chlorine input (mg/L)', 30, .1],
  carbon_mg_l: ['Carbon input (mg COD/L)', 500, 1],
  alum_mg_l: ['Alum at sludge feed (mg/L)', 200, 1],
  alkalinity_mg_l: ['Influent alkalinity (mg/L as CaCO₃)', 500, 1],
  sludge_gpm: ['Dewatering feed (GPM)', 250, 1],
  plant_water_gpm: ['Plant water request (GPM)', 500, 1],
  reuse_gpm: ['Reuse request (GPM)', Math.floor(3.1 * MGD_GPM), 1],
  injection_gpm: ['Well request (GPM)', 10 * MGD_GPM, 1],
  reject_return_gpm: ['Reject return request (GPM)', 600, 1],
  minimum_residual_mg_l: ['Reject below residual (mg/L)', 10, .1],
};

const assetFields = {
  TRANSFER: ['transfer_fraction'], LIFT: ['alkalinity_mg_l'], 'RAS-S': ['ras_to_aerobic'],
  HYPO: ['chlorine_mg_l'], CARB: ['carbon_mg_l'], ALUM: ['alum_mg_l'],
  'CT-1': ['chlorine_mg_l', 'minimum_residual_mg_l'], 'CT-2': ['chlorine_mg_l', 'minimum_residual_mg_l'],
  REJECT: ['reject_return_gpm', 'minimum_residual_mg_l'],
  SLUDGE: ['sludge_gpm'], DEWATER: ['sludge_gpm'], 'PW-S': ['plant_water_gpm'],
  REUSE: ['reuse_gpm'], WELL: ['injection_gpm'],
};

function NumberInput({name, value, update}) {
  const [label, max, step] = fields[name];
  return <label className="plant-field">
    <span>{label}</span>
    <input type="number" min={0} max={max} step={step} value={value}
      onChange={event => update(name, Math.min(max, Math.max(0, Number(event.target.value) || 0)))}/>
  </label>;
}

export function FacilityEquipment({asset, controls, update, snapshot}) {
  const id = asset.id;
  const measured = snapshot?.facility;
  const offline = controls.disabled.includes(id);
  const appliedOffline = measured?.disabled.includes(id);
  const powerLoss = id !== 'electricalRoom' && measured?.disabled.includes('electricalRoom');
  const doseTank = {HYPO: 'hypo', CIT: 'citric', CARB: 'carbon', ALUM: 'alum',
    'NUT-1': 'nutrient1', 'NUT-2': 'nutrient2'}[id];
  const cleaning = id === 'CIT' || id.startsWith('CIP-') || id.startsWith('MBR-') || id === 'HYPO';
  const reject = id === 'REJECT' || id.startsWith('CT-');
  const power = id === 'electricalRoom' || id === 'blowerRoom' || id === 'BLDG';
  const flows = snapshot?.flows_gpm;
  const displayedFlows = {
    LIFT: [['Lift pumping', 'lift_pumps']],
    TRANSFER: [['Transfer inflow','transfer_in'], ['Venice delivery','venice_out']],
    VENICE: [['Transferred flow','venice_out']],
    'CT-1': [['Reclaimed transfer','contact_release1'], ['Rejected flow','contact_reject1']],
    'CT-2': [['Reclaimed transfer','contact_release2'], ['Rejected flow','contact_reject2']],
    REJECT: [['Return to wet well','reject_return']],
    'RAS-S': [['Aerobic return',['ras1','ras2','ras3','ras4']],
      ['Anaerobic return',['arcy1','arcy2','arcy3','arcy4']]],
    SLUDGE: [['Sludge received',['waste1','waste2','waste3','waste4']]],
    DEWATER: [['Feed','dewater_feed'], ['Cake volume','cake'], ['Filtrate return','filtrate_return']],
    REUSE: [['Water delivered','reuse']], WELL: [['Well feed','injection']],
    'PW-S': [['Plant water delivered','plant_water']],
  }[id] ?? [];
  const [group, index] = id.match(/^(PER|RAS|ARCY|NRCY|EQR|EFF|PW|DIW)-(\d)$/)?.slice(1) ?? [];
  const bankFlows = {
    PER: 'permeate'+index, RAS: 'ras_header'+index, ARCY: 'arcy'+index, NRCY: 'nrcy'+index,
    EQR: ['eq_return1','eq_return2'], EFF: ['contact_release1','contact_release2','contact_reject1','contact_reject2'],
    PW: 'plant_water', DIW: 'injection',
  };
  if (group) displayedFlows.push([['EQR','EFF','PW','DIW'].includes(group) ? 'Bank flow' : 'Transfer', bankFlows[group]]);
  const aerobicTrain = id.match(/^BNR(\d)-AE$/)?.[1];
  const airTrain = id.match(/^SC(\d)-/)?.[1];
  const odorSystem = id.match(/^OC-(\d)$/)?.[1];
  const tank = asset.facilityTankKey ?? asset.tankKey;
  const quality = measured?.water_quality[tank];
  const contactTime = id.startsWith('CT-') && measured?.contact_time_min[Number(id.at(-1)) - 1];
  const service = measured?.service_rates ?? {};
  const processAir = [1, 2, 3, 4].reduce((sum, train) => sum + (service['aeration'+train+'_m3_h'] ?? 0), 0);
  const reading = (label, value, unit, digits=2) => <React.Fragment key={label}>
    <dt>{label}</dt><dd>{value == null ? '—' : `${value.toFixed(digits)} ${unit}`}</dd>
  </React.Fragment>;

  return <div className="plant-operations">
    <label className="plant-operation-switch">
      <input type="checkbox" checked={!offline} onChange={() =>
        update('disabled', offline ? controls.disabled.filter(item => item !== id) : [...controls.disabled, id])}/>
      {id === 'electricalRoom' ? 'Electrical supply enabled' : 'Equipment enabled'}
    </label>
    <p className="plant-applied-status" aria-live="polite">{!measured || offline !== appliedOffline
      ? 'Advance the simulation to apply equipment settings.'
      : appliedOffline ? 'Applied command: disabled' : powerLoss ? 'Applied command: enabled · supply offline' : 'Applied command: enabled'}</p>
    {(assetFields[id] ?? []).map(name => <NumberInput key={name} name={name} value={controls[name]} update={update}/>)}
    {id === 'RAS-S' && <p>The RAS and ARCY requests set the combined return. The splitter allocates it between the aerobic and anaerobic zones.</p>}
    {reject && <label className="plant-operation-switch">
      <input type="checkbox" checked={controls.reject} onChange={event => update('reject', event.target.checked)}/>
      Divert contact water to reject
    </label>}
    {cleaning && <>
      <label className="plant-field"><span>Clean-in-place train</span>
        <select value={controls.cip_train} onChange={event => update('cip_train', Number(event.target.value))}>
          <option value={0}>None</option>
          {[1,2,3,4].map(train => <option key={train} value={train}>Train {train}</option>)}
        </select>
      </label>
      <label className="plant-field"><span>Cleaning reagent</span>
        <select value={controls.cip_reagent} onChange={event => update('cip_reagent', event.target.value)}>
          <option value="citric">Citric acid</option><option value="hypo">Hypochlorite</option>
        </select>
      </label>
      {controls.cip_train > 0 && <p>The selected train pauses membrane filtration during cleaning.</p>}
    </>}
    {measured && <dl className="plant-readings">
      {displayedFlows.map(([label, keys]) => reading(label,
        [keys].flat().reduce((sum, key) => sum + (flows?.[key] ?? 0), 0), 'GPM', 1))}
      {doseTank && reading('Chemical stock', measured.chemical_stock_kg[doseTank], 'kg')}
      {doseTank && reading('Feed rate', service[doseTank+'_kg_h'] ?? 0, 'kg/h', 3)}
      {quality && reading('Dissolved oxygen', quality.do, 'mg/L')}
      {quality && reading('Alkalinity', quality.alkalinity, 'mg/L as CaCO₃')}
      {quality && reading('Phosphate as P', quality.phosphate, 'mg/L')}
      {quality && (id.startsWith('CT-') || id.startsWith('RW-')) && reading('Chlorine residual proxy', quality.chlorine, 'mg/L')}
      {id.startsWith('CT-') && reading('Hydraulic contact time', contactTime, 'min', 1)}
      {id.startsWith('MBR-') && reading('Fouling reduction from cleaning', measured.effective_fouling_reduction[Number(id.at(-1))-1], '')}
      {aerobicTrain && reading('Aeration airflow', service['aeration'+aerobicTrain+'_m3_h'] ?? 0, 'm³/h')}
      {(id === 'blowerRoom' || id.startsWith('PROC-B-')) && reading('Aerobic air header', processAir, 'm³/h')}
      {airTrain && reading('Train scour air', service['scour'+airTrain+'_m3_h'] ?? 0, 'm³/h')}
      {odorSystem && reading('Extraction air', service['odor'+odorSystem+'_m3_h'] ?? 0, 'm³/h')}
      {odorSystem && reading('Residual odor index', service['odor'+odorSystem+'_residual_index'] ?? 0, '')}
      {id === 'SLUDGE' && reading('Sludge aeration', service.sludge_air_m3_h ?? 0, 'm³/h')}
      {power && reading('Total electrical demand', measured.total_kw, 'kW')}
    </dl>}
    {doseTank && <label className="plant-operation-switch">
      <input type="checkbox" checked={controls.refill} onChange={e => update('refill', e.target.checked)}/>
      Refill simulated chemical stocks on next step
    </label>}
  </div>;
}

export function FacilityMeters({snapshot, selectEquipment}) {
  const readings = snapshot?.facility;
  return <>
    <h3>Plant services</h3>
    <div className="plant-buttons">
      {[['HYPO','Chemical feeds'], ['blowerRoom','Process air'], ['RAS-S','RAS splitter'],
        ['DEWATER','Sludge handling'], ['PW-S','Plant water'], ['electricalRoom','Electrical'],
        ['OC-1','Odor control'], ['REJECT','Reject storage']].map(([id,label]) =>
        <button key={id} onClick={() => selectEquipment(id)}>{label}</button>)}
    </div>
    {readings ? <dl className="plant-readings plant-service-meters">
      <dt>Total demand</dt><dd>{readings.total_kw.toFixed(2)} kW</dd>
      {Object.entries(readings.power_kw).map(([name, value]) =>
        <React.Fragment key={name}><dt>{name}</dt><dd>{value.toFixed(2)} kW</dd></React.Fragment>)}
    </dl> : <p>Advance the simulation to read operating loads.</p>}
  </>;
}
