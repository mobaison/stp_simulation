"""Illustrative facility models for interactive plant operation.

Liquid transfers use the process engine's mass ledger. Air, electrical and
chemical rates use separate meters so they cannot be confused with US GPM.
"""
from collections import defaultdict
from dataclasses import dataclass, field
from math import exp, isfinite


@dataclass
class FacilityControls:
    disabled: list[str] = field(default_factory=lambda: ['FS-3'])
    transfer_fraction: float = 0.
    ras_to_aerobic: float = .5
    chlorine_mg_l: float = 2.
    carbon_mg_l: float = 0.
    alum_mg_l: float = 0.
    alkalinity_mg_l: float = 190.
    sludge_gpm: float = 40.
    plant_water_gpm: float = 0.
    reuse_gpm: float = 0.
    injection_gpm: float = 3.1e6 / 1440
    reject_return_gpm: float = 100.
    reject: bool = False
    minimum_residual_mg_l: float = 0.
    cip_train: int = 0
    cip_reagent: str = 'citric'
    refill: bool = False

    def validate(self):
        limits = {
            'transfer_fraction': 1, 'ras_to_aerobic': 1, 'chlorine_mg_l': 30,
            'carbon_mg_l': 500, 'alum_mg_l': 200, 'alkalinity_mg_l': 500,
            'sludge_gpm': 250, 'plant_water_gpm': 500, 'reuse_gpm': 3.1e6 / 1440,
            'injection_gpm': 10e6 / 1440, 'reject_return_gpm': 600,
            'minimum_residual_mg_l': 10,
        }
        for key, maximum in limits.items():
            value = getattr(self, key)
            if not isfinite(value) or not 0 <= value <= maximum:
                raise ValueError(f'Facility {key} must be between 0 and {maximum:g}')
        if self.cip_train not in range(5) or self.cip_reagent not in ('citric', 'hypo'):
            raise ValueError('Invalid cleaning train or reagent')


# Mass is kg of active reagent or COD-equivalent carbon. Concentrations
# are illustrative inputs. These inventories do not represent tank nameplates.
INVENTORY = {'hypo': 160., 'citric': 80., 'carbon': 300., 'alum': 300.,
             'nutrient1': 10., 'nutrient2': 10.}
TRACERS = ('do', 'alkalinity', 'chlorine', 'phosphate')
# EPA Nutrient Control Design Manual (2010), section 4.3.
OXYGEN_PER_N = 4.57
ALKALINITY_PER_N = 7.14
COD_PER_N = 2.86
ALKALINITY_RECOVERY_PER_N = 3.57
GPM = 0.003785411784 / 60
OUTLET_GPM = 3.1e6 / 1440


class Facilities:
    def __init__(self):
        self.stock = INVENTORY.copy()
        self.cleaning_credit = [0.] * 4
        self.tracers = {}
        self.controls = None
        self.rates = {}
        self.power = {}
        self.step_energy = 0.
        self.alerts = []
        self.contact_time = [None, None]
        self.disabled = set()
        self.alarm_flags = set()

    def begin(self, controls, twin):
        self.controls = controls
        self.disabled = set(controls.disabled)
        if not self.tracers:
            self.tracers = {
                key: {'do': 2. * volume / 1000, 'alkalinity': 190. * volume / 1000,
                      'chlorine': 0., 'phosphate': 4. * volume / 1000}
                for key, volume in twin.volume.items()
            }
        if controls.refill:
            self.stock = INVENTORY.copy()
        self.totals = defaultdict(float)
        self.loads = defaultdict(float)
        self.alarm_flags = set()

    def online(self, *ids):
        return 'electricalRoom' not in self.disabled and self.available(*ids)

    def available(self, *ids):
        return not self.disabled.intersection(ids)

    def fraction(self, group, count):
        return sum(self.online(f'{group}-{index}') for index in range(1, count + 1)) / count

    def accept(self, key, volume):
        self.tracers[key]['alkalinity'] += volume * self.controls.alkalinity_mg_l / 1000
        self.tracers[key]['phosphate'] += volume * 4. / 1000

    def advect(self, src, dst, share):
        if not self.tracers:
            return
        for tracer, mass in self.tracers[src].items():
            carried = mass * share
            self.tracers[src][tracer] -= carried
            if dst is not None:
                self.tracers[dst][tracer] += carried

    def concentration(self, twin, key, tracer):
        return 1000 * self.tracers[key][tracer] / twin.volume[key] if twin.volume[key] else 0.

    def dose(self, reagent, request, power):
        used = min(self.stock[reagent], request) if self.online() else 0.
        self.stock[reagent] -= used
        self.totals[reagent + '_kg_h'] += used
        if used:
            self.loads['Chemical feeds'] += power
        if used < request and self.online():
            self.alarm_flags.add(f'{reagent.capitalize()} chemical stock depleted')
        return used

    def pump(self, name, volume, head, efficiency=.7):
        # Electric energy in kWh from actual transferred water volume.
        self.loads[name] += 1000 * 9.81 * volume * head / (efficiency * 3.6e6)

    def air(self, twin, key, rate, dt, meter):
        """A first-order transfer toward an assumed 8 mg/L saturation."""
        oxygen = self.tracers[key]['do']
        saturation = twin.volume[key] * .008
        self.tracers[key]['do'] += (saturation - oxygen) * (1 - exp(-rate * dt / 3600))
        self.totals[meter] += rate * 30 * dt

    def capture(self, twin, stage, through_m3, fraction):
        volume = twin.volume[stage]
        passed = min(1., through_m3 / volume) if volume else 0.
        for field in ('tss', 'bod', 'cod'):
            particulate = twin.mass[stage][field] if field == 'tss' else twin.part[stage][field]
            removed = particulate * passed * fraction
            if field != 'tss':
                twin.part[stage][field] -= removed
            twin.mass[stage][field] -= removed
            twin._export[field] += removed
            self.totals['screenings_kg_h'] += removed if field == 'tss' else 0.

    def biology(self, twin, stage, v, removed):
        tracer = self.tracers[stage]
        if stage.startswith('aero'):
            if v == 'nh4':
                oxygen_mg_l = self.concentration(twin, stage, 'do')
                removed *= oxygen_mg_l / (.5 + oxygen_mg_l)
                removed = min(removed, tracer['do'] / OXYGEN_PER_N,
                              tracer['alkalinity'] / ALKALINITY_PER_N)
                tracer['do'] -= removed * OXYGEN_PER_N
                tracer['alkalinity'] -= removed * ALKALINITY_PER_N
            elif v == 'cod':
                removed = min(removed, tracer['do'])
                tracer['do'] -= removed
        elif v == 'no3':
            # Soluble biodegradable COD is the donor pool in this simplified model.
            cod = max(0., twin.mass[stage]['cod'] - twin.part[stage]['cod'])
            do_factor = .2 / (.2 + self.concentration(twin, stage, 'do'))
            removed = min(removed * do_factor, cod / COD_PER_N)
            demand = removed * COD_PER_N
            twin.mass[stage]['cod'] -= demand
            twin._removed['cod'] += demand
            tracer['alkalinity'] += removed * ALKALINITY_RECOVERY_PER_N
        return removed

    def train(self, twin, train, c, dt, reference):
        settings = self.controls
        mbr, pre, aerobic, anoxic = (f'{key}{train}' for key in ('mbr', 'pre', 'aero', 'post'))
        for key in (pre, anoxic):
            if self.online('CARB'):
                # Dose as COD-equivalent relative to actual water transferred.
                self_rate = twin.level_limited_gpm(key, 750, 1400)
                added = self.dose('carbon', self_rate * GPM * dt * settings.carbon_mg_l / 2000,
                                  .25 * dt / 3600)
                twin.mass[key]['cod'] += added
                twin._input['cod'] += added

        age = settings.cip_train == train
        pump_id = 'CIP-1' if settings.cip_reagent == 'citric' else 'CIP-2'
        reagent_id = 'CIT' if settings.cip_reagent == 'citric' else 'HYPO'
        cleaning = age and self.online(pump_id, reagent_id)
        reagent = self.dose(settings.cip_reagent, 2 * dt / 3600, .45 * dt / 3600) if cleaning else 0.
        if reagent:
            self.cleaning_credit[train - 1] = min(c.fouling, self.cleaning_credit[train - 1] + .175 * reagent)
            self.totals[f'cip{train}_kg_h'] += reagent
            self.totals[f'cip_{settings.cip_reagent}_kg_h'] += reagent
        elif not age:
            self.cleaning_credit[train - 1] = max(0., self.cleaning_credit[train - 1] - .03 * dt / 3600)

        blower_count = self.fraction('PROC-B', 5) if self.online('blowerRoom', 'BLDG') else 0.
        aeration = c.aeration * blower_count if self.available(f'BNR{train}-AE') else 0.
        scour = c.air_scour * self.fraction(f'SC{train}', 2)
        if age or not self.available(f'MBR-{train}'):
            scour = 0.
        for key, rate, meter in ((aerobic, aeration * 16, f'aeration{train}_m3_h'),
                                 (mbr, scour * 4, f'scour{train}_m3_h')):
            self.air(twin, key, rate, dt, meter)
        # Oxygen demand in nonaerated cells, expressed as a calibrated decay proxy.
        for key in (pre, anoxic):
            self.tracers[key]['do'] *= exp(-12 * dt / 3600)
        self.loads['Process blowers'] += (18 * aeration + 12 * scour) * dt / (4 * 3600)
        if aeration == 0:
            self.alarm_flags.add(f'Train {train}: process aeration unavailable')

        if c.recycle_on and self.online(f'NRCY-{train}'):
            self.pump('Recycle pumps', twin.move(aerobic, pre, c.nrcy_ratio * reference, f'nrcy{train}'), 4)
        ras = c.ras_ratio + c.arcy_ratio
        if c.recycle_on and self.online(f'RAS-{train}', 'RAS-S'):
            for prefix, dst, share, enabled in (
                ('ras', aerobic, settings.ras_to_aerobic, True),
                ('arcy', f'ana{train}', 1 - settings.ras_to_aerobic, self.online(f'ARCY-{train}')),
            ):
                if enabled:
                    volume = twin.move(mbr, dst, ras * share * reference, f'{prefix}{train}')
                    twin._flows[f'ras_header{train}'] += volume
                    self.pump('Recycle pumps', volume, 4)
        wasted = twin.move(mbr, 'sludge', c.wasting_ratio * reference, f'waste{train}') if self.online('SLUDGE') else 0.
        self.pump('Sludge pumps', wasted, 5)
        if wasted and self.available('ALUM'):
            alum = self.dose('alum', wasted * settings.alum_mg_l / 1000, .18 * dt / 3600)
            # Precipitation proxy. Rates use a dry active-equivalent reagent basis.
            sludge = self.tracers['sludge']
            captured = min(sludge['phosphate'], .08 * alum)
            sludge['phosphate'] -= captured
            added_solids = .36 * alum + captured
            twin.mass['sludge']['tss'] += added_solids
            twin._input['tss'] += added_solids
        can_filter = c.permeate_on and not age and self.online(f'PER-{train}', f'MBR-{train}')
        return aeration, scour, max(0., c.fouling - self.cleaning_credit[train - 1]), can_filter, wasted

    def auxiliary(self, twin, dt, c):
        if self.online('SLUDGE', 'DEWATER'):
            # A batch split preserves solids and water. Filtrate returns to the
            # headworks, with its dissolved load, before wet cake leaves the model.
            fraction = .90
            available = twin.free_volume('lift') / fraction
            requested = self.controls.sludge_gpm * GPM * dt
            batch = twin.move('sludge', 'dewater', min(requested, available), 'dewater_feed')
            if batch:
                retention = dict.fromkeys(('tss', 'bod', 'cod'), .98)
                twin.move('dewater', 'lift', batch * fraction, 'filtrate_return', retention)
                twin.move('dewater', None, twin.volume['dewater'], 'cake')
                self.pump('Sludge dewatering', batch, 12)

        for basin in ('eq1', 'eq2'):
            rate = 1.5 * self.fraction('PROC-B', 5) if self.online('blowerRoom', 'BLDG', basin.upper().replace('EQ', 'EQ-')) else 0.
            self.air(twin, basin, rate, dt, f'{basin}_air_m3_h')
            self.loads['Process blowers'] += rate * dt / 3600
        sludge_air = 2 * self.fraction('SLB', 3) if self.online('SLUDGE') else 0.
        self.air(twin, 'sludge', sludge_air, dt, 'sludge_air_m3_h')
        self.loads['Sludge blowers'] += 2 * sludge_air * dt / 3600

        for number, sources in enumerate((('lift', 'coarse', 'grit', 'fine', 'transfer'), ('eq1', 'eq2')), 1):
            equipment_on = self.online(f'OC-{number}', f'OCB{number}-1')
            if equipment_on:
                extraction = 950.
                active = sum(twin.volume[key] for key in sources)
                nutrient = self.dose(f'nutrient{number}', .025 * dt / 3600, .1 * dt / 3600) if self.available(f'NUT-{number}') else 0.
                load = active * .003
                removal = .85 if nutrient else .40
                self.totals[f'odor{number}_m3_h'] += extraction * dt
                self.totals[f'odor{number}_residual_index'] += load * (1 - removal) * dt
                self.loads['Odor extraction'] += 1.8 * dt / 3600
            else:
                self.alarm_flags.add(f'Odor extraction {number} unavailable')

    def water_route(self, twin, dt, inflow):
        s = self.controls
        # Bring legacy prefilled storage through the contact train before use.
        incoming = min(twin.volume['outlet'], OUTLET_GPM * GPM * dt)
        for number in (1, 2):
            contact = f'contact{number}'
            if self.available(f'CT-{number}'):
                inflow[number - 1] += twin.move('outlet', contact, incoming / 2, f'contact_prime{number}')
            if self.online(f'CT-{number}', 'HYPO'):
                added = self.dose('hypo', inflow[number - 1] * s.chlorine_mg_l / 1000,
                                  .18 * dt / 3600)
                self.tracers[contact]['chlorine'] += added
            # The contact tank has a lumped residual demand and no pathogen model.
            self.tracers[contact]['chlorine'] *= exp(-1.2 * dt / 3600)
            air_rate = (1.2 * self.fraction('PROC-B', 5)
                        if self.online('blowerRoom', 'BLDG', f'CT-{number}') else 0.)
            self.air(twin, contact, air_rate, dt, f'contact{number}_air_m3_h')
            self.loads['Process blowers'] += air_rate * dt / 3600
            rate = twin.level_limited_gpm(contact, OUTLET_GPM / 2, OUTLET_GPM / 2)
            rate *= self.fraction('EFF', 4) if self.online(f'CT-{number}') else 0.
            residual = self.concentration(twin, contact, 'chlorine')
            reject = s.reject or residual < s.minimum_residual_mg_l
            if reject:
                dst = 'reject'
                enabled = self.available('REJECT')
                self.alarm_flags.add('Contact water routed to reject storage')
            else:
                dst = f'reclaimed{number}'
                enabled = self.available(f'RW-{number}')
            self.contact_time[number - 1] = twin.volume[contact] / (rate * GPM * 60) if rate else None
            if enabled:
                volume = twin.move(contact, dst, rate * GPM * dt,
                                   f'contact_reject{number}' if reject else f'contact_release{number}')
                self.pump('Effluent pumps', volume, 7)
        if self.online('REJECT'):
            returned = twin.move('reject', 'lift', s.reject_return_gpm * GPM * dt, 'reject_return')
            self.pump('Reject return', returned, 6)

        remaining = OUTLET_GPM * GPM * dt
        for name, gpm, head in (
            ('plant_water', s.plant_water_gpm * self.fraction('PW', 2) if self.online('PW-S') else 0., 20),
            ('reuse', s.reuse_gpm if self.online('REUSE') else 0., 21),
            ('injection', s.injection_gpm * self.fraction('DIW', 4) if self.online('WELL') else 0., 30),
        ):
            request = min(remaining, gpm * GPM * dt)
            sent = 0.
            sources = [f'reclaimed{i}' for i in (1, 2) if self.available(f'RW-{i}')]
            storage = sum(twin.volume[key] for key in sources)
            for key in sources:
                if storage:
                    sent += twin.move(key, None, request * twin.volume[key] / storage, 'treated_out')
            twin._flows[name] += sent
            remaining = max(0., remaining - sent)
            if name == 'plant_water':
                for group in (1, 2):
                    if self.online(f'OC-{group}', f'OCB{group}-1'):
                        twin._flows[f'odor_water{group}'] += .1 * sent
            self.pump({'plant_water': 'Plant water', 'reuse': 'Water reuse',
                       'injection': 'Well feed'}[name], sent, head)

    def finish(self, dt):
        self.rates = {
            key: round(total / dt * (3600 if key.endswith('_kg_h') else 1), 5)
            for key, total in self.totals.items()
        }
        self.power = {key: round(kwh * 3600 / dt, 4) for key, kwh in self.loads.items()}
        self.step_energy = sum(self.loads.values())
        self.alerts = sorted(self.alarm_flags)
        if not self.online():
            self.alerts.insert(0, 'Electrical supply offline')

    def snapshot(self, twin):
        if self.controls is None:
            return None
        return {
            'disabled': sorted(self.disabled),
            'service_rates': self.rates,
            'power_kw': self.power,
            'step_energy_kwh': round(self.step_energy, 5),
            'total_kw': round(sum(self.power.values()), 3),
            'chemical_stock_kg': {key: round(value, 3) for key, value in self.stock.items()},
            'effective_fouling_reduction': [round(value, 4) for value in self.cleaning_credit],
            'contact_time_min': self.contact_time,
            'water_quality': {
                key: {tracer: round(self.concentration(twin, key, tracer), 3) for tracer in TRACERS}
                for key in self.tracers if twin.volume[key] > 0.
            },
        }
