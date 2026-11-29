#!/usr/bin/env python3
"""
Convert the SBSTC Purulia timetable from the Purulia district website (2022 archive)
into the admin CSV import format. The source gives, per bus: route name (with "via"),
departure time FROM PURULIA and arrival time at the destination. Through-buses
("Durgapur - TATA (via - Purulia)") start elsewhere; their origin time is not published
and is left blank. Nothing is estimated.
Usage: python3 convert.py  → purulia-routes.csv
"""
import csv, os, re

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, 'source-purulia-gov-2022.md')
OUT = os.path.join(HERE, 'purulia-routes.csv')
SOURCE = 'Purulia district website timetable (SBSTC), archived 2022-06-18 — timings may have changed'

CANON = {'tata': 'Jamshedpur (Tatanagar)', 'burdwan': 'Bardhaman', 'berhampur': 'Berhampore',
         'krisnanagar': 'Krishnanagar', 'midnapur': 'Medinipur', 'joyrambati': 'Joyrambati'}
INFO = {  # district, Bengali (district names match the NBSTC import so stops are shared)
    'Purulia': ('Purulia', 'পুরুলিয়া'), 'Bankura': ('Bankura', 'বাঁকুড়া'), 'Sonamukhi': ('Bankura', 'সোনামুখী'),
    'Saltora': ('Bankura', 'শালতোড়া'), 'Joyrambati': ('Bankura', 'জয়রামবাটী'), 'Arambagh': ('Hooghly', 'আরামবাগ'),
    'Asansol': ('Paschim Bardhaman', 'আসানসোল'), 'Durgapur': ('Paschim Bardhaman', 'দুর্গাপুর'),
    'Bardhaman': ('Purba Bardhaman', 'বর্ধমান'), 'Medinipur': ('Paschim Medinipur', 'মেদিনীপুর'),
    'Jamshedpur (Tatanagar)': ('Jharkhand', 'জামশেদপুর (টাটানগর)'), 'Kolkata': ('Kolkata', 'কলকাতা'),
    'Malda': ('Malda', 'মালদা'), 'Berhampore': ('Murshidabad', 'বহরমপুর'), 'Farakka': ('Murshidabad', 'ফারাক্কা'),
    'Krishnanagar': ('Nadia', 'কৃষ্ণনগর'),
}

def canon(s):
    s = re.sub(r'\s+', ' ', s.strip().strip(',').strip())
    return CANON.get(s.lower(), s)

def hhmm(raw):
    m = re.match(r'^\s*(\d{1,2})[.:](\d{2})', raw or '')
    return f'{int(m.group(1)):02d}:{m.group(2)}' if m else ''

def main():
    out, n = [], 0
    for line in open(SRC, encoding='utf-8'):
        if not line.startswith('| '):
            continue
        name, dep, arr = [c.strip() for c in line.strip().strip('|').split('|')][:3]
        m = re.match(r'^(.*?)\s*-\s*(.*?)\s*(?:\(\s*via\s*-?\s*(.*?)\)|$)\s*(?:\(\d\))?\s*,?$', name, re.I)
        if not m:
            print('UNPARSED', name); continue
        a, rest, via = m.group(1), m.group(2), m.group(3) or ''
        # named express services: "Kolkata Jhumur Express"
        bus = 'SBSTC'
        em = re.match(r'^(.*?)\s+(\w+ Express)$', rest.strip())
        if em:
            rest, bus = em.group(1), f'SBSTC {em.group(2)}'
        rest = re.sub(r'\s*\(\d\)\s*$', '', rest)
        origin, dest = canon(a), canon(rest)
        vias = [canon(v) for v in via.split(',') if v.strip() and v.strip() != '.']
        vias = [v.rstrip('.') for v in vias]
        d, ar = hhmm(dep), hhmm(arr)
        if origin == 'Purulia':
            stops = [('Purulia', d)] + [(v, '') for v in vias] + [(dest, ar)]
        else:  # through bus "X - Y (via - Purulia)": time given is at Purulia
            mid = [v for v in vias if v != 'Purulia']
            stops = [(origin, '')] + [(v, '') for v in mid] + [('Purulia', d), (dest, ar)]
        n += 1
        route = f'{stops[0][0]} – {stops[-1][0]}' + (f' (via {", ".join(s for s, _ in stops[1:-1])})' if len(stops) > 2 else '')
        for s, t in stops:
            dist, bn = INFO.get(s, ('', ''))
            out.append({'trip_key': f'PRL-{n}', 'route_name': route, 'bus_name': bus, 'bus_type': 'govt', 'operator': 'SBSTC',
                        'direction': 'up', 'days': '', 'stop_name': s, 'stop_name_bn': bn, 'district': dist, 'time': t})
    with open(OUT, 'w', newline='', encoding='utf-8') as fh:
        w = csv.DictWriter(fh, fieldnames=list(out[0].keys())); w.writeheader(); w.writerows(out)
    print(f'{n} buses, {len(out)} rows, routes: {len({r["route_name"] for r in out})}')
    print('stops without district:', sorted({r['stop_name'] for r in out if not r['district']}))

if __name__ == '__main__':
    main()
