# The tile part format

A design is a JSON object. A trained model writes this; the rule engine turns it into cuttable pieces.

```json
{
  "request": "Words someone would use to ask for this design",
  "canvas": {"circle": 15} or {"rect": [36, 24]},
  "ground": "W",
  "seams": "radial" | "bisect" | "clear",
  "sure": 0 | 1,
  "stones": {"W": "crema", "B": "sodalite", ...},
  "parts": [ ... ]
}
```

Units are inches, with the canvas centered on 0,0 and y pointing down. Stones are codes of one to four letters and digits (touching pieces of one stone need codes of their own, such as `N1` and `N2`) mapped to the material names in `engine/materials.js`.

## Parts
Parts listed later sit on top. Touching parts of the same stone merge into one piece.

| Part | Fields | Use |
|---|---|---|
| `rib` | `p` (points, may end with a spiral `{"sp": [[cx,cy], endRadius, degrees]}`), `w` (width or `[start, end]`), `bead` (ball end) | Stems, scrolls, trunks, ribbons |
| `leaf` | `b` base, `e` tip, `w`, `bend`, `lobes`, `deep`, `s2` (second stone for a split leaf) | Leaves, petals, acanthus, flames |
| `flower` | `c`, `n` petals, `r`, `w`, `rot`, `s2`, `inner`, `center`, `cr` | Flowers and rosettes |
| `blob` | `c`, `rx`, `ry`, `rot`, `wob` | Organic ovals |
| `shape` | `p` points, `smooth` | Any outline |
| `disc`, `ring` | `c`, `r` / `r0`, `r1` | Beads, borders |
| `radial` | `n`, `items` (rotated), `half` (rotated and mirrored) | Repeats around the center |
| `mirror` | `axis: "x"` or `"y"`, `items` | Reflection |
| `group` | `at`, `rot`, `sc`, `items` | Move, turn and scale a set of parts |

Any part may set `polar: 1` to give its points as `[radius, degrees]`.

## Shop rules (engine/engine.js `compose`)
1. Ribbons are never drawn thinner than the minimum piece width.
2. Every piece gets an opening at half the minimum width, so sharp tips and narrow necks are rounded.
3. Ground slivers are shared out among the neighboring pieces, each taking only what does not stick out of it as a thin tongue. What none can take is filled with grout. With `sure: 1` the ground is also checked against the pieces and laid again where it would cover one. Use it for designs of hundreds of pieces that share edges. It is a choice of the design because it moves edges a little, and older designs were judged without it.
4. Pieces larger than the handling limit are split with seams (radial or straight). `clear` seams are straight ones that also keep off the leaves and petals they would only graze; use it for murals.
5. Joints are opened to 1/32 in. Anything still thinner than the minimum is flagged.
