"""Gera a fonte dos títulos a partir da Routed Gothic (OFL), com o traço mais grosso.

Uso: python fonte.py routed-gothic.ttf pasta-de-saida
Precisa de: fonttools, brotli e skia-pathops.
A licença OFL pede outro nome para versões modificadas, por isso "Serigrafia".
"""
import sys
from pathlib import Path

import pathops
from fontTools import subset
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

ENGROSSA = 0.009  # quanto cresce para cada lado, em relação ao tamanho da letra
TEXTO = ("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 .,:;!?-+/()%&@#$*=<>_'\"[]{}\\"
         "áàâãéêíóôõúüçÁÀÂÃÉÊÍÓÔÕÚÇºª°“”–")


def engrossa(fonte):
    glifos, conjunto, d = fonte["glyf"], fonte.getGlyphSet(), fonte["head"].unitsPerEm * ENGROSSA
    novos = {}
    for nome in fonte.getGlyphOrder():
        forma = pathops.Path()
        conjunto[nome].draw(forma.getPen(glyphSet=conjunto))
        if not list(forma.segments):
            continue
        borda = pathops.Path(forma)
        borda.stroke(2 * d, pathops.LineCap.ROUND_CAP, pathops.LineJoin.ROUND_JOIN, 4)
        borda.convertConicsToQuads(.4)
        soma = pathops.op(forma, borda, pathops.PathOp.UNION, fix_winding=True)
        soma.convertConicsToQuads(.4)
        caneta = TTGlyphPen(None)
        soma.draw(caneta)
        novos[nome] = caneta.glyph()
    for nome, g in novos.items():
        g.recalcBounds(glifos)
        glifos[nome] = g
        fonte["hmtx"][nome] = (fonte["hmtx"][nome][0], g.xMin if g.numberOfContours else 0)


def poe_til(fonte):
    """Na fonte de origem o õ vem sem til: usa o do ã."""
    letras, glifos = fonte.getBestCmap(), fonte["glyf"]
    for sem, com, base in ("õão", "ÕÃO"):
        o, a = (glifos[letras[ord(c)]] for c in (sem, com))
        if o.numberOfContours > glifos[letras[ord(base)]].numberOfContours:
            continue
        caneta = TTGlyphPen(None)
        o.draw(caneta, glifos)
        pontos, fins, marcas = a.getCoordinates(glifos)
        topo, desvio, inicio = glifos[letras[ord(base)]].yMax, (o.xMin + o.xMax - a.xMin - a.xMax) / 2, 0
        for fim in fins:
            contorno = [(round(x + desvio), y) for x, y in pontos[inicio:fim + 1]]
            if min(y for _, y in contorno) > topo:
                g = type(o)()
                g.numberOfContours, g.coordinates, g.endPtsOfContours, g.flags = 1, type(pontos)(contorno), [len(contorno) - 1], marcas[inicio:fim + 1]
                g.draw(caneta, glifos)
            inicio = fim + 1
        novo = caneta.glyph()
        novo.recalcBounds(glifos)
        glifos[letras[ord(sem)]] = novo


def main(origem, saida):
    fonte = TTFont(origem)
    op = subset.Options(layout_features=["kern", "liga"], name_IDs=[0, 1, 2, 3, 4, 6, 13, 14], notdef_outline=True, hinting=False)
    s = subset.Subsetter(op)
    s.populate(text=TEXTO)
    s.subset(fonte)
    engrossa(fonte)
    poe_til(fonte)
    for r in list(fonte["name"].names):
        novo = {1: "Serigrafia", 3: "Serigrafia 1.0", 4: "Serigrafia", 6: "Serigrafia-Regular"}.get(r.nameID)
        if novo:
            fonte["name"].setName(novo, r.nameID, r.platformID, r.platEncID, r.langID)
    saida = Path(saida)
    fonte.save(saida / "serigrafia.ttf")
    fonte.flavor = "woff2"
    fonte.save(saida / "serigrafia.woff2")
    print({a.name: a.stat().st_size for a in saida.glob("serigrafia.*")})


if __name__ == "__main__":
    main(*sys.argv[1:3])
