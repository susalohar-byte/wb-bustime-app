#!/usr/bin/env python3
"""
Geocode stops with OpenStreetMap Nominatim (data © OpenStreetMap contributors, ODbL).
1 request/second as required by the usage policy. Results are cached in stop-coords.json
(keyed "name|district") so re-runs only look up new stops.
Usage: python3 geocode.py stops.json   (stops.json = output of GET /api/stops)
"""
import json, os, sys, time, urllib.parse, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'stop-coords.json')
UA = 'wb-bustime-geocoder/1.0 (West Bengal bus timetable app)'
# generous box around West Bengal + neighbouring towns served by its buses
BOX = (20.5, 28.3, 84.5, 91.0)  # lat min, lat max, lng min, lng max
STATES = {'Jharkhand', 'Assam', 'Sikkim', 'Bihar', 'Odisha'}
ALIASES = {'Kolkata (Esplanade)': 'Esplanade, Kolkata', 'New Jalpaiguri (NJP)': 'New Jalpaiguri', 'Jamshedpur (Tatanagar)': 'Jamshedpur',
           'North Bengal Medical College': 'North Bengal Medical College, Siliguri', 'Bagdogra Airport': 'Bagdogra Airport'}

def lookup(q):
    url = 'https://nominatim.openstreetmap.org/search?' + urllib.parse.urlencode({'q': q, 'format': 'json', 'limit': 1, 'countrycodes': 'in'})
    req = urllib.request.Request(url, headers={'User-Agent': UA})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            res = json.loads(r.read().decode())
    except Exception:
        return None
    finally:
        time.sleep(1.1)
    if not res: return None
    lat, lng = float(res[0]['lat']), float(res[0]['lon'])
    if not (BOX[0] <= lat <= BOX[1] and BOX[2] <= lng <= BOX[3]): return None
    return round(lat, 5), round(lng, 5)

def main():
    stops = json.load(open(sys.argv[1], encoding='utf-8'))
    cache = json.load(open(OUT, encoding='utf-8')) if os.path.exists(OUT) else {}
    for i, s in enumerate(stops):
        key = f"{s['name']}|{s.get('district') or ''}"
        if key in cache: continue
        name = ALIASES.get(s['name'], s['name'].split(' (')[0])
        d = s.get('district') or ''
        queries = []
        if d in STATES: queries.append(f'{name}, {d}, India')
        elif d: queries += [f'{name}, {d} district, West Bengal, India', f'{name}, West Bengal, India']
        else: queries.append(f'{name}, West Bengal, India')
        hit = None
        for q in queries:
            hit = lookup(q)
            if hit: break
        cache[key] = {'lat': hit[0], 'lng': hit[1]} if hit else None
        if i % 25 == 0: json.dump(cache, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=0, sort_keys=True)
    json.dump(cache, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=0, sort_keys=True)
    missing = sorted(k for k, v in cache.items() if not v)
    print(f'{len(cache) - len(missing)} located, {len(missing)} not found:', '; '.join(missing))

if __name__ == '__main__':
    main()
