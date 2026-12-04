import React, {useEffect, useRef, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {Activity, AlertTriangle, BarChart3, Boxes, Clock3, Cpu, Droplets, FlaskConical, Gauge, Pause, Play, RotateCcw, Settings, ShieldAlert, SlidersHorizontal, TrendingUp} from 'lucide-react';
import './style.css';
import {API, Assistant, History} from './Operations';
import PlantWorkspace from './PlantWorkspace';
import {facilityDefaults} from './FacilityControls';
import {assets, colors as pipeColors, systems} from './plantLayout';
import {MGD_GPM} from './plantTelemetry';

const DEFAULT={stream_type:'custom',aerobic_ph:7.2,inlet_gpm:1900,lift_gpm:3000,permeate_gpm:2063.570608858614,eq_fraction:.15,eq_return_gpm:390,nrcy_ratio:.3,arcy_ratio:.12,ras_ratio:.12,wasting_ratio:.006719200983053761,aeration:1,air_scour:1,fouling:.15,inlet_bod:35,inlet_cod:80,inlet_tss:5,inlet_nh4:24,inlet_no3:1,lift_on:true,permeate_on:true,eq_on:true,recycle_on:true};
// Illustrative concentrations in mg/L: BOD, COD, TSS, NH₄-N, NO₃-N.
const STREAM_PRESETS = {
  custom: {label:'Custom / default influent'},
  // Medium-strength raw domestic sewage, U.S. EPA Technical Guidance Manual, Table A-6.
  municipal: {label:'Raw municipal wastewater', concentrations:[200,500,200,25,0]},
  blackwater: {label:'Blackwater (toilet waste)', concentrations:[220,450,250,55,1]},
  greywater: {label:'Greywater (sinks, showers, laundry)', concentrations:[80,180,60,4,1]},
  kitchen: {label:'Kitchen and canteen wastewater', concentrations:[240,480,180,12,1]},
  industrial: {label:'Industrial or chemical effluent (major risk)', concentrations:[120,450,120,20,3]},
  stormwater: {label:'Stormwater / rainwater ingress', concentrations:[12,35,45,1,2]},
};
const INLET_FIELDS = ['inlet_bod','inlet_cod','inlet_tss','inlet_nh4','inlet_no3'];

function WaterQualityControls({controls, set, selectStream}) {
  return <div className="water-quality-controls">
    <label className="stream-field">
      <span>Wastewater stream preset</span>
      <select value={controls.stream_type} onChange={e=>selectStream(e.target.value)}>
        {Object.entries(STREAM_PRESETS).map(([key,{label}])=><option key={key} value={key}>{label}</option>)}
      </select>
    </label>
    {controls.stream_type === 'industrial' && <p className="stream-risk">Major risk · This preset does not model chemical toxicity or industrial pretreatment.</p>}
    <ControlSlider title="INFLUENT BOD" value={controls.inlet_bod} onChange={v=>set('inlet_bod',v)} max={500} units=" mg/L"/>
    <ControlSlider title="INFLUENT COD" value={controls.inlet_cod} onChange={v=>set('inlet_cod',v)} max={500} units=" mg/L"/>
    <ControlSlider title="INFLUENT TSS" value={controls.inlet_tss} onChange={v=>set('inlet_tss',v)} max={500} units=" mg/L"/>
    <ControlSlider title="INFLUENT NH₄-N" value={controls.inlet_nh4} onChange={v=>set('inlet_nh4',v)} max={500} units=" mg/L"/>
    <ControlSlider title="INFLUENT NO₃-N" value={controls.inlet_no3} onChange={v=>set('inlet_no3',v)} max={500} units=" mg/L"/>
    <ControlSlider title="AEROBIC TANK pH" value={controls.aerobic_ph} onChange={v=>set('aerobic_ph',v)} max={14} step={.1}/>
    <p className="control-note">Presets load illustrative inlet concentrations. Aerobic pH is set separately.</p>
  </div>;
}

function AlarmList({alerts}) {
  return alerts.length ? <ul className="alarm-list">{alerts.map(alarm=><li key={alarm} className="log-item"><AlertTriangle size={14} aria-hidden="true"/>{alarm}</li>)}</ul>
    : <div className="no-alert">● No active model alarms</div>;
}

function ActiveAlarms({alerts}) {
  const [expanded,setExpanded] = useState(false);
  return <div className={'active-alarms'+(expanded?' expanded':'')}>
    <button type="button" aria-controls="active-alarm-preview" aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)} onKeyDown={e=>{if(e.key==='Escape')setExpanded(false)}}>
      <Metric name="ACTIVE ALARMS" value={alerts.length} unit="" accent={alerts.length?'var(--warning)':'var(--primary)'}/>
    </button>
    <div id="active-alarm-preview" className="alarm-preview"><AlarmList alerts={alerts}/></div>
  </div>;
}

function EquipmentInventory({onSelect}) {
  return <div className="equipment-list">
    {assets.map(asset => <button type="button" key={asset.id} onClick={() => onSelect(asset.id)}>
      <i className="dot" style={{background: pipeColors[asset.system]}}/>
      <span>{asset.name}</span><b>{systems[asset.system]}</b>
    </button>)}
  </div>;
}

function MiniTrend({data,keys=['cod','bod'],height=116}){const d=(data||[]).slice(-90);if(d.length<2)return <div className="chart-empty">Start simulation to populate the live trend</div>;const max=Math.max(1,...d.flatMap(p=>keys.map(k=>+p[k]||0)));const colors=['#197a86','#a3651b','#29775a'];return <svg className="mini-trend" viewBox={`0 0 500 ${height}`} preserveAspectRatio="none">{[.15,.42,.69,.96].map((v,i)=><line key={i} x1="4" x2="496" y1={v*height} y2={v*height} stroke="#d2dfda" strokeWidth="1" strokeDasharray="3 5"/>)}{keys.map((k,j)=><path key={k} fill="none" stroke={colors[j]} strokeWidth="2.4" d={d.map((v,i)=>v[k] == null ? '' : `${d[i-1]?.[k] == null ? 'M' : 'L'}${5+i*490/(d.length-1)},${height-8-v[k]/max*(height-20)}`).join(' ')}/>)}</svg>}
function Panel({title,icon:Icon,children,action}){return <section className="data-panel"><div className="panel-title"><div className="panel-title-left"><span className="title-corner"/>{Icon&&<Icon size={15}/>}<h2>{title}</h2></div>{action||<span className="panel-dash"/>}</div><div className="panel-content">{children}</div></section>}
const fmt=(v,d=1)=>Number(v||0).toLocaleString('en-US',{maximumFractionDigits:d,minimumFractionDigits:d});
function Metric({name,value,unit,accent}){return <div className="metric"><div className="metric-label">{name}</div><div className="metric-value" style={{color:accent||'var(--ink)'}}>{value}<small>{unit}</small></div></div>}
function ControlSlider({title,value,onChange,max,min=0,step=1,units=''}){return <div className="setting"><div className="setting-head"><span>{title}</span><b>{step<1?Number(value).toFixed(2):fmt(value,0)}{units}</b></div><input type="range" aria-label={title} max={max} min={min} step={step} value={value} onChange={e=>onChange(+e.target.value)}/></div>}
function App(){const [data,setData]=useState(null),[controls,setControls]=useState(() => ({...DEFAULT, facility: facilityDefaults})),[playing,setPlaying]=useState(false),[speed,setSpeed]=useState(60),[tab,setTab]=useState('monitor'),[selection,setSelection]=useState({id:'BNR1-AE', revision:0}),[manual,setManual]=useState(false),[appliedControls,setAppliedControls]=useState(null),[fault,setFault]=useState(false),[error,setError]=useState(''),[comparison,setComparison]=useState(null),[comparing,setComparing]=useState(false);const pendingStep=useRef(null),resetting=useRef(false),busy=useRef(false),cRef=useRef(controls);cRef.current=controls;const set=(key,value)=>setControls(p=>({...p,[key]:value}));
const updateFacility = (key, value) => setControls(previous => ({
  ...previous, facility: {...previous.facility, [key]: value},
}));
const selectAsset = React.useCallback(id => setSelection(previous => ({id, revision: previous.revision + 1})), []);
function selectStream(streamType){
  const concentrations = STREAM_PRESETS[streamType].concentrations;
  setControls(previous=>({
    ...previous,
    stream_type:streamType,
    ...Object.fromEntries(INLET_FIELDS.map((key,i)=>[key,concentrations?.[i] ?? previous[key]])),
  }));
}
async function call(path,body){const r=await fetch(API+path,{method:'POST',headers:{'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});if(!r.ok)throw Error(await r.text());return r.json()}
async function step(dt){if(busy.current||resetting.current)return;busy.current=true;try{const submitted={...cRef.current,dt_s:dt};pendingStep.current=call('/step',submitted);setData(await pendingStep.current);setAppliedControls(submitted);
if (submitted.facility.refill) {
  setControls(previous => ({...previous, facility: {...previous.facility, refill: false}}));
}setError('')}catch(e){setPlaying(false);setError('Simulation backend: '+e.message)}finally{busy.current=false}}
async function reset(){setPlaying(false);if(resetting.current)return;resetting.current=true;try{await pendingStep.current?.catch(()=>{});setData(await call('/reset'));setAppliedControls(null);setComparison(null);setError('')}catch(e){setError(e.message)}finally{resetting.current=false}}
async function compare(){setComparing(true);try{setComparison(await call('/compare',{baseline:{...cRef.current,dt_s:60},failure:{...cRef.current,lift_on:false,aeration:0,dt_s:60},steps:60}));setError('')}catch(e){setError(e.message)}finally{setComparing(false)}}
useEffect(()=>{fetch(API+'/state').then(r=>{if(!r.ok)throw Error('Backend unavailable');return r.json()}).then(setData).catch(()=>setError('Start the Python backend: uvicorn app:app --reload --port 8000'))},[]);
useEffect(()=>{if(!playing)return;const timer=setInterval(()=>step(speed),1000);return()=>clearInterval(timer)},[playing,speed]);
const eff=data?.effluent_quality||{},flows=data?.flows_gpm||{},alerts=data?.alerts||[],elapsed=data?.time_s||0;const hourlyFlow=flows.treated_out||0;
const well=data?.injection_well;
function selectEquipment(key) {
  selectAsset(key);
  setTab('monitor');
  document.getElementById('plant-title')?.scrollIntoView({block:'center'});
}
return <div className="screen"><header className="masthead"><div className="identity"><div className="logo"><Droplets size={25}/></div><div><div className="brand">STP <span>DIGITAL TWIN</span></div><small>BNR–MBR WASTEWATER TREATMENT PLATFORM</small></div></div><nav>{[{key:'monitor',name:'LIVE MONITORING',icon:Activity},{key:'control',name:'PROCESS CONTROL',icon:SlidersHorizontal},{key:'data',name:'PROCESS DATA',icon:BarChart3},{key:'equipment',name:'EQUIPMENT',icon:Boxes},{key:'history',name:'HISTORY',icon:Clock3}].map(({key,name,icon:Icon})=><button key={key} onClick={()=>{if(key==='control'||key==='data')setManual(false);setTab(key)}} className={tab===key?'nav-active':''}><Icon size={14}/>{name}</button>)}</nav><div className="clock"><div>{new Date().toLocaleTimeString('en-GB',{hour12:false,timeZone:'Asia/Kolkata'})}</div><small>{manual ? 'MANUAL ROUTING SCENARIO' : `SIMULATED ${fmt(elapsed/3600,2)} HRS · ${playing?'RUNNING':'PAUSED'}`}</small></div></header>
{!manual && <div className="topline"><div><span className={data ? "signal" : "signal signal-idle"}/> {data ? "PROCESS TWIN CONNECTED" : "PROCESS TWIN DISCONNECTED"} <span className="top-sep">/</span> SIMULATION-BASED <span className="top-sep">/</span> <span className="assumption">UNVALIDATED ENGINEERING ASSUMPTIONS</span></div><div>PROCESS CAPACITY REFERENCE <b>7.5 MGD</b> · OUTLET REFERENCE <b>3.1 MGD</b></div></div>}
<PlantWorkspace snapshot={data} {...{appliedControls, playing, setPlaying, reset, speed, setSpeed, manual, setManual}}
  facilityControls={controls.facility} updateFacility={updateFacility} stepTwin={step} error={error} selected={selection.id} selectionRevision={selection.revision} setSelected={selectAsset} stuckLevel={fault}/>
{!manual && <div className="dashboard-grid"><div className="left-stack">
{well && <Panel title="INJECTION WELL" icon={Droplets}>
  <div className="panel-metrics">
    <Metric name="MAX CAPACITY" value={well.max_capacity_mgd} unit="MGD"/>
    <Metric name="SIMULATED INJECTION" value={fmt(well.flow_gpm / MGD_GPM, 2)} unit="MGD"/>
  </div>
  <div className="health-row"><span>CAPACITY USED</span><b>{fmt(well.capacity_used_pct, 1)}%</b></div>
</Panel>}
<Panel title="LIVE WATER QUALITY" icon={FlaskConical}><WaterQualityControls controls={controls} set={set} selectStream={selectStream}/><div className="quality-grid">{[['EFFLUENT BOD',eff.bod,'mg/L'],['EFFLUENT COD',eff.cod,'mg/L'],['EFFLUENT TSS',eff.tss,'mg/L'],['EFFLUENT NH₄-N',eff.nh4,'mg/L']].map(([name,val,unit])=><div className="quality-cell" key={name}><span>{name}</span><strong>{val == null ? '—' : fmt(val,1)}</strong><small>{unit}</small></div>)}</div><div className="reference">OUTLET REFERENCES · COD 5 mg/L · TSS 2 mg/L <small>(NOT CALIBRATED)</small></div></Panel>
<Panel title="FLOW MONITORING" icon={TrendingUp}><MiniTrend data={data?.history||[]} keys={['flow_mgd']} height={122}/><div className="legend"><span className="legend-cyan">● FLOW (MGD)</span><span>LAST {Math.min(data?.history?.length||0,90)} SIM STEPS</span></div><div className="panel-metrics"><Metric name="INLET" value={fmt(controls.inlet_gpm,0)} unit="GPM"/><Metric name="OUTLET" value={fmt(hourlyFlow,0)} unit="GPM"/></div></Panel>
</div>
<div className="center-stack"><div className="bottom-grid"><div className="center-stack"><Panel title="PROCESS KPIs" icon={Gauge}><div className="kpi-strip"><Metric name="TREATED FLOW" value={fmt(hourlyFlow/MGD_GPM,2)} unit="MGD"/><Metric name="ENERGY" value={fmt(data?.energy_kwh,1)} unit="kWh"/><Metric name="MEMBRANE TMP 1" value={fmt(data?.membrane_tmp_kpa?.['1'],1)} unit="kPa"/><ActiveAlarms alerts={alerts}/></div></Panel>
<Panel title="EFFLUENT QUALITY TREND" icon={Activity}><MiniTrend data={data?.history||[]} keys={['cod','bod','tss']} height={145}/><div className="legend"><span className="legend-cyan">● COD</span><span className="legend-amber">● BOD</span><span className="legend-mint">● TSS</span></div></Panel></div><Panel title="EVENT LOG" icon={ShieldAlert}><div className="event-log"><AlarmList alerts={alerts}/></div></Panel></div></div>
<div className="right-stack"><Panel title="SIMULATION CONTROL" icon={Cpu}><div className="runrow"><button className="run" onClick={()=>setPlaying(v=>!v)}>{playing?<Pause size={15}/>:<Play size={15}/>} {playing?'PAUSE':'PLAY'}</button><button onClick={()=>step(60)} disabled={playing}>+60s</button><button onClick={reset}><RotateCcw size={15}/> RESET</button></div><div className="setting-head"><span>SIMULATION SPEED</span></div><select value={speed} onChange={e=>setSpeed(+e.target.value)}>{[1,10,60,300].map(x=><option key={x} value={x}>{x} simulated seconds / real second</option>)}</select><div className="divider"/><ControlSlider title="INLET FLOW" value={controls.inlet_gpm} onChange={v=>set('inlet_gpm',v)} max={6000} step={100} units=" GPM"/><ControlSlider title="LIFT PUMP SETPOINT" value={controls.lift_gpm} onChange={v=>set('lift_gpm',v)} max={6000} step={100} units=" GPM"/><ControlSlider title="PERMEATE REQUEST" value={controls.permeate_gpm} onChange={v=>set('permeate_gpm',v)} max={3500} step={1} units=" GPM"/><ControlSlider title="AERATION INTENSITY" value={controls.aeration} onChange={v=>set('aeration',v)} max={2} step={.1}/><ControlSlider title="MEMBRANE FOULING" value={controls.fouling} onChange={v=>set('fouling',v)} max={1} step={.05}/><ControlSlider title="NRCY RECYCLE" value={controls.nrcy_ratio} onChange={v=>set('nrcy_ratio',v)} max={1} step={.05}/><ControlSlider title="RAS RECYCLE" value={controls.ras_ratio} onChange={v=>set('ras_ratio',v)} max={1} step={.05}/></Panel>
<Panel title="EQUIPMENT STATUS" icon={Settings}><div className="switches">{[['LIFT PUMPS','lift_on'],['PERMEATE PUMPS','permeate_on'],['EQ RETURNS','eq_on'],['RECYCLE SYSTEM','recycle_on']].map(([label,k])=><label key={k} className="switch"><span><i className={'dot '+(controls[k]?'green':'red')}/>{label}</span><input type="checkbox" checked={controls[k]} onChange={e=>set(k,e.target.checked)}/><span className="switch-ui"/></label>)}</div><button className="scenario" onClick={compare} disabled={comparing}>{comparing?'COMPARING…':'COMPARE BASELINE vs FAILURE'}</button>{comparison&&<div className="comparison">{[['NORMAL',comparison.baseline],['FAULT',comparison.failure]].map(([name,s])=><div key={name}><b>{name}</b><span>COD {s.quality.cod == null ? '—' : fmt(s.quality.cod,1)} mg/L</span><span>ENERGY {fmt(s.energy_kwh,1)} kWh</span><span>ALERTS {s.alerts}</span></div>)}</div>}</Panel>
<Panel title="SYSTEM HEALTH" icon={Activity}><div className="health-row"><span>WATER BALANCE</span><b>{(data?.mass_balance_m3||0).toExponential(1)} m³</b></div><div className="health-row"><span>MBR 1 TMP PROXY</span><b>{fmt(data?.membrane_tmp_kpa?.['1'],1)} kPa</b></div><div className="health-row"><span>HISTORY RECORDS</span><b>{data?.history?.length||0}</b></div><label className="fault-check"><input type="checkbox" checked={fault} onChange={e=>setFault(e.target.checked)}/> INJECT EQ1 STUCK LEVEL SENSOR</label>{error&&<div className="error">{error}</div>}</Panel></div></div>}
{tab==='history'&&<History close={()=>setTab('monitor')}/>}<Assistant/>{tab!=='monitor'&&tab!=='history'&&<div className="tab-overlay"><div className="tab-card"><div className="overlay-head"><b>{tab==='control'?'ADVANCED PROCESS CONTROL':tab==='data'?'PROCESS DATA & HISTORIAN':'EQUIPMENT INVENTORY'}</b><button onClick={()=>setTab('monitor')}>CLOSE ✕</button></div>{tab==='control'?<div className="overlay-grid">{[['EQ DIVERSION','eq_fraction',1,.05],['EQ RETURN GPM','eq_return_gpm',1500,10],['ARCY RATIO','arcy_ratio',1,.05],['AIR SCOUR','air_scour',2,.1],['WASTING RATIO','wasting_ratio',.05,.001]].map(([title,key,max,step])=><ControlSlider key={key} title={title} value={controls[key]} onChange={v=>set(key,v)} max={max} step={step}/>)}</div>:tab==='data'?<><div className="overlay-grid">{Object.entries(data?.quality_balance_kg||{}).map(([k,v])=><Metric key={k} name={`${k.toUpperCase()} BALANCE`} value={Number(v).toExponential(2)} unit="kg"/>)}</div><MiniTrend data={data?.history||[]} keys={['cod','bod','tss']} height={190}/></>:<EquipmentInventory onSelect={selectEquipment}/>}</div></div>}
<footer>BNR–MBR DIGITAL TWIN · EDUCATIONAL ENGINEERING PROTOTYPE · NO LIVE SCADA · GEOMETRY / KINETICS ASSUMED WHERE UNCONFIRMED</footer></div>}
createRoot(document.getElementById('root')).render(<App/>);
