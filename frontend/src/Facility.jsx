import React from 'react';
import { Billboard, Text } from '@react-three/drei';

export const INJECTION_WELL_POSITION = [30, -2.9];
export const DRAWING_ROOMS = [
  { key: 'blowerRoom', name: 'Blower room', number: '022-101', detail: '5 equipment footprints' },
  { key: 'electricalRoom', name: 'Electrical room', number: '022-102', detail: 'Electrical lineup' },
];

const CONCRETE = '#aeb9bc';
const STEEL = '#637f93';
const FLOOR = '#637982';
// Architectural dimensions use one scale within this schematic scene.
const FEET = 0.125;
const BUILDING_WIDTH = (61 + 4 / 12) * FEET;
const BUILDING_DEPTH = 50 * FEET;
const BLOWER_DEPTH = (23 + 7 / 12) * FEET;
const TANK_WALL_RISE = (39.03 - 12.64) * FEET;

function Solid({ position, size, color = CONCRETE }) {
  return <mesh position={position}>
    <boxGeometry args={size}/>
    <meshStandardMaterial color={color} roughness={0.76}/>
  </mesh>;
}

function Tube({ position, radius, length, color = STEEL, rotation }) {
  return <mesh position={position} rotation={rotation}>
    <cylinderGeometry args={[radius, radius, length, 16]}/>
    <meshStandardMaterial color={color} metalness={0.38} roughness={0.48}/>
  </mesh>;
}

function SceneLabel({ position, children, color = '#e3f3ff', size = 0.33 }) {
  return <Billboard position={position}>
    <Text font="/fonts/DejaVuSans.ttf" fontSize={size} color={color}
      textAlign="center" outlineWidth={0.02} outlineColor="#10253e">{children}</Text>
  </Billboard>;
}

export function InjectionWell({ selected, onSelect, showTags, capacity }) {
  const [x, z] = INJECTION_WELL_POSITION;
  const accent = selected ? '#b1fff2' : '#4fe2c1';
  return <group position={[x, 0, z]} onClick={event => { event.stopPropagation(); onSelect('injectionWell'); }}>
    <Solid position={[0, 0.04, 0]} size={[2.8, 0.24, 2.6]} color={selected ? '#8aaaae' : CONCRETE}/>
    <Tube position={[0, 0.42, 0]} radius={0.64} length={0.54} color="#405e72"/>
    <Tube position={[0, 0.93, 0]} radius={0.28} length={0.65}/>
    <Tube position={[0, 1.13, 0]} radius={0.36} length={0.15} color={accent}/>
    <Tube position={[-0.62, 0.95, 0]} radius={0.12} length={1.24} color={accent} rotation={[0, 0, Math.PI / 2]}/>
    <Tube position={[0, 1.42, 0]} radius={0.13} length={0.44}/>
    <Tube position={[0, 1.68, 0]} radius={0.25} length={0.11} color={accent}/>
    {showTags && <SceneLabel position={[0, 2.48, 0]} color={accent} size={0.48}>{`INJECTION WELL\n${capacity} MGD MAX`}</SceneLabel>}
  </group>;
}

function Blower({ x, z }) {
  return <group position={[x, 0, z]}>
    <Solid position={[0, 0.13, 0]} size={[0.7, 0.16, 1.46]} color="#b2bcb8"/>
    <Solid position={[0, 0.39, -0.26]} size={[0.53, 0.42, 0.54]} color="#315065"/>
    <Tube position={[0, 0.43, 0.31]} radius={0.22} length={0.52} color="#5994a8" rotation={[Math.PI / 2, 0, 0]}/>
    <Tube position={[0.23, 0.59, 0.31]} radius={0.075} length={0.46} color="#9cb7c0"/>
  </group>;
}

function MechanicalBuilding({ selected, onSelect, showTags, cutaway }) {
  const width = BUILDING_WIDTH;
  const depth = BUILDING_DEPTH;
  const wallHeight = 1.9;
  const roomDivider = depth / 2 - BLOWER_DEPTH;
  const blowerCenter = (depth / 2 + roomDivider) / 2;
  const electricalCenter = (-depth / 2 + roomDivider) / 2;
  const wall = cutaway ? 0.36 : wallHeight;
  // Three door bays on the blower-room facade, from the pictured plan.
  const bays = [[14 + 8 / 12, 12], [30, 10], [43 + 4 / 12, 12]]
    .map(([start, span]) => [start * FEET - width / 2, span * FEET]);
  const facadeEdges = [-width / 2, ...bays.flatMap(([start, span]) => [start, start + span]), width / 2];
  const chooseRoom = key => event => { event.stopPropagation(); onSelect(key); };
  const finish = key => selected === key ? '#789ca7' : FLOOR;

  return <group position={[9.3, 0, -16]}>
    <group onClick={chooseRoom('blowerRoom')}>
      <Solid position={[0, 0.06, blowerCenter]} size={[width, 0.12, BLOWER_DEPTH]} color={finish('blowerRoom')}/>
      {Array.from({ length: 5 }, (_, i) => <Blower key={i} x={(i - 2) * 1.17 + 0.42} z={blowerCenter - 0.13}/>)}
      <Solid position={[-3.18, 0.4, blowerCenter - 0.1]} size={[0.48, 0.66, 0.95]} color={STEEL}/>
      {facadeEdges.filter((_, i) => i % 2 === 0).map((start, i) => {
        const end = facadeEdges[i * 2 + 1];
        return <Solid key={start} position={[(start + end) / 2, wall / 2, depth / 2]}
          size={[end - start, wall, 0.16]}/>;
      })}
      {bays.map(([start, span]) => <group key={start} position={[start + span / 2, 0, depth / 2]}>
        <Solid position={[0, 0.77, 0]} size={[span, 1.38, 0.13]} color="#426176"/>
        {Array.from({ length: 9 }, (_, i) => <Solid key={i} position={[0, 0.16 + i * 0.15, 0.07]}
          size={[span - 0.08, 0.02, 0.02]} color="#647f8e"/>)}
        <Solid position={[0, 1.51, 0.09]} size={[span + 0.12, 0.15, 0.19]} color={STEEL}/>
      </group>)}
      {!cutaway && <>
        <Solid position={[0, 1.71, depth / 2]} size={[width, 0.38, 0.16]}/>
        <Solid position={[0, wallHeight, blowerCenter]} size={[width + 0.18, 0.18, BLOWER_DEPTH + 0.12]} />
      </>}
      {showTags && <SceneLabel position={[0, 2.66, blowerCenter + 0.36]}>{'BLOWER ROOM · 022-101'}</SceneLabel>}
    </group>
    <group onClick={chooseRoom('electricalRoom')}>
      <Solid position={[0, 0.06, electricalCenter]} size={[width, 0.12, depth - BLOWER_DEPTH]} color={finish('electricalRoom')}/>
      {Array.from({ length: 8 }, (_, i) => <Solid key={i} position={[(i - 3.5) * 0.77, 0.61, electricalCenter - 0.67]}
        size={[0.72, 1, 0.45]} color={i % 2 ? '#a2b2b9' : '#849eaa'}/>)}
      <Solid position={[0, wall / 2, -depth / 2]} size={[width, wall, 0.16]}/>
      {!cutaway && <Solid position={[0, wallHeight, electricalCenter]} size={[width + 0.18, 0.18, depth - BLOWER_DEPTH + 0.12]}/>}
      {showTags && <SceneLabel position={[0, 3.17, electricalCenter]}>{'ELECTRICAL ROOM · 022-102'}</SceneLabel>}
    </group>
    <Solid position={[0, wall / 2, roomDivider]} size={[width, wall, 0.15]}/>
    {[-1, 1].map(side => <group key={side} position={[side * width / 2, 0, 0]}>
      <Solid position={[0, wall / 2, 0]} size={[0.16, wall, depth]}/>
      <Solid position={[side * 0.09, 0.59, blowerCenter]} size={[0.055, 1.08, 0.48]} color="#536f7e"/>
    </group>)}
    <Tube position={[0, 1.65, -depth / 2 - 0.26]} radius={0.15} length={width - 0.8} rotation={[0, 0, Math.PI / 2]}/>
  </group>;
}

function ProcessAccess() {
  const rise = TANK_WALL_RISE;
  const deckLength = 18.4;
  const steps = 15;
  const run = 3.5;
  const stairAngle = Math.atan2(rise, run);
  return <group position={[10.72, 0, 0]}>
    <Solid position={[0, rise - 0.08, 0]} size={[0.92, 0.16, deckLength]} color={STEEL}/>
    {[-0.42, 0.42].map(x => <group key={x}>
      {[0.26, 0.51].map(y => <Solid key={y} position={[x, rise + y, 0]} size={[0.05, 0.05, deckLength]} color="#d0d6d3"/>)}
      {Array.from({ length: 13 }, (_, i) => <Solid key={i} position={[x, rise + 0.25, (i - 6) * 1.51]}
        size={[0.055, 0.52, 0.055]} color="#b8c3c7"/>)}
      <group position={[x, rise / 2 + 0.46, -deckLength / 2 - run / 2]} rotation={[-stairAngle, 0, 0]}>
        <Solid position={[0, 0, 0]} size={[0.055, 0.055, Math.hypot(rise, run)]} color="#d0d6d3"/>
      </group>
      {[0, 5, 10, 14].map(i => <Solid key={i} position={[x, rise * (i + 1) / steps + 0.25, -deckLength / 2 - run + run * (i + 0.5) / steps]}
        size={[0.055, 0.55, 0.055]} color="#b8c3c7"/>)}
    </group>)}
    {Array.from({ length: steps }, (_, i) => <Solid key={i}
      position={[0, rise * (i + 1) / steps - 0.05, -deckLength / 2 - run + run * (i + 0.5) / steps]}
      size={[0.91, 0.1, run / steps + 0.03]} color={STEEL}/>)}
    {[-8.7, -2.9, 2.9, 8.7].map(z => <Solid key={z} position={[0, rise / 2, z]} size={[0.17, rise, 0.17]} color={STEEL}/>)}
    {[-8.8, -3, 3, 8.8].map(z => <group key={z} position={[0.42, rise, z]}>
      <Tube position={[0, 0.85, 0]} radius={0.038} length={1.7}/>
      <Solid position={[0, 1.7, 0.12]} size={[0.21, 0.13, 0.28]} color="#ecdfaf"/>
    </group>)}
  </group>;
}

function ProcessCanopy() {
  return <group position={[17, 0, -15.3]}>
    <Solid position={[0, 0.075, 0]} size={[5.8, 0.15, 3.8]}/>
    <Solid position={[0, 2.34, 0]} size={[6.1, 0.16, 4.05]} color="#9eacb1"/>
    {[-2.68, 0, 2.68].flatMap(x => [-1.63, 1.63].map(z =>
      <Solid key={x + ':' + z} position={[x, 1.2, z]} size={[0.16, 2.3, 0.16]} color={STEEL}/>))}
  </group>;
}

export function ProcessFacilities(props) {
  return <>
    <MechanicalBuilding {...props}/>
    <ProcessAccess/>
    <ProcessCanopy/>
  </>;
}
