#!/usr/bin/env python3
"""
Upload routes.json (route skeletons: ordered stoppages, NO buses/timings) through the admin API.
Usage: API=https://your-site ADMIN_EMAIL=.. ADMIN_PASSWORD=.. python3 import_skeleton.py
Idempotent: routes that already exist (same code) are skipped; stops are matched by name.
offset_min is estimated at 2 min/km so that "auto-generate times" in the admin gives a
starting point — every generated time must be checked against the real bus.
"""
import json, os, sys, time, urllib.request, urllib.error

API = os.environ['API'].rstrip('/')
HERE = os.path.dirname(os.path.abspath(__file__))

def call(method, path, body=None, token=None):
    req = urllib.request.Request(API + path, method=method, data=json.dumps(body).encode() if body is not None else None)
    req.add_header('content-type', 'application/json')
    req.add_header('user-agent', 'wb-bustime-import/1.0')
    if token: req.add_header('authorization', 'Bearer ' + token)
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=40) as r:
                return json.loads(r.read().decode())
        except urllib.error.HTTPError as e:
            msg = e.read().decode()[:200]
            if e.code in (429, 500, 502, 503) and attempt < 3:
                time.sleep(3 * (attempt + 1)); continue
            raise RuntimeError(f'{method} {path}: {e.code} {msg}')

def main():
    tok = call('POST', '/api/admin/login', {'email': os.environ['ADMIN_EMAIL'], 'password': os.environ['ADMIN_PASSWORD']})['token']
    routes = json.load(open(os.path.join(HERE, 'routes.json'), encoding='utf-8'))
    existing = call('GET', '/api/admin/stops?limit=5000', token=tok)['rows']
    by_name = {}
    for s in existing: by_name.setdefault(s['name'].strip().lower(), []).append(s)
    have_codes = {(r.get('code') or '').upper() for r in call('GET', '/api/admin/routes', token=tok)}
    made_stops = made_routes = skipped = 0

    def stop_id(st):
        nonlocal made_stops
        cands = by_name.get(st['name'].strip().lower(), [])
        for c in cands:
            if (c.get('district') or '').lower() == (st.get('district') or '').lower(): return c['id']
        if len(cands) == 1 and not cands[0].get('district'):
            call('PATCH', f"/api/admin/stops/{cands[0]['id']}", {'district': st.get('district'), 'name_bn': cands[0].get('name_bn') or st.get('name_bn')}, tok)
            cands[0]['district'] = st.get('district'); return cands[0]['id']
        if len(cands) == 1: return cands[0]['id']   # same town, district label differs
        new = call('POST', '/api/admin/stops', {'name': st['name'], 'name_bn': st.get('name_bn'), 'district': st.get('district')}, tok)
        by_name.setdefault(st['name'].strip().lower(), []).append(new); made_stops += 1
        return new['id']

    for r in routes:
        if r['code'].upper() in have_codes: skipped += 1; continue
        rows = [{'stop_id': stop_id(s), 'offset_min': int(round(s['km'] * 2)), 'distance_km': s['km']} for s in r['stops']]
        note = 'Stoppage list from road geography (%s; confidence: %s). Bus timings not added yet — verify before use.' % (r.get('source', ''), r.get('confidence', ''))
        route = call('POST', '/api/admin/routes', {'code': r['code'], 'name': r['name'], 'name_bn': r.get('name_bn'), 'description': note[:1900]}, tok)
        try:
            call('PUT', f"/api/admin/routes/{route['id']}/stops", {'rows': rows}, tok)
        except Exception as e:
            call('DELETE', f"/api/admin/routes/{route['id']}", token=tok)
            print('FAILED', r['code'], e); continue
        made_routes += 1
    print(f'routes created: {made_routes}, skipped (already there): {skipped}, stops created: {made_stops}')
    print(call('GET', '/api/admin/stats', token=tok))

if __name__ == '__main__':
    main()
