import React, {memo, useEffect, useMemo, useRef} from 'react';
import {Canvas, useFrame, useThree} from '@react-three/fiber';
import {Html, OrbitControls} from '@react-three/drei';
import {DoubleSide, Quaternion, Vector3} from 'three';
import {assets, colors, routes} from './plantLayout.js';

const concrete='#b6bdba', trim='#e4e6df', steel='#354e55', dark='#233538';

function Box({at,size,color=concrete,metal=0}) {
  return <mesh position={at} castShadow receiveShadow>
    <boxGeometry args={size}/><meshStandardMaterial color={color} metalness={metal} roughness={0.72}/>
  </mesh>;
}
function Cylinder({at,r,h,color,rotation,open=false}) {
  return <mesh position={at} rotation={rotation} castShadow receiveShadow>
    <cylinderGeometry args={[r,r,h,48,1,open]}/>
    <meshStandardMaterial color={color} side={DoubleSide} roughness={0.62}/>
  </mesh>;
}
function Bar({a,b,r=0.055,color=steel}) {
  const {mid, q, length} = useMemo(()=>{
    const start=new Vector3(...a), end=new Vector3(...b), axis=end.clone().sub(start);
    const length=axis.length();
    const mid=start.clone().lerp(end,0.5);
    return {mid,length,q:new Quaternion().setFromUnitVectors(new Vector3(0,1,0),axis.normalize())};
  },[a,b]);
  return <mesh position={mid} quaternion={q}><cylinderGeometry args={[r,r,length,10]}/><meshStandardMaterial color={color}/></mesh>;
}

function Rail({x1,x2,z,y}) {
  const n=Math.ceil((x2-x1)/2.1);
  return <group>
    {[0.55,1.05].map(d=><Bar key={d} a={[x1,y+d,z]} b={[x2,y+d,z]}/>)}
    {Array.from({length:n+1},(_,i)=><Box key={i} at={[x1+(x2-x1)*i/n,y+0.54,z]} size={[0.07,1.08,0.07]} color={steel}/>)}
  </group>;
}
function Pump({a}) {
  const blower=a.system==='air'||a.system==='odor';
  return <>
    <Box at={[0,0.12,0]} size={[1.45,0.24,1.04]} color={concrete}/>
    <Box at={[0,.28,0]} size={[1.28,.12,.8]} color={dark}/>
    <Cylinder at={[-.27,.56,0]} r={.25} h={.61} color={steel} rotation={[0,0,Math.PI/2]}/>
    {[-.46,-.34,-.22,-.1].map(x=><Cylinder key={x} at={[x,.56,0]} r={.275} h={.033} color="#5d767a" rotation={[0,0,Math.PI/2]}/>)}
    <Cylinder at={[.35,.57,0]} r={.32} h={.39} color={colors[a.system]} rotation={[Math.PI/2,0,0]}/>
    <Cylinder at={[.35,.92,0]} r={blower ? .135 : .115} h={.31} color={steel}/>
  </>;
}
function Building({a,roof}) {
  const {w,d,h,id}=a;
  return <>
    <Box at={[0,.18,0]} size={[w,.36,d]} color={trim}/>
    {roof||id!=='BLDG'?<>
      <Box at={[0,h/2,0]} size={[w,h,d]} />
      <Box at={[0,h+.05,0]} size={[w+.28,.2,d+.28]} color={trim}/>
      {[-1,1].map(side=><group key={side}>
        <Box at={[0,h+.33,side*d*.496]} size={[w,.42,.22]}/>
        <Box at={[side*w*.496,h+.33,0]} size={[.22,.42,d]}/>
      </group>)}
      {[-.3,0,.3].map(k=><group key={k}>
        <Box at={[w*k,1.75,d/2+.03]} size={[2.8,3.5,.09]} color={steel}/>
        {Array.from({length:8},(_,j)=><Box key={j} at={[w*k,.3+j*.4,d/2+.085]} size={[2.72,.035,.035]} color="#809096"/>)}
      </group>)}
      {[-.3,.3].map(k=><Box key={k} at={[w*k,h+.36,-d*.21]} size={[1.1,.55,.8]} color={steel}/>)}
    </>:<>
      <Box at={[0,.82,-d/2]} size={[w,1.64,.3]}/>
      <Box at={[0,.82,0]} size={[w,1.64,.3]}/>
      <Box at={[-w/2,.82,0]} size={[.3,1.64,d]}/>
      {Array.from({length:9},(_,i)=><Box key={i} at={[-w*.42+i*w*.1,.91,3.1]} size={[.95,1.52,.72]} color={steel}/>)}
    </>}
  </>;
}
const Asset = memo(function Asset({a,level,selected,onSelect,roof,offline}) {
  const {x,z,w,d,h,type,system,id}=a;
  const color=offline ? '#9a6972' : colors[system];
  const waterY=.21+(h-.33)*(level ?? .74);
  const basin=['screen','basin','membrane','baffle'].includes(type);
  return <group position={[x,0,z]} onClick={e=>{e.stopPropagation();onSelect(a);}} onPointerOver={e=>{e.stopPropagation();document.body.style.cursor='pointer'}} onPointerOut={()=>{document.body.style.cursor='auto'}}>
    {selected&&<mesh rotation={[-Math.PI/2,0,0]} position={[0,.025,0]}><ringGeometry args={[Math.max(w,d)*.47,Math.max(w,d)*.53,48]}/><meshBasicMaterial color="#f2dc6a"/></mesh>}
    {type==='pump'&&<Pump a={a}/>}
    {type==='building'&&<Building a={a} roof={roof}/>}
    {type==='room'&&<Box at={[0,.385,0]} size={[w-.32,.05,d-.32]} color={selected?'#c2d7bd':'#b3c2bc'}/>}
    {type==='round'&&<>
      <Cylinder at={[0,.12,0]} r={w/2} h={.24} color={trim}/>
      <Cylinder at={[0,h/2,0]} r={w/2} h={h} color={concrete} open/>
      {level!==0&&<Cylinder at={[0,waterY-.025,0]} r={w/2-.14} h={.05} color={color}/>}
      <Cylinder at={[0,h,0]} r={w/2+.09} h={.17} color={trim} open/>
      <Box at={[0,h+.05,0]} size={[w,.17,.78]} color={steel}/>
      <Rail x1={-w/2} x2={w/2} z={.39} y={h+.1}/>
    </>}
    {basin&&<>
      <Box at={[0,.16,0]} size={[w,.32,d]} color={trim}/>
      {[-1,1].map(s=><group key={s}>
        <Box at={[s*(w/2-.14),h/2,0]} size={[.28,h,d]}/>
        <Box at={[0,h/2,s*(d/2-.14)]} size={[w,h,.28]}/>
        <Box at={[0,h,s*(d/2-.14)]} size={[w,.15,.36]} color={trim}/>
      </group>)}
      {level!==0&&<Box at={[0,waterY,0]} size={[w-.56,.095,d-.56]} color={color}/>}
      {type==='membrane'&&Array.from({length:6},(_,i)=><group key={i}>
        <Box at={[-5+i*2,waterY+.33,.22]} size={[1.3,1.25,3.65]} color="#354850" metal={.3}/>
        {[-1.3,-.65,0,.65,1.3].map(v=><Box key={v} at={[-5+i*2,waterY+.985,v+.22]} size={[1.18,.07,.19]} color="#8bafb9"/>)}
      </group>)}
      {type==='baffle'&&[-1,0,1].map((v,i)=><Box key={v} at={[i%2?.65:-.65,h*.49,v*1.45]} size={[w-1.8,h*.96,.18]}/>)}
      {type==='screen'&&Array.from({length:7},(_,i)=><Box key={i} at={[.6,h*.75,(i-3)*.28]} size={[.17,h*.8,.075]} color={steel}/>)}
      {id.endsWith('-AE')&&[-2,0,2].map(v=><Bar key={v} a={[-3,waterY+.12,v]} b={[3,waterY+.12,v]} color="#adcbd1" r={.08}/>)}
    </>}
    {['well','terminal','tower'].includes(type)&&<>
      <Box at={[0,.14,0]} size={[w+.45,.28,d+.45]} color={trim}/>
      <Cylinder at={[0,h/2,0]} r={w*.34} h={h} color={color}/>
      <Cylinder at={[0,h,0]} r={w*.36} h={.13} color={steel}/>
      {type==='tower'&&<Cylinder at={[.2,h+.42,0]} r={.11} h={.77} color={steel}/>}
    </>}
    {selected&&<Html position={[0,h+1.35,0]} center zIndexRange={[9,0]} pointerEvents="none"><div className="plant-asset-tag">{id}</div></Html>}
  </group>;
});
const Flow = memo(function Flow({route,rate,playing}) {
  const bead=useRef(), travel=useRef(0);
  const segments=useMemo(()=>route.points.slice(1).map((b,i)=>{
    const a=route.points[i];
    return {a,b,len:new Vector3(...a).distanceTo(new Vector3(...b))};
  }).filter(s=>s.len>0),[route]);
  const length=segments.reduce((s,p)=>s+p.len,0);
  useFrame((_,dt)=>{
    if(!bead.current || !rate) return;
    if(playing) travel.current=(travel.current+dt*(2+Math.min(rate,10)))%length;
    let distance=travel.current;
    for(const {a,b,len} of segments){
      if(distance<=len){
        bead.current.position.set(...a.map((v,i)=>v+(b[i]-v)*distance/len));
        return;
      }
      distance-=len;
    }
  });
  const color=colors[route.system];
  return <group>
    {segments.map(({a,b},i)=><Bar key={i} a={a} b={b} color={color} r={route.manualRate || route.twinRate || route.facilityRate ? .15 : .095}/>)}
    {rate>0&&<mesh ref={bead} position={route.points[0]}><sphereGeometry args={[.28,10,8]}/><meshBasicMaterial color="#ffefae"/></mesh>}
  </group>;
});

function Camera({view}) {
  const control=useRef();
  const {camera,size}=useThree();
  useEffect(()=>{
    camera.zoom=Math.min(1,size.width/(Math.max(1,size.height)*1.55));
    camera.updateProjectionMatrix();
  },[camera,size.width,size.height]);
  useEffect(()=>{
    const {position, target} = views[view.mode];
    camera.position.set(...position);
    control.current.target.set(...target);
    control.current.update();
  },[view,camera]);
  return <OrbitControls ref={control} makeDefault minDistance={10} maxDistance={270} maxPolarAngle={Math.PI*.49} screenSpacePanning/>;
}

const views = {
  iso: {position: [19,99,111], target: [0,0,0]},
  plan: {position: [0,142,.01], target: [0,0,0]},
  process: {position: [28,55,57], target: [3,2,0]},
  facilities: {position: [22,19,1], target: [-1,1,-28]},
};

const signs=[
  [-65,6,0,'Lift station'],[-47,5,1,'Headworks'],[-48,6,26,'Equalization'],
  [-7,10,15,'BNR trains 1–4'],[24,10,15,'Membranes 1–4'],[49,6,2,'Chlorine contact'],
  [-1,8,-28,'Blower / electrical'],[7,6,33,'Sludge holding'],[60,6,17,'Reclaimed storage','RW-1'],[73,4,29,'Injection well','WELL'],[-48,7,-19,'Odor control'],[49,4,-18,'Reject pond'],[80,4,12,'Reuse','REUSE']
];
export default function PlantScene({levels, rates, playing, view, layers, labels, cutaway, selected, onSelect, disabled = []}) {
  return <Canvas shadows dpr={[1,1.6]} camera={{fov:48,near:.15,far:440,position:[89,104,119]}} fallback={<p>WebGL is required to open the model.</p>}>
    <color attach="background" args={['#e1e9e9']}/>
    <fog attach="fog" args={['#e1e9e9',165,360]}/>
    <hemisphereLight args={['#eaf8ff','#747967',2.2]}/>
    <directionalLight position={[-42,85,48]} intensity={2.35} castShadow shadow-mapSize-width={1536} shadow-mapSize-height={1536} shadow-camera-left={-97} shadow-camera-right={97} shadow-camera-top={66} shadow-camera-bottom={-66} shadow-camera-far={220} shadow-normalBias={.08}/>
    <Camera view={view}/>
    <Box at={[0,-.48,0]} size={[161,.85,92]} color="#a2ae99"/>
    <Box at={[0,-.19,0]} size={[151,.24,82]} color="#c4cbc5"/>
    <gridHelper args={[160,40,'#abb5ac','#b6c0b7']} position={[0,-.055,0]} scale={[1,1,.55]}/>
    <Box at={[0,.01,42]} size={[153,.07,4.8]} color="#778482"/>
    <Box at={[0,.015,-42]} size={[153,.07,4.8]} color="#778482"/>
    {Array.from({length:22},(_,i)=><Box key={i} at={[-74+i*7,.06,42]} size={[3,.025,.1]} color="#d4d9cf"/>)}
    <Box at={[4,8.06,14.4]} size={[59,.28,1.45]} color={trim}/>
    <Rail x1={-25} x2={33} z={15.05} y={8.2}/>
    <Box at={[14,8.13,0]} size={[1.2,.25,28]} color={trim}/>
    {Array.from({length:35},(_,i)=><Box key={i} at={[34,i*.23+.17,24-i*.25]} size={[1.7,.135,.36]} color={steel}/>)}
    {[-22,-7,8,24].map(x=><group key={x}><Bar a={[x,8.2,14.75]} b={[x,11.15,14.75]} r={.07}/><Box at={[x,11.15,14.5]} size={[.4,.19,.55]} color={steel}/></group>)}
    {[-26,-16,-6,4,14,24].map(x=><Box key={x} at={[x,3.2,-19.7]} size={[.3,6.4,.3]} color={steel}/>)}
    <Box at={[-1,6.45,-21]} size={[27,.21,4.6]} color={trim}/>
    {routes.filter(r=>layers[r.system]).map(r=><Flow key={r.id} route={r} rate={rates[r.id]} playing={playing}/>)}
    {assets.filter(a=>cutaway || (a.type!=='room' && !a.id.startsWith('PROC-B-'))).map(a=>
      <Asset key={a.id} a={a} level={levels[a.id]} selected={selected===a.id} offline={disabled.includes(a.id)} onSelect={onSelect} roof={!cutaway}/>)}
    {labels&&signs.filter(([, , , , assetId])=>assetId!==selected).map(([x,y,z,name])=><Html key={name} center position={[x,y,z]} zIndexRange={[6,0]} pointerEvents="none"><div className="plant-map-tag">{name}</div></Html>)}
  </Canvas>;
}
