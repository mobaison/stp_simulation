export const plant = Object.freeze({
  designMgd: 7.5, reuseMgd: 3.1, injectionMgd: 10,
  pumpRatingsGpm: [6000, 1500], diameterFt: 66, depthFt: 15,
  inletTss: 5, inletBodRange: [20, 50], inletBod: 35, outletCod: 5, outletTss: 2,
  reportedElectricity: '19.65 kW/hr'
});
export const diameter = plant.diameterFt * 0.3048;
export const depth = plant.depthFt * 0.3048;
// Scenario geometry. The supplied circular tank size has no asset tag.
export const eqCapacity = 2 * Math.PI * (diameter / 2) ** 2 * depth / 3785.411784;
export const storageCapacity = 0.4;
export const defaults = {
  inflow: 5, reuse: 3.1, injection: 3, bod: 35, tss: 5, power: '',
  treatment: true, injectionOnline: true
};
export const initial = () => ({
  hours: 0, eq: eqCapacity * 0.25, storage: storageCapacity * 0.25,
  energy: 0, measuredPowerHours: 0, unmet: 0, excess: 0, residual: 0
});

export function step(state, input, hours) {
  if (!Number.isFinite(hours) || hours <= 0) return state;
  const day = hours / 24;
  const requested = input.inflow * day;
  const feed = Math.min(requested, plant.designMgd * day);
  const buffered = Math.min(requested - feed, eqCapacity - state.eq);
  const eqReturn = Math.min(state.eq, plant.designMgd * day - feed);
  const available = state.storage + (input.treatment ? feed + eqReturn : 0);
  const reuse = Math.min(available, input.reuse * day, plant.reuseMgd * day);
  const injection = input.injectionOnline
    ? Math.min(available - reuse, input.injection * day, plant.injectionMgd * day) : 0;
  const remaining = available - reuse - injection;
  const storage = Math.min(storageCapacity, remaining);
  const excess = remaining - storage;
  const eq = input.treatment ? state.eq + buffered - eqReturn : Math.min(eqCapacity, state.eq + requested);
  const unmet = input.treatment ? requested - feed - buffered : Math.max(0, state.eq + requested - eqCapacity);
  return {
    hours: state.hours + hours, eq, storage, energy: state.energy + Number(input.power) * hours,
    measuredPowerHours: state.measuredPowerHours + (input.power === '' ? 0 : hours),
    unmet: state.unmet + unmet, excess: state.excess + excess,
    residual: requested + state.eq + state.storage - eq - storage - reuse - injection - unmet - excess,
    rates: {inlet: input.inflow, admitted: (requested - unmet) / day,
      direct: input.treatment ? feed / day : 0,
      process: input.treatment ? (feed + eqReturn) / day : 0,
      eqIn: (input.treatment ? buffered : requested - unmet) / day,
      eqOut: input.treatment ? eqReturn / day : 0, reuse: reuse / day, injection: injection / day}
  };
}
