#!/usr/bin/env python3
"""
Convert the official NBSTC route list (https://nbstc.in/uploads/routes_pdf/Bus295594192Routes.pdf,
extracted to source-nbstc-routes-pdf.md on 2026-11-29) into the admin panel's CSV import format.

The source lists, per bus: From, To, Via, and the DEPARTURE time at the origin only.
Intermediate/arrival times are NOT published, so they are left blank (the app shows
"time not listed") — nothing is estimated or invented.

Usage: python3 convert.py   → writes nbstc-routes.csv and prints a report.
"""
import csv, re, os, collections

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, 'source-nbstc-routes-pdf.md')
OUT = os.path.join(HERE, 'nbstc-routes.csv')
SOURCE_LABEL = 'NBSTC route list PDF (nbstc.in), fetched 2026-11-29'

# Codes for town-service loops / depots that are not places a passenger can search for.
SKIP = re.compile(r'^(city\s*\d|njp-gb-mm city|panitanki-\d+)', re.I)

# Spelling / variant fixes → canonical name.  (key is lower-case, stripped)
CANON = {
    'coochbehar': 'Cooch Behar', 'cooch behar-ac': 'Cooch Behar', 'coochbehar n/mtb': 'Cooch Behar',
    'up cooch behar': 'Cooch Behar', 'dn cooch behar': 'Cooch Behar',
    'tncbt, siliguri': 'Siliguri', 'siliguri mm': 'Siliguri', 'siliguri (n/o)': 'Siliguri',
    'siliguri-courtmore': 'Siliguri', 'siliguri-hili': 'Siliguri',
    'siliguri njp': 'New Jalpaiguri (NJP)', 'siliguri-njp': 'New Jalpaiguri (NJP)',
    'berhampur': 'Berhampore', 'krishnagar': 'Krishnanagar', 'rasakhawa': 'Rasakhowa',
    'haldbari': 'Haldibari', 'halidibari': 'Haldibari', 'barabisha': 'Barobisha',
    'raghunatganj': 'Raghunathganj', 'kaliyaganj': 'Kaliaganj', 'kaliaganj n/o': 'Kaliaganj',
    'joygain': 'Jaigaon', 'jaigaon (n/o)': 'Jaigaon', 'islampur (n/o)': 'Islampur',
    'kolkata ac': 'Kolkata', 'kolkata rkt': 'Kolkata', 'malbazar depot': 'Malbazar',
    'mekhliganj n/o': 'Mekhliganj', 'pachthupi n/o': 'Pachthupi', 'sitai (n/o)': 'Sitai',
    'airport': 'Bagdogra Airport', 'medical': 'North Bengal Medical College', 'naxalbari-1': 'Naxalbari',
    'gazal': 'Gazole', 'jiyaganj': 'Jiaganj', 'nodia': '',  # "Nodia" = Nadia district, not a stop
}

# district + Bengali name, only where certain
INFO = {
    'Cooch Behar': ('Cooch Behar', 'কোচবিহার'), 'Tufanganj': ('Cooch Behar', 'তুফানগঞ্জ'), 'Dinhata': ('Cooch Behar', 'দিনহাটা'),
    'Mathabhanga': ('Cooch Behar', 'মাথাভাঙ্গা'), 'Mekhliganj': ('Cooch Behar', 'মেখলিগঞ্জ'), 'Haldibari': ('Cooch Behar', 'হলদিবাড়ি'),
    'Sitai': ('Cooch Behar', 'সিতাই'), 'Dewanhat': ('Cooch Behar', 'দেওয়ানহাট'), 'Choudhuri Hat': ('Cooch Behar', None),
    'Siliguri': ('Darjeeling', 'শিলিগুড়ি'), 'Darjeeling': ('Darjeeling', 'দার্জিলিং'), 'Bagdogra': ('Darjeeling', 'বাগডোগরা'),
    'Bagdogra Airport': ('Darjeeling', 'বাগডোগরা বিমানবন্দর'), 'Naxalbari': ('Darjeeling', 'নকশালবাড়ি'), 'Kharibari': ('Darjeeling', 'খড়িবাড়ি'),
    'Mirik': ('Darjeeling', 'মিরিক'), 'Sukna': ('Darjeeling', 'শুকনা'), 'North Bengal Medical College': ('Darjeeling', 'উত্তরবঙ্গ মেডিকেল কলেজ'),
    'New Jalpaiguri (NJP)': ('Jalpaiguri', 'নিউ জলপাইগুড়ি'), 'Jalpaiguri': ('Jalpaiguri', 'জলপাইগুড়ি'), 'Maynaguri': ('Jalpaiguri', 'ময়নাগুড়ি'),
    'Dhupguri': ('Jalpaiguri', 'ধূপগুড়ি'), 'Malbazar': ('Jalpaiguri', 'মালবাজার'), 'Odlabari': ('Jalpaiguri', 'ওদলাবাড়ি'),
    'Alipurduar': ('Alipurduar', 'আলিপুরদুয়ার'), 'Falakata': ('Alipurduar', 'ফালাকাটা'), 'Birpara': ('Alipurduar', 'বীরপাড়া'),
    'Hasimara': ('Alipurduar', 'হাসিমারা'), 'Jaigaon': ('Alipurduar', 'জয়গাঁ'), 'Barobisha': ('Alipurduar', 'বারবিশা'),
    'Kalimpong': ('Kalimpong', 'কালিম্পং'), 'Garubathan': ('Kalimpong', 'গরুবাথান'), 'Delo': ('Kalimpong', None),
    'Islampur': ('Uttar Dinajpur', 'ইসলামপুর'), 'Raiganj': ('Uttar Dinajpur', 'রায়গঞ্জ'), 'Kaliaganj': ('Uttar Dinajpur', 'কালিয়াগঞ্জ'),
    'Dalkhola': ('Uttar Dinajpur', 'ডালখোলা'), 'Rasakhowa': ('Uttar Dinajpur', None), 'Chakulia': ('Uttar Dinajpur', None),
    'Balurghat': ('Dakshin Dinajpur', 'বালুরঘাট'), 'Gangarampur': ('Dakshin Dinajpur', 'গঙ্গারামপুর'), 'Buniadpur': ('Dakshin Dinajpur', 'বুনিয়াদপুর'),
    'Tapan': ('Dakshin Dinajpur', 'তপন'), 'Hili': ('Dakshin Dinajpur', 'হিলি'), 'Harirampur': ('Dakshin Dinajpur', None),
    'Malda': ('Malda', 'মালদা'), 'Chanchal': ('Malda', 'চাঁচল'), 'Gazole': ('Malda', 'গাজোল'), 'Harishchandrapur': ('Malda', 'হরিশ্চন্দ্রপুর'),
    'Berhampore': ('Murshidabad', 'বহরমপুর'), 'Farakka': ('Murshidabad', 'ফারাক্কা'), 'Jiaganj': ('Murshidabad', 'জিয়াগঞ্জ'),
    'Kandi': ('Murshidabad', 'কান্দি'), 'Beldanga': ('Murshidabad', 'বেলডাঙা'), 'Raghunathganj': ('Murshidabad', 'রঘুনাথগঞ্জ'),
    'Sagardighi': ('Murshidabad', 'সাগরদিঘি'), 'Samserganj': ('Murshidabad', 'সামশেরগঞ্জ'), 'Bharatpur': ('Murshidabad', None),
    'Omarpur': ('Murshidabad', None), 'Krishnanagar': ('Nadia', 'কৃষ্ণনগর'), 'Suri': ('Birbhum', 'সিউড়ি'), 'Tarapith': ('Birbhum', 'তারাপীঠ'),
    'Kolkata': ('Kolkata', 'কলকাতা'), 'Ultadanga': ('Kolkata', 'উল্টোডাঙা'), 'Barasat': ('North 24 Parganas', 'বারাসাত'),
    'Asansol': ('Paschim Bardhaman', 'আসানসোল'), 'Bardhaman': ('Purba Bardhaman', 'বর্ধমান'), 'Kalna': ('Purba Bardhaman', 'কালনা'),
    'Kharagpur': ('Paschim Medinipur', 'খড়্গপুর'),
    'Gangtok': ('Sikkim', 'গ্যাংটক'), 'Ranchi': ('Jharkhand', 'রাঁচি'), 'Dhubri': ('Assam', 'ধুবড়ি'), 'Bongaigaon': ('Assam', 'বঙ্গাইগাঁও'),
}

def canon(raw: str) -> str:
    s = re.sub(r'\s+', ' ', raw.strip())
    if not s:
        return ''
    k = s.lower()
    if k in CANON:
        return CANON[k]
    s = re.sub(r'\s*\(N/O\)$|\s+N/O$', '', s, flags=re.I)
    # Title-case ALL-CAPS names
    if s.isupper():
        s = ' '.join(w.capitalize() for w in s.split(' '))
    return CANON.get(s.lower(), s)

def parse_time(raw: str):
    t = raw.strip().lower().replace('noon', 'pm').replace('.', ':')
    m = re.match(r'^(\d{1,2}):(\d{2})\s*(am|pm)$', t)
    if not m:
        return None
    h, mi, ap = int(m.group(1)), int(m.group(2)), m.group(3)
    if h == 12:
        h = 0
    if ap == 'pm':
        h += 12
    return f'{h:02d}:{mi:02d}'

def main():
    rows = []
    for line in open(SRC, encoding='utf-8'):
        c = [x.strip() for x in line.strip().strip('|').split('|')]
        if not c or not re.match(r'^\d+\)?$', c[0]):
            continue
        sn = int(c[0].rstrip(')'))
        if len(c) >= 5:
            rows.append((sn, c[1], c[2], c[3], c[4]))
        elif len(c) == 4:  # a block of the PDF has no "Via" column
            rows.append((sn, c[1], c[2], '', c[3]))

    report = collections.Counter()
    out = []
    for sn, frm, to, via, tm in rows:
        raw_all = f'{frm} {to}'.upper()
        if SKIP.match(frm) or SKIP.match(to) or not frm or not to:
            report['skipped: local/town service code or empty'] += 1
            continue
        # "Sitai - Siliguri" style destinations: final stop is the last part, first part is via
        if ' - ' in to:
            a, b = [x.strip() for x in to.split(' - ', 1)]
            via, to = (via or a), b
        bus_type = 'govt'
        if 'AC' in re.findall(r'\bAC\b', raw_all) or raw_all.endswith('-AC'):
            bus_type = 'ac'
        elif 'RKT' in raw_all:
            bus_type = 'express'
        f, t, v = canon(frm), canon(to), canon(via)
        if f == t:
            report['skipped: from == to after cleaning'] += 1
            continue
        if v in (f, t):
            v = ''
        hhmm = parse_time(tm) if tm else None
        # SN 17 is printed "12:00 AM" between 11:40 AM and 12:20 PM — clearly noon.
        if sn == 17 and hhmm == '00:00':
            hhmm = '12:00'
            report['fixed: 12:00 AM → 12:00 PM (SN 17)'] += 1
        if tm and not hhmm:
            report[f'unparsed time kept blank: {tm!r}'] += 1
        if not tm:
            report['no departure time in source'] += 1
        route = f'{f} – {t}' + (f' (via {v})' if v else '')
        stops = [f] + ([v] if v else []) + [t]
        for i, s in enumerate(stops):
            d, bn = INFO.get(s, (None, None))
            out.append({
                'trip_key': f'NBSTC-{sn}',
                'route_name': route,
                'bus_name': 'NBSTC',
                'bus_type': bus_type,
                'operator': 'NBSTC',
                'direction': 'up',
                'days': '',  # not published; treated as daily
                'stop_name': s,
                'stop_name_bn': bn or '',
                'district': d or '',
                'time': hhmm if (i == 0 and hhmm) else '',
            })
        report['trips'] += 1
    with open(OUT, 'w', newline='', encoding='utf-8') as fh:
        w = csv.DictWriter(fh, fieldnames=list(out[0].keys()))
        w.writeheader()
        w.writerows(out)
    names = sorted({r['stop_name'] for r in out})
    no_district = sorted({r['stop_name'] for r in out if not r['district']})
    print(f'source rows: {len(rows)}  →  csv rows: {len(out)}')
    for k, v in sorted(report.items()):
        print(f'  {k}: {v}')
    print(f'stops: {len(names)}  (without district: {len(no_district)})')
    print('  no district:', ', '.join(no_district))
    print('routes:', len({r["route_name"] for r in out}))

if __name__ == '__main__':
    main()
