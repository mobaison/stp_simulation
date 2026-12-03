import assert from 'node:assert/strict';
import {test} from 'node:test';
import {defaults, eqCapacity, initial, plant, step, storageCapacity} from './hydraulicScenario.js';

test('flows conserve water and obey storage and routing limits',()=>{
  for (const inflow of [0, 1, 5, 7.5, 10, 30]) {
    for (const treatment of [true, false]) {
      for (const injectionOnline of [true, false]) {
        let state = initial();
        for(let i=0;i<400;i++){
          state=step(state,{...defaults,inflow,treatment,injectionOnline,injection:30,reuse:30},0.2);
          assert.ok(Math.abs(state.residual)<1e-10);
          assert.ok(state.eq>=0 && state.eq<=eqCapacity+1e-12);
          assert.ok(state.storage>=0 && state.storage<=storageCapacity);
          assert.ok(state.rates.process<=plant.designMgd+1e-10);
          assert.ok(state.rates.reuse<=plant.reuseMgd+1e-10);
          assert.ok(state.rates.injection<=plant.injectionMgd+1e-10);
          if (!injectionOnline) assert.equal(state.rates.injection,0);
          if (!treatment) assert.equal(state.rates.process,0);
        }
      }
    }
  }
});

test('operator-entered power integrates over simulated time',()=>{
  const state=step(initial(),{...defaults,power:20},0.5);
  assert.equal(state.energy,10);
  assert.equal(step(state,defaults,0.5).energy,10);
});

test('full buffers report unaccepted and excess water',()=>{
  const state=step({...initial(),eq:eqCapacity,storage:storageCapacity},{
    ...defaults,inflow:10,reuse:0,injectionOnline:false
  },24);
  assert.ok(Math.abs(state.unmet-2.5)<1e-10);
  assert.ok(Math.abs(state.excess-7.5)<1e-10);
});
