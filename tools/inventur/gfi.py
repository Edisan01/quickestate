#!/usr/bin/env python3
"""Inventur: Abfrage der Plandokument-Grenzen (WMS GetFeatureInfo SCHNITTMUSTEROGD) – Punkt (genau) oder Kachel (1 Bildpunkt = ganze Kachel + Fangbereich)."""
import re, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from hole import hole
BASIS = ('https://data.wien.gv.at/daten/wms?service=WMS&request=GetFeatureInfo&version=1.1.1&layers=SCHNITTMUSTEROGD'
         '&query_layers=SCHNITTMUSTEROGD&styles=&srs=EPSG:4326&info_format=text/xml&feature_count=1000')


def lies(pfad):
    t = open(pfad, encoding='utf-8', errors='replace').read()
    L = []
    for m in re.finditer(r'<FIELDS\b([^>]*)>', t):
        a = lambda k: (re.search(r'\b%s="([^"]*)"' % re.escape(k), m.group(1)) or [None, ''])[1]
        L.append({'oid': a('OBJECTID'), 'nr': a('PLANNUMMER').strip().upper(), 'typ': a('PLANTYP'), 'typ_txt': a('PLANTYP_TXT'), 'kund': a('KUNDMACHUNG')})
    return L


def punkt(lon, lat, name):
    """Genau: 101 × 101 Bildpunkte über 0,001° × 0,0004° (Bildpunkt ≈ 0,7 m)."""
    s, p = hole(BASIS + '&bbox=%.6f,%.6f,%.6f,%.6f&width=101&height=101&x=50&y=50' % (lon - 0.0005, lat - 0.0002, lon + 0.0005, lat + 0.0002), name)
    return lies(p) if s == 200 else None


def kachel(lon0, lat0, lon1, lat1, name):
    """Grob: ein Bildpunkt = ganze Kachel; der Dienst fängt zusätzlich einen Rand in Bildpunkten."""
    s, p = hole(BASIS + '&bbox=%.6f,%.6f,%.6f,%.6f&width=1&height=1&x=0&y=0' % (lon0, lat0, lon1, lat1), name)
    return lies(p) if s == 200 else None
