"""Rebuilds app/js/fonts.js from Google Fonts files (only needed to add or change fonts).
Usage: python3 tools/build_fonts.py /path/to/google-fonts"""
import base64, io, json, sys, pathlib
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools import subset

ROOT = pathlib.Path(sys.argv[1])
# Shortened copies may not carry a reserved font name, so Source Sans 3 is called Plain Sans here and Lora is called Book Serif.
FONTS = {
    "Open Sans": ("ofl/opensans/OpenSans[wdth,wght].ttf", "ofl/opensans/OpenSans-Italic[wdth,wght].ttf"),
    "Plain Sans": ("ofl/sourcesans3/SourceSans3[wght].ttf", "ofl/sourcesans3/SourceSans3-Italic[wght].ttf"),
    "DM Sans": ("ofl/dmsans/DMSans[opsz,wght].ttf", "ofl/dmsans/DMSans-Italic[opsz,wght].ttf"),
    "Montserrat": ("ofl/montserrat/Montserrat[wght].ttf", "ofl/montserrat/Montserrat-Italic[wght].ttf"),
    "Book Serif": ("Lora-Variable.ttf", "Lora-Italic-Variable.ttf"),
    "Gelasio": ("ofl/gelasio/Gelasio[wght].ttf", "ofl/gelasio/Gelasio-Italic[wght].ttf"),
}
R = lambda *a: [c for lo, hi in a for c in range(lo, hi + 1)]
KEEP = R((0x20, 0x7E), (0xA0, 0x24F), (0x2C6, 0x2DD), (0x2010, 0x2027), (0x2030, 0x203A), (0x2044, 0x2044),
         (0x2070, 0x209C), (0x20A0, 0x20C0), (0x2100, 0x2122), (0x2150, 0x215E), (0x2190, 0x2193), (0x2212, 0x2212),
         (0x221E, 0x221E), (0x2248, 0x2248), (0x2260, 0x2265), (0x25CF, 0x25CF), (0x2713, 0x2713), (0x1E80, 0x1E85), (0x1EF2, 0x1EF3))
out = {}
for fam, (up, it) in FONTS.items():
    files, meta = {}, {}
    for style, src, w in (("normal", up, 400), ("bold", up, 700), ("italics", it, 400), ("bolditalics", it, 700)):
        f = TTFont(ROOT / src)
        axes = {a.axisTag: a.defaultValue for a in f["fvar"].axes}
        axes["wght"] = w
        if "wdth" in axes: axes["wdth"] = 100
        if "opsz" in axes: axes["opsz"] = 14
        f = instantiateVariableFont(f, axes)
        o = subset.Options(); o.layout_features = ["kern", "mark", "mkmk", "ccmp", "locl"]; o.hinting = False; o.name_IDs = ["*"]
        s = subset.Subsetter(o); s.populate(unicodes=KEEP); s.subset(f)
        a, d = f["hhea"].ascent, f["hhea"].descent   # same line metrics on every system
        f["hhea"].lineGap = 0
        t = f["OS/2"]; t.sTypoAscender, t.sTypoDescender, t.sTypoLineGap, t.usWinAscent, t.usWinDescent = a, d, 0, a, -d
        ps = fam.replace(" ", "") + "-" + style
        for r in f["name"].names:
            if r.nameID in (1, 3, 4, 6, 16): r.string = fam if r.nameID in (1, 16) else ps
        b = io.BytesIO(); f.save(b); files[style] = base64.b64encode(b.getvalue()).decode()
        u = f["head"].unitsPerEm
        if style == "normal":
            meta = {"asc": round(a / u, 5), "desc": round(-d / u, 5)}
            cps = sorted(f.getBestCmap()); rng = []
            for c in cps:
                if rng and c == rng[-1][1] + 1: rng[-1][1] = c
                else: rng.append([c, c])
            meta["has"] = rng
        print(fam, style, len(b.getvalue()), "rupee" if 0x20B9 in f.getBestCmap() else "NO RUPEE")
    out[fam] = {**meta, "files": files}
p = pathlib.Path(__file__).parent.parent / "app/js/fonts.js"
p.write_text("// Made by tools/build_fonts.py. Open-licence fonts, embedded so documents look the same offline and on every computer.\nconst FONTS = " + json.dumps(out, separators=(",", ":")).replace('"Plain Sans":', '\n"Plain Sans":').replace('"DM Sans":', '\n"DM Sans":').replace('"Montserrat":', '\n"Montserrat":').replace('"Book Serif":', '\n"Book Serif":').replace('"Gelasio":', '\n"Gelasio":') + ";\n")
print(p.stat().st_size)
