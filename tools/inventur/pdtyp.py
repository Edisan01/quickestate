#!/usr/bin/env python3
"""Inventur: Typ eines Plan-PDFs nach R62 – Vektor = rote Linienwege ≥ 20 UND Text vorhanden; Scan = Bild ohne Text; sonst unklar.
Aufruf: python3 tools/inventur/pdtyp.py <datei.pdf> …"""
import sys
import fitz  # PyMuPDF


def pd_typ(pfad):
    try:
        d = fitz.open(pfad)
    except Exception as e:
        return {'typ': 'kein_pdf', 'grund': str(e)[:80]}
    rot = woerter = bilder = wege = 0
    for s in d:
        woerter += len(s.get_text('words'))
        bilder += len(s.get_images(full=True))
        for z in s.get_drawings():
            wege += 1
            c = z.get('color')
            if c and len(c) == 3 and c[0] > 0.6 and c[1] < 0.4 and c[2] < 0.4:
                rot += 1
    typ = 'vektor' if rot >= 20 and woerter > 0 else 'scan' if bilder >= 1 and woerter == 0 and rot < 20 else 'unklar'
    return {'typ': typ, 'seiten': len(d), 'rote_wege': rot, 'wege': wege, 'woerter': woerter, 'bilder': bilder}


if __name__ == '__main__':
    for f in sys.argv[1:]:
        print(f.split('/')[-1], pd_typ(f))
