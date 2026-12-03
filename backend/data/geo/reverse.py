#!/usr/bin/env python3
"""
Looks up the block (sub-district) and PIN code of every located stop with OpenStreetMap Nominatim
reverse geocoding (data © OpenStreetMap contributors, ODbL). At most 1 request / 1.5 s; failed
look-ups are retried on later passes. Cached in stop-areas.json, so re-runs only fetch what is missing.
Usage: python3 reverse.py
"""
import json, os, re, time, urllib.parse, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
COORDS = os.path.join(HERE, 'stop-coords.json')
OUT = os.path.join(HERE, 'stop-areas.json')
UA = 'bus-timetable-geocoder/1.0'

def clean(block):
    if not block: return None
    b = re.sub(r'\s*(community development block|cd block|block|subdivision)\s*$', '', block, flags=re.I).strip()
    return re.sub(r'\s*-\s*', '-', b) or None   # "Manbazar - I" -> "Manbazar-I"

def lookup(lat, lng):
    url = 'https://nominatim.openstreetmap.org/reverse?' + urllib.parse.urlencode(
        {'lat': lat, 'lon': lng, 'format': 'json', 'zoom': 14, 'accept-language': 'en'})
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA}), timeout=30) as r:
            a = json.loads(r.read().decode()).get('address', {})
        return {'block': clean(a.get('county')), 'district': a.get('state_district'), 'pincode': a.get('postcode')}
    except Exception:
        return None
    finally:
        time.sleep(1.6)

def main():
    coords = json.load(open(COORDS, encoding='utf-8'))
    cache = json.load(open(OUT, encoding='utf-8')) if os.path.exists(OUT) else {}
    for _ in range(12):
        todo = [k for k, v in coords.items() if v and k not in cache]
        if not todo: break
        for i, k in enumerate(todo):
            hit = lookup(coords[k]['lat'], coords[k]['lng'])
            if hit: cache[k] = hit
            if i % 10 == 0: json.dump(cache, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=0, sort_keys=True)
        json.dump(cache, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=0, sort_keys=True)
    print(f'{len(cache)} of {sum(1 for v in coords.values() if v)} stops have an area')

if __name__ == '__main__':
    main()
