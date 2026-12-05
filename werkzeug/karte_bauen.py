# Erzeugt app/data/karte-ch.json aus Natural-Earth-Daten.
# Alles ist vorprojiziert (gleiche Abbildung wie karte-ersatz.js) und als
# SVG-Pfad gespeichert: der Browser rechnet nichts, die Datei bleibt klein.
import json, math, os, sys

GEO = sys.argv[1]
ZIEL = sys.argv[2]
ORTE_KARTE = sys.argv[3]

BREIT, HOCH = 1000.0, 639.31
LON0, LON1 = 5.968055, 10.488913
MY0, MY1 = 51.68060275181117, 54.570821716793674

mercY = lambda lat: (180 / math.pi) * math.log(math.tan(math.pi / 4 + math.radians(lat) / 2))
def pr(lon, lat):
    return (((lon - LON0) / (LON1 - LON0)) * BREIT, ((MY1 - mercY(lat)) / (MY1 - MY0)) * HOCH)

# Rahmen mit Luft: beim Hineinzoomen bleibt der Rand gedeckt.
RX0, RY0, RX1, RY1 = -260.0, -200.0, 1260.0, 840.0

def lade(name):
    with open(os.path.join(GEO, name + '.geojson')) as f:
        return json.load(f)['features']

def ringe(geom):
    t, c = geom['type'], geom['coordinates']
    if t == 'Polygon': return [c[0]] + c[1:]
    if t == 'MultiPolygon': return [r for p in c for r in p]
    if t == 'LineString': return [c]
    if t == 'MultiLineString': return list(c)
    return []

def kasten(geom):
    xs, ys = [], []
    def w(c):
        if not c: return
        if isinstance(c[0], (int, float)): xs.append(c[0]); ys.append(c[1])
        else:
            for x in c: w(x)
    w(geom['coordinates'])
    if not xs: return None
    return min(xs), min(ys), max(xs), max(ys)

def nah(geom, luft=0.6):
    k = kasten(geom)
    if not k: return False
    x0, y0, x1, y1 = k
    return x1 > LON0 - luft and x0 < LON1 + luft and y1 > 45.8 - luft and y0 < 47.81 + luft

# ---------- Vereinfachen ----------

def dp(pts, tol):
    if len(pts) < 3: return pts
    def rec(a, b):
        ax, ay = pts[a]; bx, by = pts[b]
        dx, dy = bx - ax, by - ay
        nn = dx * dx + dy * dy
        weit, wi = -1.0, a
        for i in range(a + 1, b):
            px, py = pts[i]
            if nn == 0: d = math.hypot(px - ax, py - ay)
            else:
                t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / nn))
                d = math.hypot(px - (ax + t * dx), py - (ay + t * dy))
            if d > weit: weit, wi = d, i
        if weit <= tol: return [pts[a]]
        return rec(a, wi) + rec(wi, b)
    sys.setrecursionlimit(20000)
    return rec(0, len(pts) - 1) + [pts[-1]]

# ---------- Zuschneiden ----------

def clip_flaeche(pts):
    # Sutherland-Hodgman gegen das Rechteck.
    for seite in range(4):
        if not pts: return pts
        raus = []
        innen = lambda p: (p[0] >= RX0, p[0] <= RX1, p[1] >= RY0, p[1] <= RY1)[seite]
        schnitt = lambda a, b: (
            (RX0, a[1] + (b[1] - a[1]) * (RX0 - a[0]) / (b[0] - a[0])) if seite == 0 else
            (RX1, a[1] + (b[1] - a[1]) * (RX1 - a[0]) / (b[0] - a[0])) if seite == 1 else
            (a[0] + (b[0] - a[0]) * (RY0 - a[1]) / (b[1] - a[1]), RY0) if seite == 2 else
            (a[0] + (b[0] - a[0]) * (RY1 - a[1]) / (b[1] - a[1]), RY1))
        for i, b in enumerate(pts):
            a = pts[i - 1]
            ia, ib = innen(a), innen(b)
            if ib:
                if not ia: raus.append(schnitt(a, b))
                raus.append(b)
            elif ia:
                raus.append(schnitt(a, b))
        pts = raus
    return pts

def clip_linie(pts):
    # Nur ganze Stuecke behalten, die den Rahmen beruehren.
    aus, lauf = [], []
    for p in pts:
        if RX0 <= p[0] <= RX1 and RY0 <= p[1] <= RY1: lauf.append(p)
        else:
            if len(lauf) > 1: aus.append(lauf)
            lauf = []
    if len(lauf) > 1: aus.append(lauf)
    return aus

# ---------- Pfade ----------

def z(v): return ('%.1f' % v).rstrip('0').rstrip('.')

def pfad(stuecke, zu):
    teile = []
    for s in stuecke:
        if len(s) < 2: continue
        teile.append('M' + z(s[0][0]) + ' ' + z(s[0][1]) + 'L' + 'L'.join(z(x) + ' ' + z(y) for x, y in s[1:]) + ('Z' if zu else ''))
    return ''.join(teile)

def flaeche(geoms, tol):
    stuecke = []
    for g in geoms:
        for r in ringe(g):
            p = clip_flaeche([pr(*c[:2]) for c in r])
            if len(p) > 2: stuecke.append(dp(p, tol))
    return pfad(stuecke, True)

def linie(geoms, tol):
    stuecke = []
    for g in geoms:
        for r in ringe(g):
            for p in clip_linie([pr(*c[:2]) for c in r]):
                if len(p) > 1: stuecke.append(dp(p, tol))
    return pfad(stuecke, False)

# ---------- Daten ----------

laender = lade('ne_10m_admin_0_countries')
ch = [f['geometry'] for f in laender if f['properties'].get('ADM0_A3') == 'CHE']
nachbarn = [f['geometry'] for f in laender
            if f['properties'].get('ADM0_A3') != 'CHE' and nah(f['geometry'], 1.2)]

kantone = lade('ne_10m_admin_1_states_provinces')
kt = [f for f in kantone if f['properties'].get('adm0_a3') == 'CHE']

SEENAMEN = {
    'Lake Geneva': 'Lac Léman', 'Neuchâtel': 'Lac de Neuchâtel', 'MURTENSEE': 'Murtensee',
    'Lago di Lugano - Ceresio': 'Lago di Lugano'
}
# Nur Seen, die zur Schweiz gehoeren, tragen einen Namen. Die uebrigen
# bleiben blaue Flaechen: eine Karte der Schweiz beschriftet Italien nicht.
SCHWEIZER_SEEN = {
    'Lac Léman', 'Bodensee', 'Lago Maggiore', 'Lago di Lugano', 'Vierwaldstättersee',
    'Zürichsee', 'Lac de Neuchâtel', 'Bielersee', 'Murtensee', 'Thunersee',
    'Brienzersee', 'Zugersee', 'Walensee', 'Sempachersee', 'Greifensee', 'Ägerisee'
}

seen_g, seen_n = [], []
for name in ('ne_10m_lakes', 'ne_10m_lakes_europe'):
    for f in lade(name):
        if f['geometry']['type'] not in ('Polygon', 'MultiPolygon') or not nah(f['geometry'], 0.1): continue
        seen_g.append(f['geometry'])
        n = f['properties'].get('name') or f['properties'].get('name_alt')
        x0, y0, x1, y1 = kasten(f['geometry'])
        if n and (x1 - x0) * (y1 - y0) > 0.0012:
            n = SEENAMEN.get(n.strip(), n.strip())
            # Natural Earth nennt den Lago Maggiore faelschlich Lago di Como.
            if n == 'Lago di Como' and x1 < 8.95: n = 'Lago Maggiore'
            if n not in SCHWEIZER_SEEN: continue
            if any(e[0] == n for e in seen_n): continue
            mx, my = pr((x0 + x1) / 2, (y0 + y1) / 2)
            seen_n.append([n, round(mx, 1), round(my, 1)])

fluesse = []
for name in ('ne_10m_rivers_lake_centerlines', 'ne_10m_rivers_europe'):
    for f in lade(name):
        if nah(f['geometry'], 0.1): fluesse.append(f['geometry'])

# Ortsliste: von orte_bauen.py erzeugt, nach Einwohnern sortiert.
with open(ORTE_KARTE) as f:
    orte = json.load(f)

daten = {
    'breit': BREIT, 'hoch': round(HOCH, 2),
    'lon0': LON0, 'lon1': LON1, 'my0': MY0, 'my1': MY1,
    'ausland': flaeche(nachbarn, 0.6),
    'land': flaeche(ch, 0.25),
    'kantone': linie([f['geometry'] for f in kt], 0.3),
    'seen': flaeche(seen_g, 0.2),
    'seenamen': seen_n,
    'fluesse': linie(fluesse, 0.35),
    'orte': orte
}

with open(ZIEL, 'w') as f:
    json.dump(daten, f, ensure_ascii=False, separators=(',', ':'))

print('geschrieben', ZIEL, os.path.getsize(ZIEL) // 1024, 'KB')
for k in ('ausland', 'land', 'kantone', 'seen', 'fluesse'):
    print(' ', k, len(daten[k]) // 1024, 'KB')
print('  seenamen', len(seen_n), '| Orte', len(orte))
