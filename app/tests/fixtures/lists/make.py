"""Makes the made-up price lists in this folder. The makers, items and prices are invented; the layouts are those price lists commonly have."""
from pathlib import Path
from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas

HERE = Path(__file__).resolve().parent
COLUMNS = [(40, "l", "Item No."), (120, "l", "Color"), (235, "l", "Size"), (300, "l", "Finish"), (372, "r", "Pcs/"), (425, "r", "SF/"), (490, "r", "List"), (560, "r", "Your Price")]
UNDER = ["", "", "", "", "Ctn", "Ctn", "$/SF", "$/SF"]
SERIES = [("Blanco Ridge", "Color Body Porcelain", ["Ivory Dune", "Fog Grey", "Charcoal"], [('12" x 24"', 8, 15.5, 5.98, 3.59, "Matte"), ('24" x 48"', 2, 15.5, 8.98, 5.39, "Matte"), ('3" x 24" Bullnose', 20, None, None, None, "Matte")]),
          ("Harbor Lane", "Glazed Ceramic Wall Tile", ["Bright White", "Sea Glass", "Navy"], [('3" x 6"', 80, 10.0, 4.10, 2.46, "Glossy"), ('4" x 12"', 33, 11.0, 5.20, 3.12, "Glossy")]),
          ("Penny Lane", "Porcelain Mosaics, 12\" x 12\" sheets", ["White", "Black"], [('1" Hex', 10, 9.6, 14.20, 8.52, "Matte")])]


def main():
    c = canvas.Canvas(str(HERE / "ridgeline.pdf"), pagesize=letter, invariant=1)
    y, page = 0, 0

    def head():
        nonlocal y, page
        if page:
            c.showPage()
        page += 1
        c.setFont("Helvetica-Bold", 15); c.drawString(40, 750, "Ridgeline Tile Co. Contractor Price List")
        c.setFont("Helvetica", 8); c.drawString(40, 737, "Effective March 1, 2026. Prices subject to change without notice."); c.drawRightString(570, 30, "Page %d" % page)
        c.setFont("Helvetica-Bold", 8)
        for (x, side, words), under in zip(COLUMNS, UNDER):
            (c.drawString if side == "l" else c.drawRightString)(x, 712, words)
            (c.drawString if side == "l" else c.drawRightString)(x, 702, under)
        y = 684

    head()
    number = 1000
    for name, what, colors, sizes in SERIES * 1:
        c.setFont("Helvetica-Bold", 9); c.drawString(40, y, "%s - %s" % (name, what)); y -= 14
        for size, pieces, area, dealer, net, finish in sizes:
            for color in colors:
                number += 7
                if y < 560 and page == 1 or y < 60:
                    head()
                c.setFont("Helvetica", 8)
                each = area is None
                cells = ["RT-%d" % number, color, size, finish, str(pieces), "" if each else "%.2f" % area, "call" if each else "$%.2f" % dealer, "call" if each else "$%.2f" % net]
                for (x, side, _), s in zip(COLUMNS, cells):
                    (c.drawString if side == "l" else c.drawRightString)(x, y, s)
                y -= 12
        y -= 8
    c.save()
    s = canvas.Canvas(str(HERE / "scanned.pdf"), pagesize=letter, invariant=1)
    s.rect(50, 50, 400, 600, fill=1); s.save()


main()
