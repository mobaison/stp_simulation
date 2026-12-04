import unittest
from dataclasses import replace

from engine import Controls, Twin
from facilities import FacilityControls


class FacilityTests(unittest.TestCase):
    def assert_balanced(self, snapshot):
        self.assertAlmostEqual(snapshot['mass_balance_m3'], 0., places=7)
        for residual in snapshot['quality_balance_kg'].values():
            self.assertAlmostEqual(residual, 0., places=7)

    def test_assets_exchange_water_and_solids_with_the_twin(self):
        twin = Twin()
        controls = Controls(facility=FacilityControls(
            transfer_fraction=.05, plant_water_gpm=70., reuse_gpm=200.,
            carbon_mg_l=18., alum_mg_l=10.,
        ))
        for _ in range(30):
            state = twin.step(controls)
            self.assert_balanced(state)
        flows = state['flows_gpm']
        for key in ('venice_out', 'cake', 'filtrate_return', 'plant_water', 'reuse', 'injection'):
            self.assertGreater(flows[key], 0., key)
        self.assertAlmostEqual(flows['treated_out'], flows['plant_water'] + flows['reuse'] + flows['injection'], delta=.02)
        meters = state['facility']
        for chemical in ('hypo', 'carbon', 'alum'):
            self.assertGreater(meters['service_rates'][chemical + '_kg_h'], 0.)
        self.assertGreater(meters['total_kw'], 0.)
        self.assertGreater(meters['water_quality']['aero1']['do'], 0.)

    def test_electrical_loss_and_return(self):
        twin = Twin()
        controls = Controls(facility=FacilityControls(disabled=['electricalRoom']))
        state = twin.step(controls)
        for key in ('lift_pumps', 'permeate1', 'injection', 'dewater_feed', 'ras1'):
            self.assertEqual(state['flows_gpm'].get(key, 0.), 0., key)
        self.assertEqual(state['facility']['total_kw'], 0.)
        self.assertIn('Electrical supply offline', state['alerts'])
        self.assert_balanced(state)
        healthy = twin.step(replace(controls, facility=FacilityControls()))
        self.assertGreater(healthy['flows_gpm']['lift_pumps'], 0)
        self.assertGreater(healthy['facility']['total_kw'], 0)

    def test_splitter_cip_and_reject_change_live_routes(self):
        twin = Twin()
        state = twin.step(Controls(facility=FacilityControls(
            cip_train=2, ras_to_aerobic=1., reject=True, chlorine_mg_l=0.,
        )))
        flows = state['flows_gpm']
        self.assertGreater(flows['ras1'], 0.)
        self.assertEqual(flows.get('arcy1', 0.), 0.)
        self.assertEqual(flows.get('permeate2', 0.), 0.)
        self.assertGreater(flows['permeate1'], 0.)
        self.assertGreater(flows['contact_reject1'], 0.)
        self.assertEqual(flows.get('contact_release1', 0.), 0.)
        self.assertGreater(state['facility']['service_rates']['cip2_kg_h'], 0.)
        self.assert_balanced(state)
