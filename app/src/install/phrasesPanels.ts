// The phrase book of the installer's sheets, for large panels: see phrases.ts for the signs. The sentences are our own; no native tile setter has read them yet.
const s = (n: string) => n ? 's' : '', both = ['', 's'];
/** How many panels, in every number. */
const COUNTS = both.flatMap(a => both.flatMap(b => ['', 'more'].map(more => `# whole panel${a} of @ × @ for # piece${b}${more ? ', where a new panel for every piece would take #' : ''}. → # panel${a && 'es'} entero${s(a)} de @ × @ para # pieza${b}${more ? '; con un panel nuevo para cada pieza harían falta #' : ''}.`))).join('\n');
export const PHRASES_PANELS = String.raw`
${COUNTS}
# of face A and # of face B. → # de la cara A y # de la cara B.
With the waste of the job #, so # spare. → Con el desperdicio de la obra #, es decir # de repuesto.
With the waste of the job #, so # spares. → Con el desperdicio de la obra #, es decir # de repuesto.
Large panels count twice: mortar goes on the wall and on the back of the panel, here with the same trowel. → Los paneles grandes cuentan doble: el mortero va en la pared y en el dorso del panel, aquí con la misma llana.
A finer one on the back takes a little less. → Una más fina en el dorso gasta un poco menos.
# whole panel as laid out on the panel sheet. → # panel entero, como está en la hoja de paneles.
# whole panels as laid out on the panel sheet. → # paneles enteros, como están en la hoja de paneles.
# whole panel as laid out on the panel sheet, where a new one for every piece would take #. → # panel entero, como está en la hoja de paneles; con uno nuevo para cada pieza harían falta #.
# whole panels as laid out on the panel sheet, where a new one for every piece would take #. → # paneles enteros, como están en la hoja de paneles; con uno nuevo para cada pieza harían falta #.
Every piece keeps its place in the panel, so that the veins meet as drawn. → Cada pieza conserva su lugar en el panel, para que las vetas coincidan como en el dibujo.
The waste of the job is the spare: panels break. → El desperdicio de la obra son los de repuesto: los paneles se rompen.
No spare is counted. → No se cuenta ninguno de repuesto.
Large panels → Paneles grandes
Yellow: cut tiles. → Amarillo: piezas cortadas.
Large panels have the number they have under Large panels. → Los paneles grandes llevan el número que tienen en Paneles grandes.
Sizes, cut-outs and the place of every piece in its whole panel are under Large panels. → Las medidas, los recortes y el lugar de cada pieza en su panel entero están en Paneles grandes.
Cut each from the place where it is drawn. → Corte cada una del lugar donde está dibujada.
Large panels are not in these lists: see Large panels, where they have numbers of their own. → Los paneles grandes no están en estas listas: vea Paneles grandes, donde tienen sus propios números.
Measure every wall when it is ready for tile, and check that it is flat, before a panel is cut. → Mida cada pared cuando esté lista para el azulejo, y compruebe que esté plana, antes de cortar un panel.
A panel that is cut wrong is lost. → Un panel mal cortado se pierde.
*, @ thick → *, @ de espesor
One whole panel weighs about @: at least # people to lift it, with a frame and suction cups. → Un panel entero pesa unos @: hacen falta al menos # personas para levantarlo, con un bastidor de ventosas.
Panels of one face, all the same end up. → Paneles de una misma cara, todos con el mismo extremo hacia arriba.
Ask for panels of one face and one lot: a color often comes in two or more faces. → Pida paneles de una misma cara y un mismo lote: un color suele venir en dos o más caras.
Every other panel is a mirror image. → Uno de cada dos paneles es la imagen en espejo.
That takes the maker’s matched pair of faces, A and B: a panel cannot be turned into its mirror image. → Para eso hace falta el par de caras a juego del fabricante, A y B: un panel no se convierte en su espejo al girarlo.
Ask whether this color comes book-matched, and order both faces. → Pregunte si este color viene en libro abierto (bookmatch) y pida las dos caras.
The veins run on from one panel to the next. → Las vetas siguen de un panel al otro.
That takes faces that the maker prints as one picture. → Para eso hacen falta caras que el fabricante imprime como un solo dibujo.
Ask whether this color has them, and in which order they hang. → Pregunte si este color las tiene y en qué orden van.
A spare takes the place of a panel of its own face only. → Uno de repuesto solo sustituye a un panel de su misma cara.
Book-matched is chosen, but no wall has two panels side by side, so nothing is mirrored here. → Se eligió libro abierto (bookmatch), pero ninguna pared tiene dos paneles lado a lado, así que aquí nada va en espejo.
One face is enough. → Basta con una cara.
Every piece is cut from the place in the panel that is drawn, or the veins do not meet. → Cada pieza se corta del lugar del panel que está dibujado; si no, las vetas no coinciden.
Seen from the face. → Visto por la cara.
Sizes are in inches, from the lower left corner of the whole panel: below and at the left where pieces end, above and at the right the cut-outs. → Las medidas están en pulgadas, desde la esquina inferior izquierda del panel entero: abajo y a la izquierda, dónde terminan las piezas; arriba y a la derecha, los recortes.
Sizes are in millimetres, from the lower left corner of the whole panel: below and at the left where pieces end, above and at the right the cut-outs. → Las medidas están en milímetros, desde la esquina inferior izquierda del panel entero: abajo y a la izquierda, dónde terminan las piezas; arriba y a la derecha, los recortes.
Hatched is left over. → Lo rayado es lo que sobra.
Panel # → Panel #
Panel #, face A → Panel #, cara A
Panel #, face B → Panel #, cara B
Red dots: drill here first, 3/16 in or more, then cut from hole to hole. → Puntos rojos: taladre aquí primero, 3/16 pulg o más, y luego corte de agujero a agujero.
Cut-outs are drawn as the tile ends: hold the real niche, valve or box against them before cutting. → Los recortes están dibujados donde termina el azulejo: compárelos con el nicho, la válvula o la caja reales antes de cortar.
Cut-outs and slants, from the lower left corner of the panel → Recortes e inclinaciones, desde la esquina inferior izquierda del panel
Corner → Esquina
Cut-outs → Recortes
Slanted side: from # across, # up, to # across, # up → Lado inclinado: de # a lo ancho y # de alto, a # a lo ancho y # de alto
Dry fit → Prueba en seco
Set → Colocado
Size, in → Medida, pulg
Size, mm → Medida, mm
*: round hole, # across → *: agujero redondo, # de diámetro
*: cut-out, # × # → *: recorte, # × #
*: notch, # × # → *: muesca, # × #
What to bring → Qué llevar
Frame with suction cups; test its hold on every panel before lifting → Bastidor de ventosas; compruebe que agarra en cada panel antes de levantarlo
Flat cutting table as long as the panel → Mesa de corte plana, tan larga como el panel
Score-and-snap rail cutter with separator → Cortadora de riel para rayar y partir, con separador
Diamond hole saws and a grinder with a porcelain blade → Brocas de corona de diamante y una esmeriladora con disco para porcelana
Two trowels: one for the wall, one for the back of the panel → Dos llanas: una para la pared y otra para el dorso del panel
Coated beating paddle or vibrating pad → Paleta revestida para golpear o almohadilla vibradora
Leveling clips and caps → Clips de nivelación y sus tapas
Diamond hand pads, 60 to 400 grit, for cut edges → Almohadillas de diamante de grano 60 a 400, para los bordes cortados
What makers ask for → Lo que piden los fabricantes
Read in guides of several makers. → Leído en guías de varios fabricantes.
The instructions that come with this panel and this mortar go first. → Las instrucciones de este panel y de este mortero van primero.
Flat wall → Pared plana
No more than 1/8 in out of flat in 10 ft, and 1/16 in in 2 ft, measured from the high spots. → No más de 1/8 pulg de desnivel en 10 pies, y 1/16 pulg en 2 pies, medido desde los puntos altos.
Polymer-modified thin-set that meets ANSI A118.15, on the wall and on the back of the panel. → Mortero de capa delgada modificado con polímeros que cumpla ANSI A118.15, en la pared y en el dorso del panel.
Trowel → Llana
Crossville names a Flow Ridge trowel for walls: 6 mm on the back of the panel and 10 mm on the wall. → Crossville nombra una llana Flow Ridge para paredes: 6 mm en el dorso del panel y 10 mm en la pared.
The ridges run the same way on both, straight across the long side. → Las estrías van en el mismo sentido en ambos, a escuadra con el lado largo.
Edges → Bordes
Spread the mortar an inch wider than the panel, so that its edges are fully supported. → Extienda el mortero una pulgada más ancho que el panel, para que los bordes queden bien apoyados.
Coverage → Cobertura
At least 90 percent of the back in contact with mortar. → Al menos el 90 por ciento del dorso en contacto con el mortero.
In a shower ask the maker of the mortar whether it wants more. → En una ducha pregunte al fabricante del mortero si pide más.
Beating in → Asentar
Work from the middle line out to the edges with a coated paddle or a vibrating pad. → Trabaje desde la línea del centro hacia los bordes con una paleta revestida o una almohadilla vibradora.
No wood block and mallet: they can crack the panel. → Sin taco de madera ni mazo: pueden rajar el panel.
Leveling → Nivelación
Leveling clips along every seam: 2 in from each corner and about every 10 in. → Clips de nivelación en cada junta: a 2 pulg de cada esquina y cada 10 pulg más o menos.
Joints → Juntas
Daltile asks for 1/8 in on shower walls. → Daltile pide 1/8 pulg en paredes de ducha.
No guide that was read allows less than 1/16 in. → Ninguna guía leída permite menos de 1/16 pulg.
Movement → Movimiento
Soft joints in every inside corner and wherever the panels meet something else; on long walls and floors one of 1/8 in every 20 ft. → Juntas blandas en cada rincón y donde los paneles topan con otra cosa; en paredes y pisos largos, una de 1/8 pulg cada 20 pies.
Drill a hole of 3/16 in or more at both ends of every cut line of an L, a U or a cut-out first. → Taladre primero un agujero de 3/16 pulg o más en los dos extremos de cada línea de corte de una L, una U o un recorte.
A saw cut that ends in a sharp inside corner can start a crack. → Un corte que termina en un ángulo interior vivo puede iniciar una grieta.
Cutting → Corte
Cut from the face, with the whole panel lying supported on a flat table. → Corte por la cara, con todo el panel apoyado sobre una mesa plana.
No hammer drill. → Sin taladro percutor.
Daltile, Panoramic Porcelain Surfaces brochure (PAN 1709) → Daltile, folleto Panoramic Porcelain Surfaces (PAN 1709)
Daltile, Panoramic shower wall sizes (9/24) → Daltile, medidas Panoramic para duchas (9/24)
Crossville, Porcelain Tile Panels installation guide (LIT-GPTPII-22) → Crossville, guía de instalación Porcelain Tile Panels (LIT-GPTPII-22)
Creative Materials, Gauged porcelain panel best practices (2025) → Creative Materials, buenas prácticas para paneles de porcelana (2025)
`;
