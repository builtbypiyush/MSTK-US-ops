"""Deterministic demo data for the Mstack US Shipment Ops Cockpit.

Everything here is FICTIONAL demo data: company names, people, BL and container numbers, vessels and every
number are invented. Ports and city coordinates are real. Rates come from reference/config.json (sourced there).
Run:  python3 reference/gen.py  -> web/data/seed/db.seed.json

Two phases. Phase 1 draws every random value. Phase 2 injects the seven demo stories with no random draws,
so editing a story never moves a random value (lesson from the FirstClub build).
"""
import json, math, os, random, datetime as dt

SEED = 20261228
R = random.Random(SEED)
HERE = os.path.dirname(os.path.abspath(__file__))
CFG = json.load(open(os.path.join(HERE, 'config.json')))
OUT = os.path.join(HERE, '..', 'web', 'data', 'seed', 'db.seed.json')
LC, LS = CFG['lifecycle'], CFG['laneStd']

AS_OF = dt.date(2026, 12, 28)
NOW = dt.datetime(2026, 12, 28, 12, 0)
START = dt.date(2026, 8, 31)
D = dt.date
def T(d, h=0, m=0): return dt.datetime(d.year, d.month, d.day) + dt.timedelta(hours=h, minutes=m)
def iso(x):
    if x is None: return None
    return x.strftime('%Y-%m-%dT%H:%M') if isinstance(x, dt.datetime) else x.isoformat()
def act(x):
    """Actuals exist only up to now."""
    if x is None: return None
    if isinstance(x, dt.datetime): return x if x <= NOW else None
    return x if x <= AS_OF else None
def add(d, n): return d + dt.timedelta(days=n)
def addh(t, h): return t + dt.timedelta(hours=h)
def at_hour(d, hf): return T(d) + dt.timedelta(minutes=round(hf * 60))

# ---------------------------------------------------------------- places (real coordinates, fictional operators)
SITES = [
    # id, kind, name, city, region/country, code, lat, lng, vendor
    ('INNSA', 'origin_port', 'Nhava Sheva (JNPT)', 'Nhava Sheva', 'IN', 'INNSA', 18.950, 72.950, None),
    ('INMUN', 'origin_port', 'Mundra', 'Mundra', 'IN', 'INMUN', 22.739, 69.704, None),
    ('CNSHA', 'origin_port', 'Shanghai (Yangshan)', 'Shanghai', 'CN', 'CNSHA', 30.626, 122.065, None),
    ('KRPUS', 'origin_port', 'Busan', 'Busan', 'KR', 'KRPUS', 35.104, 129.040, None),
    ('AEJEA', 'origin_port', 'Jebel Ali', 'Jebel Ali', 'AE', 'AEJEA', 25.011, 55.061, None),
    ('OMSLL', 'origin_port', 'Salalah', 'Salalah', 'OM', 'OMSLL', 16.940, 54.000, None),
    ('USHOU', 'us_port', 'Port Houston (Barbours Cut / Bayport)', 'Houston', 'TX', 'USHOU', 29.680, -95.000, None),
    ('USORF', 'us_port', 'Port of Virginia (Norfolk)', 'Norfolk', 'VA', 'USORF', 36.900, -76.330, None),
    ('USEWR', 'us_port', 'Port Newark', 'Newark', 'NJ', 'USEWR', 40.680, -74.150, None),
    ('USSAV', 'us_port', 'Port of Savannah', 'Savannah', 'GA', 'USSAV', 32.120, -81.140, None),
    ('USLAX', 'us_port', 'Port of Los Angeles', 'Los Angeles', 'CA', 'USLAX', 33.740, -118.260, None),
    ('W-HOU', '3pl', 'Bayou Chem Logistics, Houston', 'Houston', 'TX', None, 29.800, -95.300, 'V10'),
    ('W-CHI', '3pl', 'Windy City Chem 3PL, Chicago', 'Chicago', 'IL', None, 41.800, -87.750, 'V11'),
    ('W-STK', '3pl', 'Delta Valley Chem Storage, Stockton', 'Stockton', 'CA', None, 37.950, -121.290, 'V12'),
    ('W-NJ', '3pl', 'Atlantic Seaboard Chem Warehousing, Kearny', 'Kearny', 'NJ', None, 40.770, -74.120, 'V13'),
    ('W-SAV', '3pl', 'Atlantic Seaboard Chem Warehousing, Savannah', 'Garden City', 'GA', None, 32.100, -81.160, 'V13'),
    ('W-ORF', '3pl', 'Atlantic Seaboard Chem Warehousing, Norfolk', 'Norfolk', 'VA', None, 36.850, -76.290, 'V13'),
    ('P01', 'plant', 'Bayport Industrial District', 'Pasadena', 'TX', None, 29.620, -95.060, None),
    ('P02', 'plant', 'Channelview plant zone', 'Channelview', 'TX', None, 29.780, -95.110, None),
    ('P03', 'plant', 'Baytown plant zone', 'Baytown', 'TX', None, 29.750, -94.970, None),
    ('P04', 'plant', 'Deer Park plant zone', 'Deer Park', 'TX', None, 29.700, -95.120, None),
    ('P05', 'plant', 'Midland yard', 'Midland', 'TX', None, 31.997, -102.078, None),
    ('P06', 'plant', 'Odessa yard', 'Odessa', 'TX', None, 31.846, -102.368, None),
    ('P07', 'plant', 'Chicago southeast side', 'Chicago', 'IL', None, 41.700, -87.560, None),
    ('P08', 'plant', 'Elgin plant zone', 'Elgin', 'IL', None, 42.040, -88.290, None),
    ('P09', 'plant', 'Baton Rouge plant zone', 'Baton Rouge', 'LA', None, 30.450, -91.150, None),
    ('P10', 'plant', 'Lake Charles plant zone', 'Lake Charles', 'LA', None, 30.230, -93.220, None),
    ('P11', 'plant', 'Lodi plant zone', 'Lodi', 'CA', None, 38.130, -121.270, None),
    ('P12', 'plant', 'Cleveland plant zone', 'Cleveland', 'OH', None, 41.480, -81.670, None),
    ('P13', 'plant', 'Toledo plant zone', 'Toledo', 'OH', None, 41.650, -83.540, None),
    ('P14', 'plant', 'Edison plant zone', 'Edison', 'NJ', None, 40.520, -74.390, None),
    ('P15', 'plant', 'Dalton plant zone', 'Dalton', 'GA', None, 34.770, -84.970, None),
]
SITE = {s[0]: s for s in SITES}
NODES = {'HOU': ('Ship Channel plants', ['P01', 'P02', 'P03', 'P04']), 'MID': ('Midland', ['P05', 'P06']), 'CHI': ('Chicago', ['P07', 'P08']),
         'BTR': ('Baton Rouge', ['P09', 'P10']), 'STK': ('Stockton', ['P11']), 'CLE': ('Cleveland', ['P12', 'P13']),
         'NJ': ('New Jersey', ['P14']), 'ATL': ('Dalton', ['P15'])}
NODE_CODE = {'HOU': 'PLT', 'ATL': 'DLT'}   # map chip codes: the Houston plants share HOU with the port; ATL is the Dalton node

CUSTOMERS = [  # id, name, node, site, priority, dock open, dock close, contact
    ('C01', 'Bayport Water Solutions', 'HOU', 'P01', 'A', '07:00', '15:00', 'Dana Whitfield'),
    ('C02', 'Channelview Adhesives', 'HOU', 'P02', 'B', '06:00', '14:00', 'Luis Ortega'),
    ('C03', 'Baytown Specialty Blends', 'HOU', 'P03', 'B', '07:00', '16:00', 'Kim Tran'),
    ('C04', 'Deer Park Process Chemicals', 'HOU', 'P04', 'A', '06:00', '18:00', 'Marcus Hale'),
    ('C05', 'Gulf Bend Paints', 'HOU', 'P01', 'C', '08:00', '15:00', 'Rita Moreno'),
    ('C06', 'Pasadena Polymer Works', 'HOU', 'P01', 'B', '07:00', '15:30', 'Ben Carter'),
    ('C07', 'Caprock Oilfield Services', 'MID', 'P05', 'A', '00:00', '23:59', 'Wade Pruitt'),
    ('C08', 'Basin Ridge Energy Services', 'MID', 'P05', 'A', '05:00', '21:00', 'Shelby Grant'),
    ('C09', 'Spraberry Well Chemicals', 'MID', 'P06', 'B', '06:00', '18:00', 'Cody Rhodes'),
    ('C10', 'Wolfcamp Production Supply', 'MID', 'P06', 'B', '06:00', '18:00', 'Tara Nguyen'),
    ('C11', 'Lakeshore Coatings', 'CHI', 'P07', 'A', '07:00', '15:00', 'Greg Novak'),
    ('C12', 'Calumet Ink Works', 'CHI', 'P07', 'B', '07:00', '14:00', 'Anita Kowalski'),
    ('C13', 'Prairie Resins', 'CHI', 'P08', 'B', '06:00', '14:00', 'Joel Lindqvist'),
    ('C14', 'Fox River Adhesives', 'CHI', 'P08', 'C', '08:00', '15:00', 'Megan Doyle'),
    ('C15', 'Gulfline Coatings', 'BTR', 'P09', 'A', '07:00', '15:00', 'Andre Thibodeaux'),
    ('C16', 'Bayou Teche Resins', 'BTR', 'P10', 'B', '07:00', '15:00', 'Claire Fontenot'),
    ('C17', 'Central Valley Coatings', 'STK', 'P11', 'B', '07:00', '15:00', 'Rosa Delgado'),
    ('C18', 'Sierra Agri Blends', 'STK', 'P11', 'C', '06:00', '13:00', 'Tom Barrett'),
    ('C19', 'Cuyahoga Polymers', 'CLE', 'P12', 'B', '07:00', '15:00', 'Pete Sokol'),
    ('C20', 'Maumee Coatings', 'CLE', 'P13', 'C', '07:00', '14:00', 'Lynn Hartman'),
    ('C21', 'Raritan Specialty Chem', 'NJ', 'P14', 'B', '07:00', '15:00', 'Sam Feldman'),
    ('C22', 'Passaic Personal Care', 'NJ', 'P14', 'C', '08:00', '15:00', 'Nadia Rahman'),
    ('C23', 'Dalton Carpet Chemicals', 'ATL', 'P15', 'B', '06:00', '14:00', 'Jake Burnett'),
    ('C24', 'Conasauga Coatings', 'ATL', 'P15', 'C', '07:00', '15:00', 'Holly Pace'),
]
CUST = {c[0]: c for c in CUSTOMERS}
NODE_CUST = {}
for c in CUSTOMERS: NODE_CUST.setdefault(c[2], []).append(c[0])

VENDORS = [  # id, name, type, scac/code, hazmat classes, ports or region, contact
    ('V01', 'Northstar Ocean Line', 'ocean_carrier', 'NSOL', [3, 6.1, 8, 9], 'India, Middle East, US Gulf and East Coast', 'Import desk'),
    ('V02', 'Pacific Crest Line', 'ocean_carrier', 'PCLU', [3, 6.1, 8, 9], 'Transpacific via Panama', 'Customer service'),
    ('V03', 'Atlas Container Line', 'ocean_carrier', 'ACLU', [3, 8, 9], 'India, Middle East to US Gulf', 'Booking desk'),
    ('V04', 'Hanse Box Lines', 'ocean_carrier', 'HBXU', [3, 6.1, 8, 9], 'Asia and India to US', 'Import team'),
    ('V05', 'Konkan Freight Forwarders', 'forwarder', None, [3, 6.1, 8, 9], 'India, UAE, Oman', 'Priya Nair'),
    ('V06', 'Yellow Sea Logistics', 'forwarder', None, [3, 6.1, 8, 9], 'China, Korea', 'Kevin Zhao'),
    ('V07', 'Lone Star Customs Brokerage', 'broker', None, [], 'All US ports', 'Maria Gutierrez'),
    ('V08', 'Ship Channel Hazmat Drayage', 'dray', None, [3, 6.1, 8, 9], 'Port Houston', 'Ray Dominguez'),
    ('V09', 'Seaboard Dray Co', 'dray', None, [3, 6.1, 8, 9], 'Newark, Norfolk, Savannah, Los Angeles', 'Tony Russo'),
    ('V10', 'Bayou Chem Logistics', '3pl', None, [3, 6.1, 8, 9], 'Houston', 'Jen Broussard'),
    ('V11', 'Windy City Chem 3PL', '3pl', None, [3, 8, 9], 'Chicago', 'Dave Mrozek'),
    ('V12', 'Delta Valley Chem Storage', '3pl', None, [3, 8, 9], 'Stockton', 'Lena Park'),
    ('V13', 'Atlantic Seaboard Chem Warehousing', '3pl', None, [3, 6.1, 8, 9], 'Kearny, Savannah, Norfolk', 'Chris Bell'),
    ('V14', 'Lonestar Tank Lines', 'bulk', None, [3, 8, 9], 'Texas, Louisiana, Midwest', 'Dispatch, Bobby Kerr'),
    ('V15', 'Pecos Bulk Transport', 'bulk', None, [3, 8, 9], 'Texas, Permian', 'Dispatch, Alma Reyes'),
    ('V16', 'Red River Hazmat Carriers', 'ftl', None, [3, 6.1, 8, 9], 'Texas, Louisiana, Midwest, West', 'Dispatch, Curtis Webb'),
    ('V17', 'Prairie Hazmat Express', 'ftl', None, [3, 6.1, 8, 9], 'National', 'Dispatch, Erin Holt'),
    ('V18', 'Gulf Arrow Freight', 'ltl', None, [3, 6.1, 8, 9], 'National LTL', 'Billing, Sandra Lee'),
]
VEND = {v[0]: v for v in VENDORS}

PRODUCTS = [  # id, name, UN, class, PG, TSCA cert, HTS, pack, $/kg, origin
    ('PR01', 'AEEA (aminoethylethanolamine)', 'UN2735', '8', 'III', 'positive', '2922.19.9690', 'drum', 2.85, 'INNSA'),
    ('PR02', 'Diethanolamine 85%', None, None, None, 'positive', '2922.14.0000', 'drum', 1.95, 'INNSA'),
    ('PR03', 'Fatty alcohol ethoxylate', None, None, None, 'positive', '3402.42.2000', 'ibc', 1.70, 'INNSA'),
    ('PR04', 'Corrosion inhibitor blend (imidazoline)', 'UN1760', '8', 'III', 'positive', '3824.99.9297', 'ibc', 2.40, 'INNSA'),
    ('PR05', 'Alkyd resin solution', 'UN1866', '3', 'III', 'positive', '3907.50.0000', 'drum', 2.10, 'INMUN'),
    ('PR06', 'Castor oil, cosmetic grade', None, None, None, 'negative', '1515.30.0000', 'ibc', 1.60, 'INMUN'),
    ('PR07', 'MEA triazine 78% (H2S scavenger)', 'UN3267', '8', 'III', 'positive', '2933.69.6050', 'iso', 1.35, 'CNSHA'),
    ('PR08', 'Acetone', 'UN1090', '3', 'II', 'positive', '2914.11.0000', 'drum', 1.05, 'CNSHA'),
    ('PR09', 'Aniline', 'UN1547', '6.1', 'II', 'positive', '2921.41.0000', 'drum', 1.90, 'CNSHA'),
    ('PR10', 'Ethylene glycol monobutyl ether', 'UN2369', '6.1', 'III', 'positive', '2909.43.0000', 'drum', 1.80, 'CNSHA'),
    ('PR11', 'Glacial acetic acid', 'UN2789', '8', 'II', 'positive', '2915.21.0000', 'iso', 0.95, 'CNSHA'),
    ('PR12', 'N-methyl-2-pyrrolidone', None, None, None, 'positive', '2933.79.0800', 'drum', 3.20, 'CNSHA'),
    ('PR13', 'Benzyl alcohol', None, None, None, 'positive', '2906.21.0000', 'drum', 2.60, 'CNSHA'),
    ('PR14', 'Dioctyl maleate', None, None, None, 'positive', '2917.19.7050', 'drum', 2.30, 'KRPUS'),
    ('PR15', 'Polypropylene glycol (PPG 2000)', None, None, None, 'positive', '3907.29.0000', 'iso', 1.75, 'KRPUS'),
    ('PR16', 'Isopropyl alcohol', 'UN1219', '3', 'II', 'positive', '2905.12.0050', 'iso', 1.15, 'KRPUS'),
    ('PR17', 'Xylene', 'UN1307', '3', 'III', 'positive', '2902.44.0000', 'iso', 1.10, 'KRPUS'),
    ('PR18', '2-Ethylhexyl acrylate', None, None, None, 'positive', '2916.12.5050', 'iso', 1.85, 'KRPUS'),
    ('PR19', 'ATMP phosphonate 50%', 'UN3265', '8', 'III', 'positive', '2931.49.0090', 'drum', 1.55, 'AEJEA'),
    ('PR20', 'HEDP 60%', 'UN3265', '8', 'III', 'positive', '2931.49.0090', 'ibc', 1.65, 'AEJEA'),
    ('PR21', 'Monoethanolamine 99%', 'UN2491', '8', 'III', 'positive', '2922.11.0000', 'iso', 1.45, 'OMSLL'),
    ('PR22', 'Triethanolamine 85%', None, None, None, 'positive', '2922.15.1000', 'iso', 1.60, 'OMSLL'),
]
PROD = {p[0]: p for p in PRODUCTS}
PACK_KG = {'drum': 200, 'ibc': 1000, 'iso': 20000}
PER_CONT = {'drum': 80, 'ibc': 18, 'iso': 1}

SHIPPER = {'INNSA': ['Konkan Amines Pvt Ltd', 'Raigad Surfactants Ltd'], 'INMUN': ['Kutch Resins Ltd'],
           'CNSHA': ['Huangpu Fine Chemicals Co', 'Jinshan Solvents Co'], 'KRPUS': ['Hanbit Petrochem Co'],
           'AEJEA': ['Desert Polymers FZE'], 'OMSLL': ['Dhofar Amines LLC']}
FORWARDER = {'INNSA': 'V05', 'INMUN': 'V05', 'AEJEA': 'V05', 'OMSLL': 'V05', 'CNSHA': 'V06', 'KRPUS': 'V06'}
CARRIERS = {'INNSA': (['V01', 'V03', 'V04'], [50, 25, 25]), 'INMUN': (['V01', 'V03'], [60, 40]),
            'CNSHA': (['V02', 'V01', 'V04'], [50, 25, 25]), 'KRPUS': (['V02', 'V04'], [60, 40]),
            'AEJEA': (['V03', 'V01'], [60, 40]), 'OMSLL': (['V01', 'V03'], [60, 40])}
VESSELS = {'V01': ['Northstar Kestrel', 'Northstar Harrier', 'Northstar Osprey', 'Northstar Merlin'],
           'V02': ['Pacific Crest Aurora', 'Pacific Crest Borealis', 'Pacific Crest Cygnus'],
           'V03': ['Atlas Meridian', 'Atlas Equinox', 'Atlas Solstice'],
           'V04': ['Hanse Lubeck', 'Hanse Rostock', 'Hanse Wismar']}

LANES = [  # id, origin, port, node, devan site, products, BL weight, stock order weight, status
    ('L01', 'INNSA', 'USHOU', 'HOU', 'W-HOU', ['PR01', 'PR02', 'PR03', 'PR04'], 10, 40, 'live'),
    ('L02', 'CNSHA', 'USHOU', 'HOU', 'W-HOU', ['PR08', 'PR09', 'PR10', 'PR11', 'PR13'], 9, 32, 'live'),
    ('L03', 'INMUN', 'USHOU', 'HOU', 'W-HOU', ['PR05', 'PR06'], 5, 14, 'live'),
    ('L04', 'CNSHA', 'USHOU', 'MID', 'W-HOU', ['PR07'], 5, 14, 'live'),
    ('L05', 'INNSA', 'USHOU', 'CHI', 'W-HOU', ['PR01', 'PR02'], 4, 8, 'live'),
    ('L06', 'KRPUS', 'USHOU', 'HOU', 'W-HOU', ['PR14', 'PR16', 'PR17', 'PR18'], 4, 12, 'live'),
    ('L07', 'AEJEA', 'USHOU', 'HOU', 'W-HOU', ['PR19', 'PR20'], 2, 4, 'live'),
    ('L08', 'OMSLL', 'USHOU', 'HOU', 'W-HOU', ['PR21', 'PR22'], 3, 8, 'live'),
    ('L09', 'INMUN', 'USHOU', 'BTR', 'W-HOU', ['PR05'], 3, 6, 'live'),
    ('L10', 'KRPUS', 'USHOU', 'CHI', 'W-CHI', ['PR15', 'PR16'], 3, 8, 'live'),
    ('L11', 'INNSA', 'USHOU', 'MID', 'W-HOU', ['PR04'], 3, 8, 'live'),
    ('L12', 'CNSHA', 'USHOU', 'CHI', 'W-HOU', ['PR08', 'PR10', 'PR12'], 2, 8, 'live'),
    ('L13', 'INNSA', 'USORF', 'CLE', 'W-ORF', ['PR01', 'PR03'], 2, 5, 'live'),
    ('L14', 'INNSA', 'USEWR', 'NJ', 'W-NJ', ['PR02', 'PR03'], 3, 6, 'live'),
    ('L15', 'INNSA', 'USSAV', 'ATL', 'W-SAV', ['PR03', 'PR02'], 2, 4, 'live'),
    ('L16', 'CNSHA', 'USLAX', 'STK', 'W-STK', ['PR12', 'PR13', 'PR10'], 3, 6, 'live'),
    ('L17', 'INNSA', 'USHOU', 'STK', 'W-HOU', ['PR01', 'PR03'], 2, 5, 'live'),
    ('L18', 'INMUN', 'USSAV', 'ATL', 'W-SAV', ['PR05', 'PR06'], 0, 0, 'proposed'),
]
LANE = {l[0]: l for l in LANES}
CITY = {'INNSA': 'Nhava Sheva', 'INMUN': 'Mundra', 'CNSHA': 'Shanghai', 'KRPUS': 'Busan', 'AEJEA': 'Jebel Ali', 'OMSLL': 'Salalah',
        'USHOU': 'Houston', 'USORF': 'Norfolk', 'USEWR': 'Newark', 'USSAV': 'Savannah', 'USLAX': 'Los Angeles'}
def lane_name(lid):
    l = LANE[lid]; return f'{CITY[l[1]]} to {CITY[l[2]]} to {NODES[l[3]][0]}'
LAUNCH = {'L18': dict(carrier_free_days=True, hazmat_dray=True, threepl_classes=False, broker_tsca=True,
                      backup_truck=False, standard_set=True, doc_dry_run=False,
                      notes={'threepl_classes': 'Savannah 3PL class 3 storage permit pending',
                             'backup_truck': 'No second hazmat FTL carrier signed for Savannah to Dalton',
                             'doc_dry_run': 'Mock document pack not yet run with the broker'})}

def truck_carriers(mode, node, from_site):
    if mode == 'bulk': return ['V14', 'V15', 'V17']
    if mode == 'LTL': return ['V18', 'V17', 'V16']
    if from_site == 'W-HOU': return ['V16', 'V17', 'V15']
    return ['V17', 'V16', 'V15']

FTL_QUOTE = {'HOU': 650, 'MID': 2100, 'CHI': 4000, 'BTR': 1300, 'STK': 6200, 'CLE': 1500, 'NJ': 600, 'ATL': 1100}
BULK_QUOTE = {'HOU': 900, 'MID': 2300, 'CHI': 4400, 'BTR': 1500, 'STK': 900, 'CLE': 1700, 'NJ': 900, 'ATL': 1300}
LTL_BASE = {'HOU': 260, 'MID': 900, 'CHI': 1150, 'BTR': 520, 'STK': 1700, 'CLE': 700, 'NJ': 300, 'ATL': 600}
def leg_quote(mode, node, from_site, kg, f):
    if from_site in ('W-CHI', 'W-STK', 'W-NJ'): node_q = 'HOU'      # local delivery from an inland or local 3PL
    else: node_q = node
    if mode == 'bulk': q = BULK_QUOTE[node_q]
    elif mode == 'FTL': q = FTL_QUOTE[node_q]
    else: q = LTL_BASE[node_q] * (1 + kg / 2500)
    return round(q * f)

# ---------------------------------------------------------------- tables
bls, conts, holds, docs, orders, legs, tenders, invoices, msgs = [], [], [], [], [], [], [], [], []
DOC_TYPES = ['isf', 'ci_pl', 'coa', 'sds', 'dg_decl', 'tsca_cert', 'hts']
def lognorm(med, s): return med * math.exp(R.gauss(0, s))
def pick(xs, ws): return R.choices(xs, ws)[0]

def plan_dates(bl, c):
    """Planned milestone dates from the booking plan (no random draws)."""
    lid = bl['lane']; st = LS[lid]; ctype = c['type']
    po, etd, eta = bl['_po'], bl['_etd'], bl['_eta']
    det_free = CFG['detention']['tank' if ctype == 'ISO' else 'dry']['freeDays']
    gout = add(eta, LC['customsDays'] + LC['drayDays'])
    at3 = add(gout, st['drayTransit']); dev = add(at3, LC['devanDays'])
    if bl['kind'] == 'direct': deliv = add(dev, LC['pickupDays'] + st['linehaul']); pod = add(deliv, 1)
    else: deliv = dev; pod = dev
    return dict(booked=po, cargo_ready=add(po, LC['originDays']), gate_in=add(etd, -2), sailed=etd, discharged=eta,
                released=add(eta, LC['customsDays']), gate_out=gout, at_3pl=at3, devanned=dev,
                empty_returned=add(gout, det_free), delivered=deliv, pod=pod)

def new_bl(**k):
    b = dict(id=k['id'], lane=k['lane'], carrier=k['carrier'], forwarder=FORWARDER[LANE[k['lane']][1]], broker='V07',
             shipper=k['shipper'], product=k['product'], containers=k['n'], kind=k['kind'], order=None,
             vessel=k['vessel'], voyage=k['voyage'], booked_at=iso(T(k['po'], 10)), etd_planned=iso(k['etd']),
             load_at=iso(k['load_at']), atd=iso(act(k['atd'])), booked_transit=k['booked'], eta_planned=iso(k['eta']),
             eta_current=iso(k['eta_current']), ata=iso(act(k['ata'])), isf_filed_at=iso(act(k['isf'])),
             free_days_bl=k.get('free_days_bl'), _po=k['po'], _etd=k['etd'], _eta=k['eta'], _story=k.get('story'))
    bls.append(b); return b

def new_cont(bl, cid, ctype, ev, dray_vendor, dray_appt=None, story=None):
    """ev: dict step -> datetime actual (may be in the future; filtered by act)."""
    p = PROD[bl['product']]
    units = PER_CONT[p[7]]
    c = dict(id=cid, bl=bl['id'], type=ctype, packing=f'{units} {"drums" if p[7] == "drum" else ("IBCs" if p[7] == "ibc" else "bulk ISO tank")}',
             kg=units * PACK_KG[p[7]] if p[7] != 'iso' else 20000, devan_site=LANE[bl['lane']][4], dray_vendor=dray_vendor,
             dray_appt_at=iso(dray_appt), _ev=ev, _bl=bl, _story=story)
    conts.append(c); return c

def new_doc(bl, typ, received, status='ok', defect=None, defect_at=None, fixed_at=None, fields=None):
    docs.append(dict(id=None, bl=bl['id'], type=typ, received_at=iso(act(received)),
                     status=status if act(received) else 'pending', defect=defect if (defect_at and act(defect_at)) else None,
                     defect_at=iso(act(defect_at)), fixed_at=iso(act(fixed_at)), fields=fields or {}))

def master_fields(pid, typ):
    p = PROD[pid]
    if typ == 'dg_decl': return dict(un=p[2], cls=p[3], pg=p[4])
    if typ == 'tsca_cert': return dict(cert_type=p[5])
    if typ == 'hts': return dict(code=p[6])
    return {}

def new_order(**k):
    o = dict(id=None, customer=k['customer'], product=k['product'], lane=k['lane'], source=k['source'], bl=None,
             qty_kg=k['kg'], value_usd=round(k['kg'] * PROD[k['product']][8], 2), created_at=iso(k['created']),
             promise=iso(k['promise']), _story=k.get('story'), _created=k['created'])
    orders.append(o); return o

def new_leg(o, cont, frm, to, mode, quote, **k):
    l = dict(id=None, order=o, container=cont, from_site=frm, to_site=to, mode=mode, carrier=k.get('carrier'),
             quote_usd=quote, need_pickup=iso(k.get('need_pickup')), pickup_planned_at=iso(k.get('pickup_planned')),
             pickup_at=iso(act(k.get('pickup'))), appt_at=iso(k.get('appt')), appt_confirmed_at=iso(act(k.get('confirmed'))),
             arrived_at=iso(act(k.get('arrived'))), delivered_at=iso(act(k.get('delivered'))), refused=bool(k.get('refused')) and act(k.get('arrived')) is not None,
             pod_at=iso(act(k.get('pod'))), osd=k.get('osd') if act(k.get('delivered')) else None,
             osd_note=k.get('osd_note') if act(k.get('delivered')) else None, claim_usd=k.get('claim') if act(k.get('delivered')) else None,
             _story=k.get('story'))
    legs.append(l); return l

def new_tender(leg, seq, carrier, sent, response, resp_at, offered=None):
    if act(sent) is None: return None
    if resp_at is not None and act(resp_at) is None: response, resp_at = None, None
    t = dict(id=None, leg=leg, seq=seq, carrier=carrier, sent_at=iso(sent), response=response, responded_at=iso(resp_at),
             minutes=round((resp_at - sent).total_seconds() / 60) if resp_at else None, pickup_offered=iso(offered))
    tenders.append(t); return t

def new_invoice(vendor, kind, ref_kind, ref, lane, issued, quote, lines, status, resolved=None, story=None):
    if act(issued) is None: return None
    inv = dict(id=None, vendor=vendor, kind=kind, ref_kind=ref_kind, ref=ref, lane=lane, issued_at=iso(issued),
               quote_usd=round(quote, 2), invoiced_usd=round(sum(x['amount'] for x in lines), 2), lines=lines,
               status=status, resolved_at=iso(act(resolved)), _story=story)
    invoices.append(inv); return inv
def line(code, qty, rate, desc):
    return dict(code=code, qty=qty, rate=rate, amount=round(qty * rate, 2), desc=desc)

# ---------------------------------------------------------------- truck leg simulation (random)
def sim_leg(o, cont, frm, to, mode, node, need_pickup, lh, kg, ready_at, story=None):
    """Random truck leg: tenders, pickup, transit, dock, POD, OS&D. ready_at None = cargo not ready yet."""
    q = leg_quote(mode, node, frm, kg, R.uniform(0.94, 1.06))
    car = truck_carriers(mode, node, frm)
    appt_day = add(need_pickup, lh)
    appt = at_hour(appt_day, R.choice([7, 8, 9, 10, 11, 13]))
    if ready_at is None:
        return new_leg(o, cont, frm, to, mode, q, need_pickup=need_pickup, appt=appt)
    lead = CFG['tender']['bulkLeadDays'] if mode == 'bulk' else 1
    sent = at_hour(add(need_pickup, -lead), R.uniform(8, 16))
    sent = max(sent, ready_at - dt.timedelta(days=lead) if mode == 'bulk' else ready_at)
    final = None; offset = 0; accepted_at = None
    for seq, cid in enumerate(car, 1):
        if sent > NOW: break
        if seq < 3 and R.random() < 0.03:
            new_tender(None, seq, cid, sent, None, None); tenders[-1]['leg'] = '_pending'
            sent = addh(sent, R.uniform(2.2, 4)); continue
        mins = max(4, round(lognorm(40, 0.8)))
        resp = sent + dt.timedelta(minutes=mins)
        rej_p = (0.03 if mode == 'LTL' else 0.15) if seq < 3 else 0.0
        if R.random() < rej_p:
            new_tender(None, seq, cid, sent, 'rejected', resp); tenders[-1]['leg'] = '_pending'
            sent = addh(resp, R.uniform(0.3, 1.5))
            if mode == 'bulk': offset += R.choice([0, 1, 2])
            continue
        offered = add(need_pickup, offset) if mode == 'bulk' else None
        new_tender(None, seq, cid, sent, 'accepted', resp, offered); tenders[-1]['leg'] = '_pending'
        final = cid; accepted_at = resp; break
    pend = [t for t in tenders if t['leg'] == '_pending']
    if final is None:
        l = new_leg(o, cont, frm, to, mode, q, need_pickup=need_pickup, appt=appt)
        for t in pend: t['leg'] = l
        return l
    pu_day = max(add(need_pickup, offset), ready_at.date())
    pu_plan = at_hour(pu_day, R.uniform(7, 15))
    late = R.random() < 0.15
    pu = addh(pu_plan, R.uniform(2.2, 6) if late else R.uniform(-0.5, 1.5))
    extra = (R.choice([0, 0, 1]) if mode == 'LTL' else (1 if R.random() < 0.08 else 0))
    arr_day = add(pu.date(), lh + extra)
    appt = at_hour(add(pu_day, lh), appt.hour + appt.minute / 60)
    arrived = at_hour(arr_day, appt.hour + appt.minute / 60 + R.uniform(-0.8, 0.8)) if arr_day > appt.date() else addh(appt, R.uniform(-0.8, 0.8))
    if arrived < pu: arrived = addh(pu, R.uniform(1.5, 4))
    refused = R.random() < 0.03
    if refused:
        delivered = at_hour(add(arrived.date(), 1), R.uniform(8, 11))
    else:
        wait = R.uniform(2.1, 4.2) if R.random() < 0.35 else R.uniform(0.6, 1.9)
        delivered = addh(arrived, wait)
    r = R.random()
    created = T(o['_created'], 10) if o else ready_at
    conf = R.random()
    confirmed = addh(appt, -R.uniform(50, 100)) if conf < 0.86 else (addh(appt, -R.uniform(6, 40)) if conf < 0.96 else None)
    if confirmed is not None: confirmed = max(confirmed, addh(created, 1))
    pod = addh(delivered, R.uniform(1, 20)) if r < 0.80 else (addh(delivered, R.uniform(25, 72)) if r < 0.975 else None)
    osd_p = 0.025 if mode == 'LTL' else 0.004
    osd = None; note = None; claim = None
    if R.random() < osd_p:
        osd = 'damage'; n = R.choice([1, 2, 3])
        note = f'{n} {"drum" if n == 1 else "drums"} dented on arrival, one weeping at the bung' if mode != 'bulk' else 'Seal broken on the dome lid at delivery'
        claim = round(R.uniform(900, 2600), 2)
    l = new_leg(o, cont, frm, to, mode, q, carrier=final, need_pickup=need_pickup, pickup_planned=pu_plan, pickup=pu,
                appt=appt, confirmed=confirmed, arrived=arrived, delivered=delivered, refused=refused, pod=pod,
                osd=osd, osd_note=note, claim=claim)
    for t in pend: t['leg'] = l
    l['_accepted_at'] = accepted_at
    return l

# ---------------------------------------------------------------- phase 1: random BLs, containers, holds, docs
ETA_FROM, ETA_SPAN = D(2026, 8, 29), 136
n_bl = 0
for lane in LANES:
    lid, origin, port, node, devan, prods, w = lane[0], lane[1], lane[2], lane[3], lane[4], lane[5], lane[6]
    st = LS[lid]
    for k in range(w):
        n_bl += 1
        eta = add(ETA_FROM, R.randint(0, ETA_SPAN))
        booked = 38 if origin == 'AEJEA' else st['ocean']
        etd = add(eta, -booked)
        po = add(etd, -(LC['originDays'] + LC['exportDays']))
        carrier = pick(*CARRIERS[origin])
        prod = R.choice(prods)
        pack = PROD[prod][7]
        n = pick([1, 2], [60, 40]) if pack == 'iso' else pick([1, 2, 3, 4], [12, 32, 33, 23])
        kind = 'direct' if R.random() < 0.35 else 'stock'
        if lid == 'L04': kind = 'stock'      # triazine ships tank to tank from Houston stock; keeps the story week clean, no draw
        cr = add(po, LC['originDays'] + R.choice([-2, -1, 0, 0, 0, 0, 1, 2, 4]))
        gin = add(cr, R.choice([1, 2, 2, 3]))
        atd_d = max(add(etd, R.choice([0] * 8 + [1, 2])), add(gin, 1))
        if origin == 'AEJEA': transit = min(66, max(38, round(R.gauss(48, 7))))
        elif R.random() < 0.5: transit = (atd_d - etd).days * 0 + booked + min(18, max(1, round(R.expovariate(1 / 6.3))))
        else: transit = booked + R.choice([0, 0, 0, -1])
        ata_d = add(atd_d, transit)
        load = at_hour(atd_d, R.uniform(6, 20))
        isf_h = R.uniform(52, 140) if R.random() < 0.95 else R.uniform(28, 46)
        ata = at_hour(ata_d, R.uniform(1, 20))
        eta_cur = ata_d if ata <= NOW else (ata_d if R.random() < 0.6 else eta)
        bid = VEND[carrier][3] + str(R.randint(260000000, 269999999))
        bl = new_bl(id=bid, lane=lid, carrier=carrier, shipper=R.choice(SHIPPER[origin]), product=prod, n=n, kind=kind,
                    vessel=R.choice(VESSELS[carrier]), voyage=f'{R.randint(601, 652)}{R.choice("WE")}', po=po, etd=etd,
                    load_at=load, atd=load, booked=booked, eta=eta, eta_current=eta_cur, ata=ata, isf=addh(load, -isf_h),
                    free_days_bl=4 if R.random() < 0.3 else None)
        bl['_cr'] = T(cr, R.randint(8, 17)); bl['_gin'] = T(gin, R.randint(8, 17))
        tsca = R.random() < 0.007
        tsca_days = R.choice([3, 4, 5])
        for j in range(n):
            ctype = 'ISO' if pack == 'iso' else '20DV'
            cid = (VEND[carrier][3][:3] + ('T' if ctype == 'ISO' else 'U') + str(R.randint(1000000, 9999999)))
            exam = R.random() < 0.04
            etype = pick(['xray', 'intensive'], [70, 30]) if exam else None
            cust = pick([1, 2, 3], [60, 30, 10])
            ex_days = (R.choice([2, 3]) if etype == 'xray' else R.choice([5, 6, 7])) if exam else 0
            rel_d = add(ata_d, cust + ex_days + (tsca_days if tsca else 0))
            dw = pick([0, 1, 2, 3], [35, 45, 15, 5])
            gout_d = add(rel_d, dw)
            at3_d = add(gout_d, st['drayTransit'])
            dev_d = add(at3_d, pick([1, 2, 3], [30, 50, 20]))
            ret_d = add(dev_d, pick([0, 1, 2, 3], [30, 40, 20, 10]) + (0 if lid == 'L10' else st['drayTransit']))
            ev = dict(booked=T(po, 10), cargo_ready=bl['_cr'], gate_in=bl['_gin'], sailed=load, discharged=ata,
                      released=at_hour(rel_d, R.uniform(8, 17)), gate_out=at_hour(gout_d, R.uniform(6, 16)),
                      at_3pl=at_hour(at3_d, R.uniform(9, 17)), devanned=at_hour(dev_d, R.uniform(9, 17)),
                      empty_returned=at_hour(ret_d, R.uniform(8, 17)))
            if ev['gate_out'] < ev['released']: ev['gate_out'] = addh(ev['released'], 2)
            if ev['at_3pl'] < ev['gate_out']: ev['at_3pl'] = addh(ev['gate_out'], 1.5)
            if ev['devanned'] < ev['at_3pl']: ev['devanned'] = addh(ev['at_3pl'], 3)
            if ev['empty_returned'] < ev['devanned']: ev['empty_returned'] = addh(ev['devanned'], 2)
            # dray appointment: booked for the planned gate-out once released, or before LFD in most cases
            appt_ok = R.random() < 0.8
            dray_appt = ev['gate_out'] if (appt_ok or act(ev['gate_out'])) else None
            c = new_cont(bl, cid, ctype, ev, 'V08' if port == 'USHOU' else 'V09', dray_appt)
            if exam:
                op = addh(ata, R.uniform(8, 20))
                if act(op) is not None: holds.append(dict(id=None, bl=bl['id'], containers=[cid], type=etype, opened_at=iso(act(op)),
                                  last_update_at=iso(act(addh(op, 24 * min(ex_days, 2) - 3))), released_at=iso(act(ev['released'])),
                                  reason='CBP X-ray (VACIS) exam' if etype == 'xray' else 'CBP intensive exam, devanned at the CES',
                                  fee_usd=round(R.uniform(150, 350)) if etype == 'xray' else round(R.uniform(1000, 2500)), _c=c))
        if tsca:
            op = addh(ata, R.uniform(10, 26))
            if act(op) is not None: holds.append(dict(id=None, bl=bl['id'], containers=[c['id'] for c in conts if c['bl'] == bl['id']], type='tsca',
                              opened_at=iso(act(op)), last_update_at=iso(act(addh(op, 30))),
                              released_at=iso(act(min(c['_ev']['released'] for c in conts if c['bl'] == bl['id']))),
                              reason='TSCA certification questioned by CBP', fee_usd=0, _c=None))
        # documents
        eta5 = add(eta, -LC['gateOffsetDays'])
        for typ in DOC_TYPES:
            if typ == 'isf':
                new_doc(bl, 'isf', addh(load, -isf_h)); continue
            if R.random() < 0.04: rec = at_hour(add(eta5, R.randint(1, 4)), R.uniform(8, 18))       # arrives after the gate
            else: rec = at_hour(add(atd_d, R.randint(-6, 8)), R.uniform(8, 18))
            if rec.date() >= eta5 and R.random() > 0.04: rec = at_hour(add(eta5, -R.randint(1, 4)), R.uniform(8, 18))
            dfx = R.random() < 0.035
            if dfx:
                dat = addh(rec, R.uniform(4, 60))
                fixed = addh(dat, 24 * R.uniform(1, 6)) if R.random() < 0.85 else None
                txt = {'ci_pl': 'Packing list drum count does not match the invoice', 'coa': 'CoA missing batch number',
                       'sds': 'SDS older than 3 years, needs current revision', 'dg_decl': 'DG declaration not signed',
                       'tsca_cert': 'TSCA certification not signed by the importer', 'hts': 'HTS code on invoice differs from entry draft'}[typ]
                new_doc(bl, typ, rec, status='ok' if (fixed and act(fixed)) else 'defect', defect=txt, defect_at=dat, fixed_at=fixed,
                        fields=master_fields(prod, typ))
            else:
                new_doc(bl, typ, rec, fields=master_fields(prod, typ))


# ---------------------------------------------------------------- phase 1: orders and truck legs
rand_bls = [b for b in bls]
for bl in rand_bls:
    lid = bl['lane']; L = LANE[lid]; st = LS[lid]
    if bl['kind'] != 'direct': continue
    cs = [c for c in conts if c['bl'] == bl['id']]
    p = PROD[bl['product']]
    cust = R.choice(NODE_CUST[L[3]])
    planned_deliv = add(bl['_eta'], LC['customsDays'] + LC['drayDays'] + st['drayTransit'] + LC['devanDays'] + LC['pickupDays'] + st['linehaul'])
    o = new_order(customer=cust, product=bl['product'], lane=lid, source='direct', kg=sum(c['kg'] for c in cs),
                  created=bl['_po'], promise=add(planned_deliv, R.randint(3, 9)))
    o['bl'] = bl['id']; bl['order'] = o
    mode = 'bulk' if p[7] == 'iso' else 'FTL'
    for c in cs:
        dev = act(c['_ev']['devanned'])
        need = add(dev.date(), LC['pickupDays']) if dev else add(plan_dates(bl, c)['devanned'], LC['pickupDays'])
        sim_leg(o, c, L[4], CUST[cust][3], mode, L[3], need, st['linehaul'], c['kg'], dev)

stock_lanes = [l for l in LANES if l[7] > 0]
rand_direct = len([o for o in orders])
N_STOCK = 210 - rand_direct - 15
for i in range(N_STOCK):
    L = pick(stock_lanes, [l[7] for l in stock_lanes]); lid = L[0]; st = LS[lid]
    od = add(D(2026, 8, 25), int(R.triangular(0, 122.99, 122.99)))   # volume ramps toward December
    if lid == 'L04' and D(2026, 12, 3) <= od <= D(2026, 12, 22): od = add(od, -20)   # keep the story week clean, no draw
    cust = R.choice(NODE_CUST[L[3]]); prod = R.choice(L[5]); pack = PROD[prod][7]
    if pack == 'iso': mode = 'bulk'; kg = R.randint(18, 21) * 1000
    elif pack == 'drum':
        u = R.choice([4, 6, 8, 10, 12, 16, 20, 40, 80, 80]); mode = 'LTL' if u <= 16 else 'FTL'; kg = u * 200
    else:
        u = R.choice([2, 4, 6, 10, 18, 18]); mode = 'LTL' if u <= 6 else 'FTL'; kg = u * 1000
    lead = CFG['stockLeadDays'][mode]; lh = st['ltl'] if mode == 'LTL' else st['linehaul']
    need = add(od, lead)
    o = new_order(customer=cust, product=prod, lane=lid, source='stock', kg=kg, created=T(od, R.randint(8, 17)).date(),
                  promise=add(need, lh + R.choice([0, 1, 1, 2, 2, 3])))
    o['_created_at'] = T(od, 9)
    ready = T(add(od, 1), 8) if mode != 'bulk' else T(od, 10)
    sim_leg(o, None, L[4], CUST[cust][3], mode, L[3], need, lh, kg, ready)

for t in tenders:
    assert t['leg'] != '_pending'

# ---------------------------------------------------------------- phase 1: invoices
def dray_invoice(c, story_lines=None):
    ev = c['_ev']; go, er = act(ev['gate_out']), act(ev['empty_returned'])
    if not (go and er): return
    bl = c['_bl']; p = PROD[bl['product']]; lid = bl['lane']; port = LANE[lid][2]
    base = 3600 if lid == 'L10' else (950 if lid == 'L16' else (700 if port == 'USHOU' else 760))
    haz = 200 if p[2] else 0
    days = (er.date() - go.date()).days + 1
    quote = base + haz + 4 * 45
    ls = [line('base', 1, base, 'Drayage, port to 3PL'), line('chassis_day', days, 45, f'Chassis, {days} days')]
    if haz: ls.insert(1, line('hazmat', 1, 200, 'Hazmat surcharge'))
    r = R.random()
    if r < 0.1:
        h = R.choice([0.5, 1, 2]); ls.append(line('wait_port_hr', h, 115, f'Terminal wait, {h} h after 1 h free'))
    if R.random() < 0.03:
        ls.append(line('congestion', 1, R.choice([95, 150]), 'Congestion surcharge'))
    issued = at_hour(add(er.date(), R.randint(2, 5)), 10)
    flagged_guess = (sum(x['amount'] for x in ls) - quote) / quote > 0.05 or any(x['code'] == 'congestion' for x in ls)
    status = 'open' if issued > NOW - dt.timedelta(days=10) else ('credited' if flagged_guess else 'paid')
    new_invoice(c['dray_vendor'], 'dray', 'container', c['id'], lid, issued, quote, ls, status,
                resolved=at_hour(add(issued.date(), R.randint(4, 9)), 15) if status != 'open' else None)

def leg_invoice(l):
    dl = act(_dtp(l['delivered_at'])) if l['delivered_at'] else None
    if not dl or not l['carrier']: return
    ls = [line('base', 1, l['quote_usd'], f'{l["mode"]} linehaul')]
    if l['arrived_at'] and not l['refused']:
        w = (_dtp(l['delivered_at']) - _dtp(l['arrived_at'])).total_seconds() / 3600
        if w > CFG['dock']['freeHours']:
            h = math.ceil((w - CFG['dock']['freeHours']) * 2) / 2
            ls.append(line('detention_hr', h, 75, f'Detention at dock, {h} h after 2 h free'))
    if l['refused']: ls.append(line('redelivery', 1, 250, 'Redelivery, dock refused first attempt'))
    if l['mode'] == 'LTL' and R.random() < 0.042:
        ls.append(line('reclass', 1, R.choice([290, 340, 385, 420]), 'Reweigh and reclass at terminal'))
    if R.random() < 0.02: ls.append(line('lumper', 1, 120, 'Lumper fee'))
    if R.random() < 0.03: ls.append(line('fuel_adj', 1, round(l['quote_usd'] * R.uniform(0.01, 0.04), 2), 'Fuel adjustment'))
    issued = at_hour(add(dl.date(), R.randint(1, 6)), 11)
    q = l['quote_usd']
    flagged_guess = (sum(x['amount'] for x in ls) - q) / q > 0.05 or any(x['code'] in ('reclass', 'lumper', 'fuel_adj') for x in ls)
    status = 'open' if issued > NOW - dt.timedelta(days=10) else ('credited' if flagged_guess else 'paid')
    new_invoice(l['carrier'], 'linehaul', 'leg', l, l['order']['lane'], issued, q, ls, status,
                resolved=at_hour(add(issued.date(), R.randint(4, 9)), 15) if status != 'open' else None)

def _dtp(s): return None if s is None else dt.datetime.fromisoformat(s)
for c in conts: dray_invoice(c)
for l in legs: leg_invoice(l)

RANDOM = dict(bls=len(bls), conts=len(conts), orders=len(orders), legs=len(legs), tenders=len(tenders))

# ---------------------------------------------------------------- phase 2: stories (no random draws below this line)
_r_state = R.getstate()
SY = {}
def story_docs(bl, isf_at, rec_day, prod, override=None):
    override = override or {}
    for typ in DOC_TYPES:
        if typ == 'isf': new_doc(bl, 'isf', isf_at); continue
        if typ in override: new_doc(bl, typ, **override[typ]); continue
        new_doc(bl, typ, T(rec_day, 11), fields=master_fields(prod, typ))

# Story 1: TSCA hold at Houston. 4 x 20ft AEEA drums, Nhava Sheva, Lakeshore Coatings Chicago.
s1 = new_bl(id='NSOL264418201', lane='L05', carrier='V01', shipper='Konkan Amines Pvt Ltd', product='PR01', n=4, kind='direct',
            vessel='Northstar Osprey', voyage='647W', po=D(2026, 11, 3), etd=D(2026, 11, 21), load_at=T(D(2026, 11, 21), 14),
            atd=T(D(2026, 11, 21), 14), booked=34, eta=D(2026, 12, 25), eta_current=D(2026, 12, 25),
            ata=T(D(2026, 12, 25), 6, 30), isf=T(D(2026, 11, 17), 10), free_days_bl=4, story=1)
for j, cid in enumerate(['NSOU4471203', 'NSOU4471218', 'NSOU4471224', 'NSOU4471239']):
    new_cont(s1, cid, '20DV', dict(booked=T(D(2026, 11, 3), 10), cargo_ready=T(D(2026, 11, 17), 9), gate_in=T(D(2026, 11, 19), 13),
             sailed=T(D(2026, 11, 21), 14), discharged=T(D(2026, 12, 25), 6, 30)), 'V08', None, story=1)
holds.append(dict(id=None, bl=s1['id'], containers=[c['id'] for c in conts if c['bl'] == s1['id']], type='tsca',
                  opened_at='2026-12-26T09:00', last_update_at='2026-12-27T16:05', released_at=None,
                  reason='TSCA certification type does not match: certificate says negative, product is TSCA-subject', fee_usd=0, _c=None))
story_docs(s1, T(D(2026, 11, 17), 10), D(2026, 11, 18), 'PR01',
           {'tsca_cert': dict(received=T(D(2026, 12, 12), 15), status='defect', fields=dict(cert_type='negative'))})
o1 = new_order(customer='C11', product='PR01', lane='L05', source='direct', kg=64000, created=D(2026, 11, 3),
               promise=D(2027, 1, 8), story=1)
o1['bl'] = s1['id']; s1['order'] = o1
for c in [c for c in conts if c['bl'] == s1['id']]:
    new_leg(o1, c, 'W-HOU', 'P07', 'FTL', 4000, need_pickup=D(2026, 12, 30), story=1)
SY['s1'] = dict(bl=s1['id'], order=o1)

# Story 2: Q4 tender rejections, Houston to Midland. Lonestar rejects 5 of 11 bulk tenders of MEA triazine, 14 to 20 Dec.
S2 = [  # tender sent, customer, kg, Lonestar outcome, recovery (Pecos), pickup offset, pickup, delivered, promise
    ((14, 9, 10), 'C07', 20000, 'rejected', 'accepted', 1, (22, 8, 30), (23, 9, 40), 23),
    ((15, 8, 30), 'C08', 19500, 'accepted', None, 0, (22, 7, 45), (23, 8, 50), 24),
    ((15, 14, 0), 'C09', 20500, 'accepted', None, 0, (22, 13, 10), (23, 10, 15), 23),
    ((16, 9, 0), 'C10', 19000, 'rejected', 'accepted', 1, (24, 9, 20), (25, 10, 5), 25),
    ((17, 10, 15), 'C07', 20000, 'accepted', None, 0, (24, 8, 0), (25, 9, 30), 26),
    ((18, 9, 40), 'C08', 21000, 'rejected', 'accepted', 1, (26, 10, 0), (27, 11, 20), 27),
    ((18, 13, 0), 'C09', 19500, 'accepted', None, 0, (25, 7, 30), (26, 8, 45), 27),
    ((19, 9, 20), 'C07', 20000, 'rejected', 'rejected', None, None, None, 28),
    ((20, 8, 50), 'C10', 20000, 'accepted', None, 0, (27, 9, 0), (28, 10, 30), 29),
    ((20, 10, 30), 'C08', 20500, 'rejected', 'rejected', None, None, None, 29),
    ((20, 15, 0), 'C09', 19000, 'accepted', None, 0, (27, 13, 0), None, 30),
]
SY['s2'] = []
for k, (ts, cu, kg, lo, rec, off, pu, dl, prom) in enumerate(S2):
    sent = T(D(2026, 12, ts[0]), ts[1], ts[2]); need = add(sent.date(), 7)
    o = new_order(customer=cu, product='PR07', lane='L04', source='stock', kg=kg, created=add(sent.date(), -1),
                  promise=D(2026, 12, prom), story=2)
    appt = T(add(need, 1 + (off or 0)), 10)
    kw = dict(need_pickup=need, appt=appt, confirmed=addh(sent, 2), story=2)
    if pu:
        pu_t = T(D(2026, 12, pu[0]), pu[1], pu[2]); kw.update(carrier='V14' if lo == 'accepted' else 'V15',
                                                              pickup_planned=T(add(need, off), pu[1]), pickup=pu_t)
        arr = T(add(pu_t.date(), 1), 8, 0) if dl is None else T(D(2026, 12, dl[0]), dl[1], dl[2]) - dt.timedelta(minutes=55)
        if dl: kw.update(arrived=arr, delivered=T(D(2026, 12, dl[0]), dl[1], dl[2]),
                         pod=T(D(2026, 12, dl[0]), dl[1], dl[2]) + dt.timedelta(hours=5))
        kw['appt'] = T(add(need, 1 + off), 10) if not dl else T(D(2026, 12, dl[0]), 9)
    l = new_leg(o, None, 'W-HOU', CUST[cu][3], 'bulk', 2300, **kw)
    r1 = sent + dt.timedelta(minutes=55)
    new_tender(l, 1, 'V14', sent, lo, r1, need if lo == 'accepted' else None)
    if rec:
        s2t = r1 + dt.timedelta(minutes=40); r2 = s2t + dt.timedelta(minutes=70)
        new_tender(l, 2, 'V15', s2t, rec, r2, add(need, off) if rec == 'accepted' else None)
    SY['s2'].append(dict(order=o, leg=l, lonestar=lo))

# Story 3: Hormuz lane. 2 x 20ft ATMP phosphonate, Desert Polymers FZE, Jebel Ali, booked on the old 38-day standard.
s3 = new_bl(id='ACLU264930117', lane='L07', carrier='V03', shipper='Desert Polymers FZE', product='PR19', n=2, kind='direct',
            vessel='Atlas Equinox', voyage='612W', po=D(2026, 11, 14), etd=D(2026, 12, 2), load_at=T(D(2026, 12, 2), 18),
            atd=T(D(2026, 12, 2), 18), booked=38, eta=D(2027, 1, 9), eta_current=D(2027, 1, 9), ata=None,
            isf=T(D(2026, 11, 28), 9), story=3)
for cid in ['ACLU2219340', 'ACLU2219355']:
    new_cont(s3, cid, '20DV', dict(booked=T(D(2026, 11, 14), 10), cargo_ready=T(D(2026, 11, 27), 11), gate_in=T(D(2026, 11, 30), 9),
             sailed=T(D(2026, 12, 2), 18)), 'V08', None, story=3)
story_docs(s3, T(D(2026, 11, 28), 9), D(2026, 11, 29), 'PR19')
o3 = new_order(customer='C01', product='PR19', lane='L07', source='direct', kg=32000, created=D(2026, 11, 14), promise=D(2027, 1, 20), story=3)
o3['bl'] = s3['id']; s3['order'] = o3
for c in [c for c in conts if c['bl'] == s3['id']]:
    new_leg(o3, c, 'W-HOU', 'P01', 'FTL', 650, need_pickup=D(2027, 1, 16), story=3)
SY['s3'] = dict(bl=s3['id'], order=o3)

# Story 4: ISO tank empty returned 6 days late at Windy City Chem 3PL, Chicago. Fault: vendor.
s4 = new_bl(id='HBXU263377804', lane='L10', carrier='V04', shipper='Hanbit Petrochem Co', product='PR15', n=1, kind='stock',
            vessel='Hanse Rostock', voyage='633E', po=D(2026, 10, 22), etd=D(2026, 11, 9), load_at=T(D(2026, 11, 9), 16),
            atd=T(D(2026, 11, 9), 16), booked=25, eta=D(2026, 12, 4), eta_current=D(2026, 12, 5), ata=T(D(2026, 12, 5), 7),
            isf=T(D(2026, 11, 5), 13), story=4)
c4 = new_cont(s4, 'HBXT7720416', 'ISO', dict(booked=T(D(2026, 10, 22), 10), cargo_ready=T(D(2026, 11, 4), 10), gate_in=T(D(2026, 11, 7), 10),
              sailed=T(D(2026, 11, 9), 16), discharged=T(D(2026, 12, 5), 7), released=T(D(2026, 12, 6), 15),
              gate_out=T(D(2026, 12, 7), 9), at_3pl=T(D(2026, 12, 9), 13), devanned=T(D(2026, 12, 10), 10),
              empty_returned=T(D(2026, 12, 16), 15)), 'V08', T(D(2026, 12, 7), 9), story=4)
c4['empty_late_note'] = 'Wash bay backed up at Windy City Chem 3PL; tank sat clean and unreturned for 5 days'
story_docs(s4, T(D(2026, 11, 5), 13), D(2026, 11, 6), 'PR15')
new_invoice('V08', 'dray', 'container', c4['id'], 'L10', T(D(2026, 12, 19), 10), 3600 + 4 * 45,
            [line('base', 1, 3600, 'Tank drayage, Houston to Chicago'), line('chassis_day', 10, 45, 'Tank chassis, 10 days')], 'open', story=4)
SY['s4'] = dict(container=c4['id'])

# Story 5: LTL reclass. Acetone drums, Houston to Chicago, reweighed and reclassed: invoice 18% over quote.
o5 = new_order(customer='C12', product='PR08', lane='L12', source='stock', kg=4000, created=D(2026, 12, 10), promise=D(2026, 12, 18), story=5)
l5 = new_leg(o5, None, 'W-HOU', 'P07', 'LTL', 2150, carrier='V18', need_pickup=D(2026, 12, 13), pickup_planned=T(D(2026, 12, 13), 10),
             pickup=T(D(2026, 12, 13), 10, 30), appt=T(D(2026, 12, 17), 9), confirmed=T(D(2026, 12, 11), 15),
             arrived=T(D(2026, 12, 17), 9, 10), delivered=T(D(2026, 12, 17), 10, 40), pod=T(D(2026, 12, 17), 16), story=5)
new_tender(l5, 1, 'V18', T(D(2026, 12, 12), 10), 'accepted', T(D(2026, 12, 12), 10, 25))
inv5 = new_invoice('V18', 'linehaul', 'leg', l5, 'L12', T(D(2026, 12, 22), 11), 2150,
                   [line('base', 1, 2150, 'LTL linehaul, 20 drums acetone'), line('reclass', 1, 312, 'Reclass class 55 to 70 at Chicago terminal'),
                    line('reweigh', 1, 75, 'Reweigh fee')], 'open', story=5)
SY['s5'] = dict(order=o5, leg=l5, invoice=inv5)

# Story 6: Customer at risk. Gulfline Coatings alkyd resin, vessel 6 days late, slack -3d, L3.
s6 = new_bl(id='NSOL265102936', lane='L09', carrier='V01', shipper='Kutch Resins Ltd', product='PR05', n=1, kind='direct',
            vessel='Northstar Kestrel', voyage='644W', po=D(2026, 11, 4), etd=D(2026, 11, 22), load_at=T(D(2026, 11, 22), 11),
            atd=T(D(2026, 11, 22), 11), booked=33, eta=D(2026, 12, 25), eta_current=D(2026, 12, 31), ata=None,
            isf=T(D(2026, 11, 18), 16), story=6)
new_cont(s6, 'NSOU5530871', '20DV', dict(booked=T(D(2026, 11, 4), 10), cargo_ready=T(D(2026, 11, 18), 9), gate_in=T(D(2026, 11, 20), 10),
         sailed=T(D(2026, 11, 22), 11)), 'V08', None, story=6)
story_docs(s6, T(D(2026, 11, 18), 16), D(2026, 11, 19), 'PR05')
o6 = new_order(customer='C15', product='PR05', lane='L09', source='direct', kg=16000, created=D(2026, 11, 4), promise=D(2027, 1, 4), story=6)
o6['bl'] = s6['id']; s6['order'] = o6
new_leg(o6, [c for c in conts if c['bl'] == s6['id']][0], 'W-HOU', 'P09', 'FTL', 1300, need_pickup=D(2027, 1, 2), story=6)
SY['s6'] = dict(bl=s6['id'], order=o6)

# Story 7: ISF late. Busan BL filed 18h before load. $5,000 exposure.
s7 = new_bl(id='PCLU264655019', lane='L06', carrier='V02', shipper='Hanbit Petrochem Co', product='PR14', n=2, kind='stock',
            vessel='Pacific Crest Cygnus', voyage='651E', po=D(2026, 12, 2), etd=D(2026, 12, 20), load_at=T(D(2026, 12, 20), 14),
            atd=T(D(2026, 12, 20), 14), booked=25, eta=D(2027, 1, 14), eta_current=D(2027, 1, 14), ata=None,
            isf=T(D(2026, 12, 19), 20), story=7)
for cid in ['PCLU8813402', 'PCLU8813417']:
    new_cont(s7, cid, '20DV', dict(booked=T(D(2026, 12, 2), 10), cargo_ready=T(D(2026, 12, 16), 10), gate_in=T(D(2026, 12, 18), 15),
             sailed=T(D(2026, 12, 20), 14)), 'V08', None, story=7)
story_docs(s7, T(D(2026, 12, 19), 20), D(2026, 12, 18), 'PR14')
SY['s7'] = dict(bl=s7['id'])
assert R.getstate() == _r_state, 'story phase drew random numbers'

# ---------------------------------------------------------------- ids (assigned after both phases; ids are not drawn)
for i, o in enumerate(sorted(orders, key=lambda o: (o['created_at'], o['customer'], o['qty_kg'], o['promise'], o['_story'] or 0)), 1):
    o['id'] = f'SO-{10000 + i}'
def leg_key(l): return (l['order']['id'], l['container']['id'] if l['container'] else '', l['need_pickup'] or '')
for i, l in enumerate(sorted(legs, key=leg_key), 1): l['id'] = f'TL-{3000 + i}'
for i, t in enumerate(sorted(tenders, key=lambda t: (t['sent_at'], t['leg']['id'], t['seq'])), 1): t['id'] = f'TD-{5000 + i}'
for i, h in enumerate(sorted(holds, key=lambda h: (h['opened_at'] or '9', h['bl'])), 1): h['id'] = f'HD-{100 + i}'
for i, x in enumerate(sorted(invoices, key=lambda x: (x['issued_at'], x['kind'], x['ref'] if isinstance(x['ref'], str) else x['ref']['id'])), 1):
    x['id'] = f'INV-{70000 + i}'
for i, x in enumerate(sorted(docs, key=lambda x: (x['bl'], DOC_TYPES.index(x['type']))), 1): x['id'] = f'DOC-{i:04d}'

# ---------------------------------------------------------------- milestones (derived, no draws)
STEPS = ['booked', 'cargo_ready', 'gate_in', 'sailed', 'discharged', 'released', 'gate_out', 'at_3pl', 'devanned', 'delivered', 'pod', 'empty_returned']
milestones = []
legs_by_cont = {}
for l in legs:
    if l['container']: legs_by_cont.setdefault(l['container']['id'], []).append(l)
for c in conts:
    bl = c['_bl']; pl = plan_dates(bl, c); ev = c['_ev']
    acts = {k: act(v) for k, v in ev.items()}
    if bl['kind'] == 'direct':
        ls = legs_by_cont.get(c['id'], [])
        dl = [l['delivered_at'] for l in ls]; pd = [l['pod_at'] for l in ls]
        acts['delivered'] = dt.datetime.fromisoformat(max(dl)) if ls and all(dl) else None
        acts['pod'] = dt.datetime.fromisoformat(max(pd)) if ls and all(pd) else None
    else:
        acts['delivered'] = acts.get('devanned'); acts['pod'] = acts.get('devanned')
    # an actual cannot exist when an earlier container step has none. Delivered and POD come from the truck legs and neither
    # gate nor close the container track: an empty can be back before the plant delivery, and the empty still closes the shipment.
    seen_gap = False
    for s in STEPS:
        a = acts.get(s)
        if s in ('delivered', 'pod'): pass
        elif a is None: seen_gap = True
        elif seen_gap: a = None
        milestones.append(dict(container=c['id'], step=s, seq=STEPS.index(s) + 1, planned=iso(pl[s]), actual=iso(a)))

# ---------------------------------------------------------------- messages (phase 1 draws resume here, story messages last)
R.setstate(_r_state)
PEOPLE = {'V01': 'Northstar import desk', 'V02': 'Pacific Crest customer service', 'V03': 'Atlas booking desk', 'V04': 'Hanse import team',
          'V05': 'Priya Nair', 'V06': 'Kevin Zhao', 'V07': 'Maria Gutierrez', 'V08': 'Ray Dominguez', 'V09': 'Tony Russo',
          'V10': 'Jen Broussard', 'V11': 'Dave Mrozek', 'V12': 'Lena Park', 'V13': 'Chris Bell', 'V14': 'Bobby Kerr',
          'V15': 'Alma Reyes', 'V16': 'Curtis Webb', 'V17': 'Erin Holt', 'V18': 'Sandra Lee'}
ROLE = {'ocean_carrier': 'ocean_carrier', 'forwarder': 'forwarder', 'broker': 'broker', 'dray': 'dray', '3pl': '3pl',
        'bulk': 'truck_carrier', 'ftl': 'truck_carrier', 'ltl': 'truck_carrier'}
def vmsg(at, vid, subject, body, label, **refs):
    if at is None or at > NOW: return
    msgs.append(dict(id=None, at=iso(at), from_name=PEOPLE[vid], from_org=VEND[vid][1], role=ROLE[VEND[vid][2]], vendor=vid,
                     customer=None, subject=subject, body=body, label=label, refs={k: v for k, v in refs.items() if v}))
def cmsg(at, cid, subject, body, label, **refs):
    if at is None or at > NOW: return
    msgs.append(dict(id=None, at=iso(at), from_name=CUST[cid][7], from_org=CUST[cid][1], role='customer', vendor=None,
                     customer=cid, subject=subject, body=body, label=label, refs={k: v for k, v in refs.items() if v}))
def fd(d): return f'{d.day} {d.strftime("%b")}'
def dts(x): return dt.datetime.fromisoformat(x) if x else None

rand_bl_list = [b for b in bls if not b['_story']]
rand_conts = [c for c in conts if not c['_story']]
for b in rand_bl_list:
    ata, eta = dts(b['ata']), dt.date.fromisoformat(b['eta_planned'])
    vid = b['carrier']; nm = PROD[b['product']][1]
    if ata:
        lfd = add(ata.date(), CFG['carrierDem']['tank' if PROD[b['product']][7] == 'iso' else 'dry']['freeDays'])
        vmsg(addh(ata, -R.uniform(20, 40)), vid, f'Arrival notice {b["id"]}, {b["vessel"]} {b["voyage"]}',
             f'{b["vessel"]} voyage {b["voyage"]} is due at {CITY[LANE[b["lane"]][2]]} on {fd(ata.date())}. '
             f'{b["containers"]} container{"" if b["containers"] == 1 else "s"} of {nm} on BL {b["id"]}. Free time per tariff, last free day {fd(lfd)}.', 'arrival_notice', bl=b['id'])
        late = (ata.date() - eta).days
        if late >= 2 and R.random() < 0.8:
            vmsg(addh(T(eta, 9), -24 * R.uniform(5, 12)), vid, f'Schedule change {b["vessel"]} {b["voyage"]}',
                 f'{b["vessel"]} is running {late} days behind schedule. New ETA {CITY[LANE[b["lane"]][2]]} {fd(ata.date())} '
                 f'for BL {b["id"]}.', 'eta_change', bl=b['id'])
        rel = [dts(m['actual']) for m in milestones if m['step'] == 'released' and m['container'] in
               [c['id'] for c in conts if c['bl'] == b['id']]]
        if rel and all(rel) and R.random() < 0.6:
            vmsg(addh(max(rel), 0.3), 'V07', f'Released: BL {b["id"]}', f'Entry for BL {b["id"]} is released by CBP. '
                 f'No holds. Containers free to pull from {CITY[LANE[b["lane"]][2]]}.', 'customs_release', bl=b['id'])
    elif b['eta_current'] != b['eta_planned']:
        ec = dt.date.fromisoformat(b['eta_current'])
        vmsg(min(NOW, addh(T(eta, 9), -24 * R.uniform(4, 8))), vid, f'Schedule change {b["vessel"]} {b["voyage"]}',
             f'{b["vessel"]} is running {(ec - eta).days} days behind schedule. New ETA {fd(ec)} for BL {b["id"]}.', 'eta_change', bl=b['id'])
for h in holds:
    if h['_c'] is None and h['type'] != 'tsca': continue
    if h['bl'] in (s1['id'],): continue
    op = dts(h['opened_at'])
    if not op: continue
    what = {'xray': 'an X-ray exam', 'intensive': 'an intensive exam', 'tsca': 'a TSCA hold'}[h['type']]
    vmsg(addh(op, 0.4), 'V07', f'Hold on BL {h["bl"]}', f'CBP placed {what} on {", ".join(h["containers"])} under BL {h["bl"]}. '
         f'We will send the release as soon as it posts. Exam fees are billed by the station.', 'hold_notice', bl=h['bl'])
    if h['released_at']:
        vmsg(addh(dts(h['released_at']), 0.5), 'V07', f'Hold released BL {h["bl"]}', f'The {h["type"]} hold on BL {h["bl"]} is released. '
             f'Fee {h["fee_usd"]} USD on the next statement.', 'hold_release', bl=h['bl'])
for c in rand_conts:
    ev = c['_ev']
    if act(ev['gate_out']) and R.random() < 0.15:
        vmsg(addh(act(ev['gate_out']), 0.5), c['dray_vendor'], f'Out-gated {c["id"]}', f'Pulled {c["id"]} from the terminal at '
             f'{act(ev["gate_out"]).strftime("%H:%M")}. Heading to {SITE[c["devan_site"]][2]}.', 'gate_out', bl=c['bl'], container=c['id'])
    if act(ev['devanned']) and R.random() < 0.2:
        vend = SITE[c['devan_site']][8]
        vmsg(addh(act(ev['devanned']), 1), vend, f'Receipt {c["id"]}', f'{c["id"]} devanned and received: {c["packing"]}. '
             f'Counts match the packing list. Empty is ready for return.', 'devan_receipt', bl=c['bl'], container=c['id'])
    d = None
    if act(ev['empty_returned']) and act(ev['gate_out']):
        d = (act(ev['empty_returned']).date() - act(ev['gate_out']).date()).days
        free = CFG['detention']['tank' if c['type'] == 'ISO' else 'dry']['freeDays']
        if d > free:
            vmsg(addh(act(ev['empty_returned']), 20), c['_bl']['carrier'], f'Detention {c["id"]}',
                 f'Equipment {c["id"]} returned {d} days after gate-out, {d - free} days over free time. Detention will be invoiced.',
                 'detention_notice', bl=c['bl'], container=c['id'])
for t in sorted([t for t in tenders if not t['leg']['_story']], key=lambda t: t['id']):
    l = t['leg']; o = l['order']
    if t['response'] == 'rejected':
        why = R.choice(['No hazmat-endorsed driver free for that pickup date.', 'Our tankers are committed through the holiday week.',
                        'Cannot cover, equipment is out of position.', 'Declining this one, lane is full for us this week.'])
        vmsg(dts(t['responded_at']), t['carrier'], f'Tender declined {l["id"]}', f'We have to decline load {l["id"]} for order {o["id"]}, '
             f'pickup {fd(dt.date.fromisoformat(l["need_pickup"]))}. {why}', 'tender_rejected', order=o['id'], leg=l['id'])
    elif t['response'] == 'accepted' and R.random() < 0.08:
        vmsg(dts(t['responded_at']), t['carrier'], f'Tender accepted {l["id"]}', f'Accepted load {l["id"]}. Pickup {fd(dt.date.fromisoformat(l["need_pickup"]))}.',
             'tender_accepted', order=o['id'], leg=l['id'])
for l in [l for l in legs if not l['_story']]:
    o = l['order']; cu = o['customer']
    pp, pu = dts(l['pickup_planned_at']), dts(l['pickup_at'])
    if pp and pu and (pu - pp).total_seconds() > 2 * 3600:
        vmsg(addh(pp, 1), l['carrier'], f'Running late {l["id"]}', f'Driver for load {l["id"]} is running about '
             f'{round((pu - pp).total_seconds() / 3600)} hours late to pickup. Will update the delivery time.', 'pickup_late', order=o['id'], leg=l['id'])
    if l['refused']:
        cmsg(addh(dts(l['arrived_at']), 0.5), cu, f'Truck turned away, order {o["id"]}', f'Your truck for order {o["id"]} arrived '
             f'outside our dock window and was turned away. Please rebook for tomorrow.', 'dock_refused', order=o['id'], leg=l['id'])
    if l['osd']:
        cmsg(addh(dts(l['delivered_at']), 2), cu, f'Damage on delivery, order {o["id"]}', f'Received order {o["id"]} with damage: '
             f'{l["osd_note"]}. Photos attached. We noted it on the POD.', 'osd', order=o['id'], leg=l['id'])
    if l['pod_at'] and R.random() < 0.12:
        vmsg(dts(l['pod_at']), l['carrier'], f'POD {l["id"]}', f'Signed POD for load {l["id"]}, order {o["id"]}, attached.', 'pod',
             order=o['id'], leg=l['id'])
    dl = dts(l['delivered_at'])
    pr = dt.date.fromisoformat(o['promise'])
    if (dl is None or dl.date() > pr) and NOW.date() >= pr and R.random() < 0.45:
        cmsg(at_hour(pr, R.uniform(9, 16)), cu, f'Where is order {o["id"]}?', f'Order {o["id"]} was due today and we have not seen it. '
             f'Can you send an ETA? Our line needs it.', 'customer_query', order=o['id'])
    if l['appt_at'] and l['carrier'] and R.random() < 0.1:
        a = dts(l['appt_at'])
        cmsg(addh(a, -R.uniform(30, 70)), cu, f'Dock appointment order {o["id"]}', f'Confirming dock appointment {fd(a.date())} at '
             f'{a.strftime("%H:%M")} for order {o["id"]}. Bring the hazmat BOL and SDS.', 'appointment', order=o['id'], leg=l['id'])
for x in [x for x in invoices if not x['_story'] and x['status'] in ('open', 'credited')]:
    if x['lines'][0]['code'] == 'base' and len(x['lines']) > 1 and R.random() < 0.3:
        extra = ', '.join(l_['desc'] for l_ in x['lines'][1:])
        vmsg(dts(x['issued_at']), x['vendor'], f'Invoice {x["id"]}', f'Invoice {x["id"]} attached, {x["invoiced_usd"]:,.2f} USD. '
             f'Includes: {extra}.', 'invoice', invoice=x['id'])

# story messages (no draws)
_r_state2 = R.getstate()
o8 = SY['s2'][7]; o10 = SY['s2'][9]
vmsg(T(D(2026, 12, 24), 7), 'V01', f'Arrival notice {s1["id"]}, Northstar Osprey 647W', f'Northstar Osprey voyage 647W is due at Houston on 25 Dec. '
     f'4 containers of AEEA on BL {s1["id"]}. Free time per tariff, last free day 29 Dec.', 'arrival_notice', bl=s1['id'])
vmsg(T(D(2026, 12, 26), 9, 20), 'V07', f'TSCA hold on BL {s1["id"]}', f'CBP has put the AEEA entry on BL {s1["id"]} on hold. The TSCA '
     f'certification we filed says negative, but AEEA is a TSCA-subject chemical and needs a positive certification. All 4 containers are held. '
     f'Please send a signed positive certification from the importer of record today.', 'hold_notice', bl=s1['id'])
vmsg(T(D(2026, 12, 27), 16, 5), 'V07', f'Re: TSCA hold on BL {s1["id"]}', 'Still on hold. CBP says if the corrected certification is not '
     'in by tomorrow morning the file goes to EPA, and that adds days. Containers are on carrier free day 2 of 4.', 'hold_update', bl=s1['id'])
cmsg(T(D(2026, 12, 28), 8, 40), 'C11', 'AEEA delivery, PO for 320 drums', 'Greg here from Lakeshore. Our planner shows the AEEA arriving '
     'the first week of January. Is that still right? We start a coatings run on 9 Jan.', 'customer_query', order=o1['id'], bl=s1['id'])
for k, s in enumerate(SY['s2']):
    o, l = s['order'], s['leg']
    for t in [t for t in tenders if t['leg'] is l]:
        if t['response'] == 'rejected' and t['carrier'] == 'V14':
            vmsg(dts(t['responded_at']), 'V14', f'Tender declined {l["id"]}', f'Sorry, we cannot take load {l["id"]}, bulk MEA triazine '
                 f'Houston to {SITE[l["to_site"]][3]}, pickup {fd(dt.date.fromisoformat(l["need_pickup"]))}. All our tankers are committed '
                 'through the holiday week.', 'tender_rejected', order=o['id'], leg=l['id'])
        if t['carrier'] == 'V15':
            if t['response'] == 'accepted':
                vmsg(dts(t['responded_at']), 'V15', f'Tender accepted {l["id"]}', f'We can take load {l["id"]}. First tank free is '
                     f'{fd(dt.date.fromisoformat(t["pickup_offered"]))}, one day after your requested pickup.', 'tender_accepted',
                     order=o['id'], leg=l['id'])
            else:
                vmsg(dts(t['responded_at']), 'V15', f'Tender declined {l["id"]}', f'No tank available for load {l["id"]} before January. '
                     'Our Permian fleet is booked solid.', 'tender_rejected', order=o['id'], leg=l['id'])
cmsg(T(D(2026, 12, 27), 15, 10), 'C07', 'Triazine load for 28 Dec', 'Wade at Caprock. We are counting on the triazine load for the 28th. '
     'Our scavenger tanks at the north pad run dry by the 30th. Is a truck booked?', 'customer_query', order=o8['order']['id'], leg=o8['leg']['id'])
vmsg(T(D(2026, 11, 28), 10), 'V03', f'Booking confirmed {s3["id"]}', f'Booking confirmed for 2 x 20ft ATMP phosphonate, Jebel Ali to Houston, '
     'sailing 2 Dec on Atlas Equinox 612W. Transit 38 days, ETA Houston 9 Jan.', 'booking', bl=s3['id'])
vmsg(T(D(2026, 12, 21), 9), 'V05', f'Transshipment update {s3["id"]}', f'Atlas Equinox discharged your 2 containers at Khor Fakkan for the '
     'feeder connection. Next mainline vessel not yet assigned. Carrier still shows ETA Houston 9 Jan.', 'eta_change', bl=s3['id'])
vmsg(T(D(2026, 12, 16), 15, 30), 'V11', 'Tank HBXT7720416 returned', 'Tank HBXT7720416 was cleaned and returned to the depot today. '
     'Sorry for the delay, our wash bay was backed up and the tank sat clean for five days before a driver took it back.', 'empty_return', container=c4['id'], bl=s4['id'])
vmsg(T(D(2026, 12, 17), 9), 'V04', 'Detention HBXT7720416', 'Equipment HBXT7720416 returned 9 days after gate-out, 6 days over the 3 free days '
     'for tanks. Detention will be invoiced.', 'detention_notice', container=c4['id'], bl=s4['id'])
vmsg(T(D(2026, 12, 22), 11, 5), 'V18', f'Invoice for acetone shipment', 'Invoice attached, 2,537.00 USD. Our Chicago terminal reweighed '
     'the shipment and reclassed it from class 55 to class 70. Reclass 312.00 USD and reweigh 75.00 USD added.', 'invoice', leg=l5['id'], order=o5['id'], invoice=inv5['id'])
vmsg(T(D(2026, 12, 18), 10), 'V01', f'Schedule change Northstar Kestrel 644W', f'Northstar Kestrel is running 6 days behind schedule after '
     f'a weather delay. New ETA Houston 31 Dec for BL {s6["id"]}.', 'eta_change', bl=s6['id'])
cmsg(T(D(2026, 12, 22), 14), 'C15', 'Alkyd resin for the January run', 'Andre at Gulfline. We need the alkyd resin on our dock by 4 Jan '
     'for the first coating run of the year. Your carrier says the boat is late. What can you do?', 'customer_query', order=o6['id'], bl=s6['id'])
vmsg(T(D(2026, 12, 19), 21), 'V07', f'ISF filed late {s7["id"]}', f'The ISF for BL {s7["id"]} went in at 20:00 on 19 Dec, 18 hours '
     'before loading at Busan. The rule is 24 hours. CBP can assess 5,000 USD per late filing. The shipper sent the data late.', 'isf_late', bl=s7['id'])
assert R.getstate() == _r_state2

for i, m in enumerate(sorted(msgs, key=lambda m: (m['at'], m['from_org'], m['subject'])), 1): m['id'] = f'MSG-{i:04d}'

# ---------------------------------------------------------------- write

def clean(d): return {k: v for k, v in d.items() if not k.startswith('_')}
out_legs = []
for l in legs:
    x = clean(l); x['order'] = l['order']['id']; x['container'] = l['container']['id'] if l['container'] else None; out_legs.append(x)
out_t = []
for t in tenders:
    x = clean(t); x['leg'] = t['leg']['id']; out_t.append(x)
out_inv = []
for v in invoices:
    x = clean(v); x['ref'] = v['ref']['id'] if isinstance(v['ref'], dict) else v['ref']; out_inv.append(x)
out_bl = []
for b in bls:
    x = clean(b); x['order'] = b['order']['id'] if b['order'] else None; out_bl.append(x)
out_c = [clean(c) for c in conts]
out_h = [clean(h) for h in holds]

STORIES = {
    's1': dict(title='TSCA hold at Houston', bl=s1['id'], order=o1['id'], containers=[c['id'] for c in conts if c['bl'] == s1['id']]),
    's2': dict(title='Q4 tender rejections, Houston to Midland', carrier='V14', lane='L04', orders=[x['order']['id'] for x in SY['s2']],
               legs=[x['leg']['id'] for x in SY['s2']], rejected=[x['order']['id'] for x in SY['s2'] if x['lonestar'] == 'rejected']),
    's3': dict(title='Hormuz lane', bl=s3['id'], order=o3['id'], lane='L07'),
    's4': dict(title='ISO tank empty returned late', bl=s4['id'], container=c4['id']),
    's5': dict(title='LTL reclass', order=o5['id'], leg=l5['id'], invoice=inv5['id']),
    's6': dict(title='Customer at risk', bl=s6['id'], order=o6['id']),
    's7': dict(title='ISF late', bl=s7['id']),
}
STOCK = {'W-HOU': [dict(product='PR19', kg=18000, note='90 drums ATMP phosphonate'), dict(product='PR05', kg=9600, note='48 drums alkyd resin'),
                   dict(product='PR07', kg=0, note='Tank storage empty, triazine ships tank to tank'), dict(product='PR01', kg=12000, note='60 drums AEEA')],
         'W-CHI': [dict(product='PR15', kg=14000, note='PPG in tank storage')]}
db = {
    'meta': {'seed_as_of': AS_OF.isoformat(), 'now': iso(NOW), 'from': START.isoformat(), 'isDemo': True, 'seed': SEED,
             'company': 'Mstack (demo)', 'stories': STORIES, 'note': 'FICTIONAL demo data. Ports and city coordinates are real; every company, person, '
             'BL, container, vessel and number is invented. Not Mstack data.'},
    'sites': [dict(id=s[0], kind=s[1], name=s[2], city=s[3], region=s[4], code=s[5], lat=s[6], lng=s[7], vendor=s[8],
                   stock=STOCK.get(s[0], [])) for s in SITES],
    'nodes': [dict(id=k, name=v[0], sites=v[1], code=NODE_CODE.get(k, k)) for k, v in NODES.items()],
    'customers': [dict(id=c[0], name=c[1], node=c[2], site=c[3], priority=c[4], dock_open=c[5], dock_close=c[6], contact=c[7]) for c in CUSTOMERS],
    'lanes': [dict(id=l[0], name=lane_name(l[0]), origin=l[1], port=l[2], node=l[3], devan_site=l[4], products=l[5], status=l[8],
                   launch=LAUNCH.get(l[0])) for l in LANES],
    'vendors': [dict(id=v[0], name=v[1], type=v[2], scac=v[3], hazmat_classes=v[4], region=v[5], contact=v[6]) for v in VENDORS],
    'products': [dict(id=p[0], name=p[1], un=p[2], hazmat_class=p[3], pg=p[4], tsca_cert=p[5], hts=p[6], pack=p[7],
                      equipment='ISO' if p[7] == 'iso' else '20DV', usd_per_kg=p[8], origin=p[9]) for p in PRODUCTS],
    'orders': [clean(o) for o in sorted(orders, key=lambda o: o['id'])],
    'bills': sorted(out_bl, key=lambda b: (b['etd_planned'], b['id'])),
    'containers': sorted(out_c, key=lambda c: (c['bl'], c['id'])),
    'milestones': milestones,
    'documents': sorted([clean(x) for x in docs], key=lambda x: x['id']),
    'holds': sorted(out_h, key=lambda h: h['id']),
    'truck_legs': sorted(out_legs, key=lambda l: l['id']),
    'tenders': sorted(out_t, key=lambda t: t['id']),
    'invoices': sorted(out_inv, key=lambda x: x['id']),
    'messages': sorted(msgs, key=lambda m: m['id']),
    'issues': [], 'flags': [], 'outbox': [], 'activity': [], 'windows': [], 'settings': {},
}
os.makedirs(os.path.dirname(OUT), exist_ok=True)
json.dump(db, open(OUT, 'w'), separators=(',', ':'))
counts = {k: len(v) for k, v in db.items() if isinstance(v, list)}
print(json.dumps(counts), 'random', RANDOM, 'MB', round(os.path.getsize(OUT) / 1e6, 2))
