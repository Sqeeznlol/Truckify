# Ortsliste fuer die Karte: Name, Bildkoordinaten, Gewicht.
# Positionen und Einwohnerzahlen aus GeoNames, Schreibweise wo moeglich
# aus orte.json, damit Karte und Ortssuche denselben Namen zeigen.
import json, math, sys, unicodedata

CH, ORTE, ZIEL = sys.argv[1], sys.argv[2], sys.argv[3]
BREIT, HOCH = 1000.0, 639.31
LON0, LON1 = 5.968055, 10.488913
MY0, MY1 = 51.68060275181117, 54.570821716793674
mercY = lambda lat: (180 / math.pi) * math.log(math.tan(math.pi / 4 + math.radians(lat) / 2))
pr = lambda lon, lat: (((lon - LON0) / (LON1 - LON0)) * BREIT, ((MY1 - mercY(lat)) / (MY1 - MY0)) * HOCH)

def flach(t):
    t = unicodedata.normalize('NFKD', t.lower())
    t = ''.join(c for c in t if not unicodedata.combining(c))
    for a, b in (('sankt ', 'st '), ('st. ', 'st '), ('ü', 'u'), ('ö', 'o'), ('ä', 'a'), ('-', ' ')):
        t = t.replace(a, b)
    return ' '.join(t.split())

orte = json.load(open(ORTE))
# Kantonszusatz weg: "Abtwil AG" und "Abtwil" sind derselbe Ort.
nach_name = {}
for n, kt, lat, lon, plz in orte:
    k = flach(n)
    nach_name.setdefault(k, (n, lat, lon))
    kurz = k[:-3] if k.endswith(' ' + kt.lower()) else k
    nach_name.setdefault(kurz, (n, lat, lon))

raster = {}
for n, kt, lat, lon, plz in orte:
    raster.setdefault((round(lat * 50), round(lon * 50)), []).append((n, lat, lon))

def nahe(lat, lon):
    aus = []
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            aus += raster.get((round(lat * 50) + dy, round(lon * 50) + dx), [])
    return aus

gesehen, liste = {}, []
for zeile in open(CH, encoding='utf-8'):
    f = zeile.rstrip('\n').split('\t')
    if len(f) < 15 or f[6] != 'P': continue
    if f[7] in ('PPLX', 'PPLH', 'PPLQ', 'PPLW'): continue
    name = f[1]
    if '(Kreis' in name or '(Quartier' in name: continue
    pop = int(f[14] or 0)
    if pop < 300: continue
    lat, lon = float(f[4]), float(f[5])
    if not (LON0 - 0.1 < lon < LON1 + 0.1 and 45.75 < lat < 47.85): continue

    schreib, flachn = name, flach(name)
    kandidaten = [flachn] + [flach(a) for a in f[3].split(',') if a]
    treffer = None
    for k in kandidaten:
        t = nach_name.get(k)
        if t and math.hypot((t[1] - lat) * 111, (t[2] - lon) * 76) < 6: treffer = t; break
    if treffer: schreib = treffer[0]
    else:
        nah = [o for o in nahe(lat, lon) if math.hypot((o[1] - lat) * 111, (o[2] - lon) * 76) < 1.2]
        if nah: schreib = min(nah, key=lambda o: math.hypot((o[1] - lat) * 111, (o[2] - lon) * 76))[0]

    schl = flach(schreib)
    if schl in gesehen:
        if pop > gesehen[schl][3]: gesehen[schl][3] = pop
        continue
    x, y = pr(lon, lat)
    eintrag = [schreib, round(x, 1), round(y, 1), pop]
    gesehen[schl] = eintrag
    liste.append(eintrag)

liste.sort(key=lambda r: -r[3])
json.dump(liste, open(ZIEL, 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(liste), 'Orte')
print([r[0] for r in liste[:24]])

