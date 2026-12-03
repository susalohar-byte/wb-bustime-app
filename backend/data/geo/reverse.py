#!/usr/bin/env python3
"""
Looks up the block (sub-district, OSM admin_level 6) of every located stop with the Overpass API
(data © OpenStreetMap contributors, ODbL). One small query per stop, cached in stop-areas.json.
Usage: python3 reverse.py
"""
import json, os, re, time, urllib.parse, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
COORDS = os.path.join(HERE, 'stop-coords.json')
OUT = os.path.join(HERE, 'stop-areas.json')
HOSTS = ['https://overpass.kumi.systems/api/interpreter', 'https://overpass-api.de/api/interpreter']
UA = 'bus-timetable-geocoder/1.0'

def clean(block):
    if not block: return None
    b = re.sub(r'\s*(community development block|cd block|block|subdivision)\s*$', '', block, flags=re.I).strip()
    return re.sub(r'\s*-\s*', '-', b) or None   # "Manbazar - I" -> "Manbazar-I"

def lookup(lat, lng):
    q = f'[out:json][timeout:25];is_in({lat},{lng})->.a;area.a[boundary=administrative][admin_level~"^(5|6)$"];out tags;'
    for attempt in range(4):
        host = HOSTS[attempt % len(HOSTS)]
        try:
            req = urllib.request.Request(host, data=urllib.parse.urlencode({'data': q}).encode(), headers={'User-Agent': UA})
            with urllib.request.urlopen(req, timeout=60) as r:
                els = json.loads(r.read().decode())['elements']
            time.sleep(1.0)
            by = {e['tags'].get('admin_level'): (e['tags'].get('name:en') or e['tags'].get('name')) for e in els}
            return {'block': clean(by.get('6')), 'district': by.get('5')}
        except Exception:
            time.sleep(3 + attempt * 3)
    return None

def main():
    coords = json.load(open(COORDS, encoding='utf-8'))
    cache = json.load(open(OUT, encoding='utf-8')) if os.path.exists(OUT) else {}
    todo = [k for k, v in coords.items() if v and k not in cache]
    for i, k in enumerate(todo):
        hit = lookup(coords[k]['lat'], coords[k]['lng'])
        if hit: cache[k] = hit
        if i % 20 == 0: json.dump(cache, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=0, sort_keys=True)
    json.dump(cache, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=0, sort_keys=True)
    print(f'{len(cache)} of {sum(1 for v in coords.values() if v)} stops have an area')

if __name__ == '__main__':
    main()
