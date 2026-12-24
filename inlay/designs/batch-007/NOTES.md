# Batch 7: murals at full size (10 designs)

The first designs made for 6 to 12 ft. The older ones are 24 to 48 in panels; enlarged, they have too little in them. Not rated yet.

## What is new
- **Drawn at the size laid.** Flowers are 13 to 20 in across, leaves 5 to 13 in, main stems up to 4 1/2 in thick.
- **Four plants:** magnolia (side view and open), peony, lotus with floating leaves, and banana with monstera. All drawn from the form of the plant, not from any product or picture.
- **Form by stone, not by line alone.** Leaves have a light and a dark half. Peony petals have a pale turned edge. Magnolias have a blush flame at the base, lotus petals a blush tip. Main stems have a dark underside.
- **Composed by hand:** the branches and the place of each flower. Leaves then grow along the branches where there is room.
- **Branches run off the edge of the panel**, flowers and leaves stay inside it. The tropical leaves run off on purpose.
- **Quiet ground:** long streaks of a second stone, like mist or water. One design has a low moon, off to the side.

## No accidental fragments (batch 3)
Petals and leaves do overlap here, but `draw.js` works out what stays visible before anything reaches the shop rules, and gives each scrap to its neighbor in the same flower
or leaf. It then runs the real shop rules and hands over whatever still comes out as a crumb.

## Measured (least width 1/4 in, longest piece 12 in)
- 3,948 pieces in 10 designs, 256 to 586 each. Under 0.5 sq in: 0.1% (batch 6: 4.2%).
- No piece is under 0.4 sq in, none is fragile, none has a thin spur. `inlay/tests/engine.test.js` checks this.

## Please look at
- Earlier you ruled out centered, circular art. Is the moon in `b7-magnolia-night-moon` all right, low and to one side?
- Two-tone leaves, and peonies of about 45 pieces: rich, or too busy?
- The streaks in the ground: keep or leave out?

## Remaking it
`node inlay/designs/batch-007/generate.js` writes `candidates.json` again (about a minute). The previews were drawn with `inlay/tools/render.js --max 18`: with stone of 24 in, pieces can be longer and the ground has fewer seams.
