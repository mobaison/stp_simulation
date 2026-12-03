import {diameter, depth} from './hydraulicScenario.js';
export const colors = {
  inlet:'#997157', process:'#137c8a', treated:'#34bcea', recycle:'#8267b3',
  sludge:'#a95339', air:'#e7b64e', chemical:'#d971a1', odor:'#788492'
};
export const systems = {
  inlet: 'Influent / EQ',
  process: 'BNR / MBR',
  treated: 'Treated water',
  recycle: 'Mixed liquor / RAS',
  sludge: 'Waste sludge',
  air: 'Process air',
  chemical: 'Chemical feeds',
  odor: 'Odor control',
};

export const rooms = [
  {id: 'blowerRoom', name: 'Blower room', number: '022-101', detail: 'Five equipment skids'},
  {id: 'electricalRoom', name: 'Electrical room', number: '022-102', detail: 'Electrical lineup'},
];

const equipment = [];
const add = (id, name, type, x, z, w, d, h, system, note) =>
  equipment.push({id,name,type,x,z,w,d,h,system,note});
const pumps = (id,name,count,x,z,system, note) =>
  Array.from({length:count},(_,i)=>add(id+'-'+(i+1), name+' '+(i+1),'pump',x+i*1.55,z,1.25,0.95,0.92,system,note));
add('LIFT','Facility lift station','round',-65,0,7,7,3.5,'inlet');
add('TRANSFER','Transfer lift station','round',-65,-16,7,7,3.5,'inlet','Separate branch to City of Venice WRF. Incoming connection is outside the supplied drawing.');
add('VENICE','To City of Venice WRF','terminal',-73,-16,3,3,0.9,'inlet');
for (let i=0;i<3;i++) {
  add('CS-'+(i+1),i===2?'Manual coarse screen':'Mechanical coarse screen '+(i+1),'screen',-55,(i-1)*3,6,2.8,2.5,'inlet');
  add('FS-'+(i+1),'Fine screen '+(i+1)+(i===2?' · future':' · duty'),'screen',-35,(i-1)*3,6,2.8,2.5,i===2?'odor':'inlet');
}
add('GRIT','Grit removal','basin',-45,0,8,8,3.1,'inlet');
for(let i=0;i<2;i++) add('EQ-'+(i+1),'Equalization basin '+(i+1),'round',-60+i*23,25,diameter,diameter,depth,'inlet','The site layout uses the reported 66 ft × 15 ft envelope provisionally for both basins. The process twin uses its own hydraulic dimensions.');
pumps('EQR','EQ return pump',4,-36,12,'inlet');
add('IN-CH','BNR influent channel','basin',-26,0,2.4,28,8.0437,'process');
add('MBR-CH','Common BNR / MBR channel','basin',14,0,2.4,28,8.0437,'process');
export const lanes = [-10.5,-3.5,3.5,10.5];
export const zones = [
  ['AN','Anaerobic',-20,9],['PA','Pre-anoxic',-11,9],
  ['AE','Aerobic',-1,11],['PO','Post-anoxic',9,9]
];
lanes.forEach((z,i)=>{
  zones.forEach(([id,name,x,w])=>add('BNR'+(i+1)+'-'+id,'BNR '+(i+1)+' · '+name,'basin',x,z,w,7,8.0437,'process','Wall rise inferred from the supplied south elevation. Footprint and operating level estimated.'));
  add('MBR-'+(i+1),'Membrane tank '+(i+1),'membrane',24,z,17,7,8.0437,'process');
  pumps('SC'+(i+1),'Train '+(i+1)+' air scour blower',2,21,z-2.35,'air','Two air scour blowers per membrane tank.');
});
add('BLDG','Blower and electrical building','building',-1,-28,18.6944,15.24,5.6,'air','61 ft 4 in × 50 ft read from the plan. Height and placement estimated. Toggle the roof for room and equipment views.');
pumps('PROC-B','Blower room equipment',5,-7,-25,'air');
add('blowerRoom','Blower room','room',-1,-24.4,18.6944,23.5833*.3048,5.6,'air');
add('electricalRoom','Electrical room','room',-1,-32,18.6944,26.4167*.3048,5.6,'air');
pumps('ARCY','ARCY recycle pump',4,-21,18,'recycle');
pumps('NRCY','NRCY recycle pump',4,-11,20,'recycle');
pumps('RAS','Return activated sludge pump',4,8,19,'recycle');
add('RAS-S','RAS splitter box','basin',-2,17,4,3,2.4,'recycle');
add('SLUDGE','Sludge holding tank','round',7,33,13,13,4.2,'sludge');
pumps('SLB','Sludge aeration blower',3,1,24,'air');
add('DEWATER','Sludge dewatering / cake handling','building',21,33,9,7,3.1,'sludge','Schematic equipment enclosure and cake discharge area.');
pumps('PER','Permeate pump',4,34,0,'treated');
pumps('CIP','Clean-in-place pump',2,24,-19,'chemical');
for(let i=0;i<2;i++) add('CT-'+(i+1),'Chlorine contact tank '+(i+1),'baffle',49,(i-0.5)*7,15,7,4.4,'treated');
add('REJECT','Reject storage pond','basin',49,-18,13,9,2.1,'inlet');
pumps('EFF','Effluent transfer pump',4,60,3,'treated');
pumps('PW','Plant water pump',2,51,14,'treated');
add('PW-S','Plant water system','terminal',49,20,3.4,2.8,1.1,'treated');
pumps('DIW','Deep injection well feed pump',4,59,29,'treated');
for(let i=0;i<2;i++) add('RW-'+(i+1),'Reclaimed storage '+(i+1),'round',64,12+i*10,8.3,8.3,4.1,'treated','The tanks display the shared storage level of the active simulation mode.');
add('REUSE','Water reuse system','terminal',75,13,3,3,1.1,'treated','The manual scenario assigns the 3.1 MGD outlet reference to reuse.');
add('WELL','Deep injection wellhead','well',73,29,5,5,2.1,'treated','10 MGD reported maximum. Below-grade construction and depth are unspecified.');
for(let i=0;i<2;i++){
  const x=-48+i*21;
  add('OC-'+(i+1),'Odor control system '+(i+1),'tower',x,-19,3.3,3.3,5,'odor');
  add('NUT-'+(i+1),'Nutrient tank '+(i+1),'tower',x+3,-22,1.7,1.7,2,'odor');
  pumps('OCB'+(i+1),'Odor extraction blower '+(i+1),1,x-4,-19,'odor');
}
[['HYPO','Sodium hypochlorite',36,-21],['CIT','Citric acid',29,-21],['CARB','Supplemental carbon',9,-20],['ALUM','Alum',-2,26]].forEach(([id,n,x,z])=>add(id,n,'tower',x,z,2,2,2.6,'chemical'));

const tankKeys = {
  LIFT: 'lift', 'CS-1': 'coarse', 'CS-2': 'coarse', 'CS-3': 'coarse', GRIT: 'grit',
  'FS-1': 'fine', 'FS-2': 'fine', 'EQ-1': 'eq1', 'EQ-2': 'eq2',
  'RW-1': 'outlet', 'RW-2': 'outlet',
};
const stageKeys = {AN: 'ana', PA: 'pre', AE: 'aero', PO: 'post'};
lanes.forEach((_, i) => {
  const train = i + 1;
  zones.forEach(([id]) => { tankKeys[`BNR${train}-${id}`] = stageKeys[id] + train; });
  tankKeys[`MBR-${train}`] = 'mbr' + train;
});

export const assets = equipment.map(asset => ({...asset, tankKey: tankKeys[asset.id]}));
export const assetsById = Object.fromEntries(assets.map(asset => [asset.id, asset]));

export const routes = [];
function pipe(system, manualRate, twinRate, h, points) {
  routes.push({
    id: routes.length,
    system,
    manualRate,
    twinRate,
    points: points.map(([x,z,y=h]) => [x,y,z]),
  });
}

pipe('inlet','admitted','inlet',1.8,[[-76,0],[-65,0]]);
pipe('inlet','admitted','lift_pumps',1.8,[[-65,0],[-55,0]]);
pipe('inlet','admitted','coarse_grit',1.8,[[-55,0],[-45,0]]);
pipe('inlet','direct','grit_fine',1.8,[[-45,0],[-35,0]]);
pipe('inlet',null,null,1.5,[[-65,-16],[-73,-16]]);
pipe('inlet',null,null,1.6,[[-55,0],[-55,-7],[-38,-7],[-38,0]]);
[-60,-37].forEach((x, i) => {
  pipe('inlet','eqIn','eq_feed'+(i+1),2.1,[[-45,0],[-45,16],[x,16],[x,25]]);
  pipe('inlet','eqOut','eq_return'+(i+1),1.3,[[x,25],[x,12],[-31,12],[-31,0],[-35,0]]);
});
pipe('process','process',lanes.map((_,i)=>'feed'+(i+1)),5.4,[[-35,0,1.8],[-26,0,1.8],[-26,0]]);
lanes.forEach((z,i)=>{
  const train = i + 1;
  pipe('process','process','feed'+train,5.45,[[-26,0],[-26,z],[-20,z]]);
  pipe('process','process','ana_pre'+train,5.45,[[-20,z],[-11,z]]);
  pipe('process','process','pre_aero'+train,5.45,[[-11,z],[-1,z]]);
  pipe('process','process','aero_post'+train,5.45,[[-1,z],[9,z]]);
  pipe('process','process','post_mem'+train,5.45,[[9,z],[14,z],[27,z]]);
  pipe('treated','process','permeate'+train,5.9,[[27,z],[33,z],[33,z,1.1],[33,0,1.1],[40,0,1.1]]);
  pipe('air',null,'air_scour',7.5,[[17,z-2.35],[24,z-2.35],[24,z-1]]);
  pipe('recycle',null,'ras'+train,2,[[28,z],[30,z],[30,19],[8,19],[-2,19],[-2,17],[-2,z]]);
  pipe('recycle',null,'arcy'+train,2.2,[[26,z],[26,18],[-21,18],[-21,z]]);
  pipe('recycle',null,'nrcy'+train,2.55,[[-1,z],[-1,20],[-11,20],[-11,z]]);
});
pipe('sludge',null,lanes.map((_,i)=>'waste'+(i+1)),1.65,[[6,19],[6,33]]);
pipe('sludge',null,null,1.65,[[6,33],[20,33]]);
pipe('air',null,'air_scour',7.5,[[-1,-25],[-1,-17],[17,-17],[17,9]]);
pipe('air',null,'aeration',7.2,[[-1,-25],[-1,11]]);
pipe('air',null,null,3.2,[[-1,-29],[-35,-29],[-35,30],[-60,30]]);
pipe('air',null,null,3.2,[[-35,30],[-35,25],[-37,25]]);
pipe('air',null,null,3.2,[[-60,30],[-60,25]]);
pipe('air',null,null,3.3,[[-1,-29],[40,-29],[40,0],[43,0]]);
pipe('air',null,null,3.6,[[1,24],[7,24],[7,33]]);
pipe('chemical',null,null,2.6,[[36,-21],[24,-21],[24,-19]]);
pipe('chemical',null,null,2.6,[[29,-21],[29,-19],[24,-19]]);
lanes.forEach(z=>pipe('chemical',null,null,7.8,[[24,-19,2.6],[24,-19],[24,z]]));
pipe('chemical',null,null,2.7,[[36,-21],[40,-21],[40,0]]);
pipe('chemical',null,null,4.9,[[9,-20],[9,-10]]);
pipe('chemical',null,null,1.5,[[-2,26],[6,26],[6,19]]);
pipe('inlet',null,null,1.6,[[55,0],[58,0],[58,-18],[49,-18],[49,-39],[-56,-39],[-56,0]]);
const permeateFlows = lanes.map((_,i)=>'permeate'+(i+1));
[-3.5,3.5].forEach(z=>pipe('treated','process',permeateFlows,2.6,[[40,0,1.1],[40,z,1.1],[43,z],[54,z],[57,z],[57,0]]));
pipe('treated','process',permeateFlows,1.35,[[57,0],[60,0],[60,3],[64,3],[64,12],[64,22]]);
pipe('treated',null,null,1.35,[[57,0],[57,14],[51,14],[49,14],[49,20]]);
pipe('treated',null,null,1.7,[[51,14],[46,14],[46,3.5]]);
pipe('treated','reuse',null,1.5,[[64,12],[70,12],[70,13],[75,13]]);
pipe('treated','injection','treated_out',1.45,[[64,22],[64,27],[59,27],[59,29],[73,29]]);
[-65,-55,-45,-35].forEach(x=>pipe('odor',null,null,3.6,[[x,0],[x,-12],[-52,-12],[-52,-19],[-48,-19]]));
pipe('odor',null,null,3.6,[[-65,-16],[-65,-19],[-52,-19]]);
[-60,-37].forEach(x=>pipe('odor',null,null,3.4,[[x,25],[x,15],[-31,15],[-31,-19],[-27,-19]]));
[-48,-27].forEach(x=>{
  pipe('odor',null,null,1.7,[[x+3,-22],[x,-22],[x,-19]]);
  pipe('treated',null,null,1.1,[[49,20],[49,40],[x+1,40],[x+1,-19],[x,-19]]);
  pipe('odor',null,null,1.1,[[x,-19,5],[x,-19,6.1]]);
});
