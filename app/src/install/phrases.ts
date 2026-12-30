// The words of the installer's sheets in Spanish, one line each: English → Spanish.
//   #  a number            @  a number with or without its unit         *  other words, put into Spanish by themselves
//   ~  words that stay as they are, such as a product or a page
// They come back in the same order: each sign of a kind stands for the one at the same place in the English.
// Trade words follow makers' own Spanish sheets, read on 2026-12-25: LATICRETE HYDRO BAN DS-670.4E and shower base DS-36588E (lechada, mortero de capa
// delgada, contrapiso, llana dentada, rincón and esquina, prueba de estanqueidad), USG Durock guide CB321650 (montantes, pulg, llana de ranuras,
// desfasar), GoBoard GB-132-ES (bordillo, desagüe, azulejo, sellador) and James Hardie's HardieBacker guide (tablero de cemento, azulejo).
// The sentences are our own. No native tile setter has read them yet.
export const PHRASES = String.raw`
*: sheets that lock together → *: hojas que encajan entre sí
# locking sheets of @ x @: # whole, # cut at the edges. → # hojas que encajan, de @ x @: # enteras y # cortadas en los bordes.
# locking sheet of @ x @: # whole, # cut at the edges. → # hoja que encaja, de @ x @: # enteras y # cortadas en los bordes.
Order #, spares included. → Pida #, con las de repuesto incluidas.
Openings are not taken off. → No se descuentan las aberturas.
# sheets hold every piece, if pieces cut off at one edge are used at another. → # hojas contienen todas las piezas, si las que se cortan en un borde se usan en otro.
# pieces at the edges are cut in one with the crumb beside them, from spare stone. → # piezas de los bordes se cortan junto con el trocito de al lado, de piedra de repuesto.
# piece at the edges is cut in one with the crumb beside it, from spare stone. → # pieza de los bordes se corta junto con el trocito de al lado, de piedra de repuesto.
Shop drawing: one sheet → Dibujo para el taller: una hoja
All sheets are alike. → Todas las hojas son iguales.
The heavy outline follows the drawing and fits the next sheet on all four sides. → El contorno grueso sigue el dibujo y encaja con la hoja vecina en los cuatro lados.
It repeats every @, across and up. → Se repite cada @, a lo ancho y a lo alto.
Key → Clave
In one sheet → En una hoja
# pieces, joints included → # piezas, con las juntas
Where every sheet goes → Dónde va cada hoja
Row and place, from the lower left. → Fila y lugar, desde abajo a la izquierda.
Red: the first sheet. → Rojo: la primera hoja.
Yellow: cut at an edge. → Amarillo: cortada en un borde.
Have the shop mark the middle of every sheet, the red cross of the drawing, on its paper or film. → Pida al taller que marque el centro de cada hoja, la cruz roja del dibujo, en su papel o película.
The next column to the right lies @ lower, half a sheet. → La siguiente columna a la derecha va @ más abajo, media hoja.
Snap one line @ from the left edge of the stone and one @ up from its lower edge. → Marque una línea a @ del borde izquierdo de la piedra y otra a @ de su borde inferior.
Then snap lines every @ across and every @ up. → Luego marque líneas cada @ a lo ancho y cada @ a lo alto.
The middle of a sheet lies on every second crossing, as on the map. → El centro de una hoja va en un cruce sí y otro no, como en el plano.
Lay the first four sheets dry and check that the joint between them is as wide as inside them: @. → Presente en seco las primeras cuatro hojas y revise que la junta entre ellas sea igual de ancha que dentro de ellas: @.
Set the first sheet, #-#, on its crossing. → Coloque la primera hoja, #-#, en su cruce.
Work outward from it, and cut the edges last. → Siga desde ella hacia afuera y corte los bordes al final.
No shop has made these sheets yet. → Ningún taller ha hecho todavía estas hojas.
Have one sheet cut and fitted to a second before the rest is ordered. → Haga cortar una hoja y encajarla con otra antes de pedir las demás.
The rules named here are for the United States, and the local building department decides about permits. → Las reglas que se nombran aquí son de Estados Unidos, y la oficina local de construcción decide sobre los permisos.

@ square → @ de lado, cuadrado
@ across → @ de diámetro
# bag → # bolsa
# bags → # bolsas
# box → # caja
# boxes → # cajas
# pail → # cubeta
# pails → # cubetas
# piece → # pieza
# pieces → # piezas
# roll → # rollo
# rolls → # rollos
# sheet → # hoja
# sheets → # hojas
# tube → # tubo
# tubes → # tubos
# tile → # azulejo
# tiles → # azulejos
# tile or slab → # azulejo o placa
# tiles or slabs → # azulejos o placas
# set → # juego
# sets → # juegos
# label → # etiqueta
# day → # día
# days → # días
# hour → # hora
# hours → # horas
# minutes → # minutos
# of # → # de #
# less → # menos
# more → # más
# yd → # yardas
# fl oz → # oz líq.
# pack → # paquete
# packs → # paquetes
# bottle → # botella
# bottles → # botellas
# bucket → # cubeta
# buckets → # cubetas
# kit → # kit
# kits → # kits
# bags for @ → # bolsas para @
# bag for @ → # bolsa para @
# of a bag, from the bags bought for the tile → # de una bolsa, de las bolsas compradas para el azulejo
# of a roll, from the rolls on the other line of this product → # de un rollo, de los rollos de la otra línea de este producto
# bags of *; # piece of *; # sheets of * → # bolsas de *; # pieza de *; # hojas de *
# box for # litres → # caja para # litros
# tube for # litres → # tubo para # litros
# litres → # litros
@ in all → @ en total
@ to @ → de @ a @
@ × @ → @ × @
@ × @ × @ → @ × @ × @
@ × @ overall → @ × @ en total
@ long → @ de largo
@ wide → @ de ancho
@ to @ on the roll → de @ a @ en el rollo
Not measured yet. → Sin medir todavía.
Size, spacing and free span are to be taken below the floor; until then *, @ apart is only what the form starts with. → El tamaño, la separación y el claro libre se toman debajo del piso; hasta entonces *, separadas @ es solo lo que trae el formulario al empezar.
@, in runs @ apart (# pegs) → @, en tramos separados @ (# clavijas)
@, in runs @ apart (# studs) → @, en tramos separados @ (# botones del tapete)
@ from the left, @ up → a @ de la izquierda, a @ de altura
@ from the left, @ up, between two runs → a @ de la izquierda, a @ de altura, entre dos tramos
@ on average, @ to @ deep, over @ → @ en promedio, de @ a @ de espesor, sobre @
@ to @; tile and mortar take @ of it → de @ a @; el azulejo y el mortero ocupan @ de eso
@ in × @ in hexagon → hexágono de @ × @
# cut piece has a part narrower than @ (red). → # pieza cortada tiene una parte más angosta que @ (en rojo).
# cut piece has a part narrower than @, or half a tile for mosaic (a quarter where every other row is offset) (red). → # pieza cortada tiene una parte más angosta que @, o que media pieza en mosaico (un cuarto donde las hileras van alternadas) (en rojo).
# cut pieces have a part narrower than @ (red). → # piezas cortadas tienen una parte más angosta que @ (en rojo).
# cut pieces have a part narrower than @, or half a tile for mosaic (a quarter where every other row is offset) (red). → # piezas cortadas tienen una parte más angosta que @, o que media pieza en mosaico (un cuarto donde las hileras van alternadas) (en rojo).
One cut piece has a part narrower than @ (red). → Una pieza cortada tiene una parte más angosta que @ (en rojo).
# lb per sq ft of new work, # lb per sq ft in all with # lb per sq ft of floor and framing and # lb per sq ft of people and furniture → # lb por pie² de obra nueva, # lb por pie² en total con # lb por pie² de piso y estructura y # lb por pie² de personas y muebles
@ cross → cruz de @
@ star → estrella de @
@ fish scale → escama de pescado de @
@ × @ diamond → rombo de @ × @
@ × @ lantern → farol de @ × @
@ × @ picket → picket (hexágono alargado) de @ × @
@ × @ triangle → triángulo de @ × @
@ hexagon → hexágono de @
@ × @, on sheets of #, @ × @ → @ × @, en hojas de #, @ × @
@ hexagon, on sheets of #, @ × @ → hexágono de @, en hojas de #, @ × @
*, on sheets of #, @ × @ → *, en hojas de #, @ × @
*, on sheets of #, @ in × @ in → *, en hojas de #, @ × @
size differs by up to @, up to @ out of flat → el tamaño varía hasta @, hasta @ fuera de plano
size differs by up to @ → el tamaño varía hasta @
up to @ out of flat → hasta @ fuera de plano
@ to tile. → @ por cubrir con azulejo.
# of # marks read, @ between highest and lowest → # de # marcas leídas, @ entre la más alta y la más baja
# sheet without a cut: ~. → # hoja sin ningún corte: ~.
# sheets without a cut: ~. → # hojas sin ningún corte: ~.
# sheets of @ × @ for # pieces on @, # screws, @ of seams. → # hojas de @ × @ para # piezas en @, # tornillos, @ de juntas.
# sheet of @ × @ for # pieces on @, # screws, @ of seams. → # hoja de @ × @ para # piezas en @, # tornillos, @ de juntas.
@ of @ → @ de @
@ of floor, *: about @, # bags of up to @. → @ de piso, *: unas @, # bolsas de hasta @.
@ of wall, @ of floor: about @, # bags of up to @. → @ de pared, @ de piso: unas @, # bolsas de hasta @.
@ of wall, @ of floor, *: about @, # bags of up to @. → @ de pared, @ de piso, *: unas @, # bolsas de hasta @.
@ of wall: about @, # bags of up to @. → @ de pared: unas @, # bolsas de hasta @.
@ of floor: about @, # bags of up to @. → @ de piso: unas @, # bolsas de hasta @.
# strips laid out on the waterproofing sheets, with laps of @. → # tiras dibujadas en las hojas de impermeabilización, con traslapes de @.
# to # ohms → de # a # ohmios
# x # in trowel, tile over DITRA or DITRA-HEAT → llana de # x # pulg, azulejo sobre DITRA o DITRA-HEAT
# x # x # in square-notch trowel → llana de ranuras cuadradas de # x # x # pulg
# x # in square-notch trowel → llana de ranuras cuadradas de # x # pulg
*, wood not known, @ apart → *, madera desconocida, separadas @
, @ of @ → , @ de @
~ (miter) → ~ (inglete)
~ (# miter) → ~ (# a inglete)
~ † (miter) → ~ † (inglete)
A bump and a dip count alike: how far the floor is from a straight line between two points up to @ apart. → Un bulto y un hueco cuentan igual: es cuánto se aparta el piso de una línea recta entre dos puntos separados hasta @.
A good cable measures → Un cable bueno mide
A second one as a spare is worth its price. → Vale la pena tener otro de repuesto.
A washer on a seam holds both boards. → Una arandela sobre la junta sujeta los dos tableros.
After, as designed → Después, según el diseño
Before → Antes
Agreed → Acordado
Along the edges → A lo largo de los bordes
Amount → Cantidad
Days off, on which nobody works: *. → Días libres, en los que nadie trabaja: *.
Amounts are for the whole job, at the day a product is first needed. → Las cantidades son para toda la obra, en el día en que cada producto se necesita por primera vez.
An outline crosses itself, so this surface could not be laid out. → Un contorno se cruza consigo mismo, así que no se pudo trazar esta superficie.
Angled cut, @ × @ → Corte en ángulo, @ × @
Straight cut, @ × @ → Corte recto, @ × @
Notch, @ × @ → Muesca, @ × @
Hole, @ × @ → Hueco, @ × @
Round hole, @ × @ → Hueco redondo, @ × @
Shaped: use the full-size template, @ × @ → Con forma: use la plantilla a tamaño real, @ × @
Approval → Aprobación
Area → Área
As approved: *. → Como se aprobó: *.
Changed since approval: *. → Cambió después de la aprobación: *.
Made before the last change of the design. → Hecho antes del último cambio del diseño.
~ (client), ~. → ~ (cliente), ~.
As built → Como quedó construido
As long after the last coat as its data sheet says. → El tiempo que diga su hoja técnica después de la última capa.
As recorded in the job file. → Según consta en el archivo de la obra.
That is a note of what was said, not a signature. → Es una nota de lo que se dijo, no una firma.
As-built record and punch list, *. → Registro de cómo quedó la obra y lista de pendientes, *.
Ask the tile's maker, or change the pattern. → Pregunte al fabricante del azulejo, o cambie el patrón.
At least # days of work, done * at the earliest. → Por lo menos # días de trabajo; terminado * como muy pronto.
At least # days go by, only for what has to dry. → Pasan por lo menos # días, solo por lo que tiene que secar.
When the job is finished is not known: no work has a time of your own yet. → No se sabe cuándo termina el trabajo: ninguna tarea tiene todavía un tiempo suyo.
The days here only show the order of the work and what has to dry. → Los días de aquí solo muestran el orden del trabajo y lo que tiene que secar.
At least one day of work, done * at the earliest. → Por lo menos un día de trabajo; terminado * como muy pronto.
Water in the shower from * at the earliest. → Agua en la ducha desde * como muy pronto.
done on Day # → el día #
on Day # → el día #
Day # → Día #
At least # hours after the membrane is finished (page #). → Por lo menos # horas después de terminar la membrana (página #).
At least # hours at # °F and #% humidity; longer when it is colder (page #). → Por lo menos # horas a # °F y #% de humedad; más tiempo si hace más frío (página #).
At the low side of the shower floor → En el lado bajo del piso de la ducha
At the saw → En la cortadora
Every straight cut of the job, by size: set the fence once and cut all pieces of a line. → Todos los cortes rectos de la obra, por tamaño: ajuste la guía una vez y corte todas las piezas de una línea.
The size is the part that is kept. → La medida es la parte que se queda.
Write the number on each piece; it is on the drawing of its surface, with the surface first (2-7 is cut 7 on surface 2). → Escriba el número en cada pieza; está en el dibujo de su superficie, con la superficie primero (2-7 es el corte 7 de la superficie 2).
Measure on site first. → Mida primero en la obra.
Leave the cuts along the last wall until the tile beside them is set. → Deje los cortes de la última pared hasta que el azulejo de al lado esté puesto.
Leave the cuts along the last wall and round the niche until the tile beside them is set. → Deje los cortes de la última pared y de alrededor del nicho hasta que el azulejo de al lado esté puesto.
Straight across → Recto a lo ancho
To length → Al largo
To width → Al ancho
Keep → Se queda
Numbers → Números
Cuts at an angle → Cortes en ángulo
Lay the tile face up with its long side across and the part you keep at the left, or at the bottom for a lengthwise cut; for a corner, as named in the line. → Ponga el azulejo cara arriba, con el lado largo a lo ancho y la parte que se queda a la izquierda, o abajo si el corte va a lo largo; si es una esquina, como dice la línea.
Mark both sides, then set the guide by the marks: the angle, from straight across or for a lengthwise cut from the long side, is there to check it. → Marque los dos lados y ajuste la guía por las marcas: el ángulo, medido desde el corte recto a lo ancho o, si el corte va a lo largo, desde el lado largo, sirve para comprobarlo.
Angle → Ángulo
Marks → Marcas
Across → A lo ancho
Lengthwise → A lo largo
Upper left corner cut off → Se corta la esquina superior izquierda
Upper right corner cut off → Se corta la esquina superior derecha
Only the upper left corner is kept → Solo se queda la esquina superior izquierda
Only the upper right corner is kept → Solo se queda la esquina superior derecha
@ at the top, @ at the bottom → @ arriba, @ abajo
@ at the left, @ at the right → @ a la izquierda, @ a la derecha
@ along the long side, @ along the end → @ por el lado largo, @ por el extremo
† is cut both ways, so it stands in two lines. → † se corta en los dos sentidos, por eso está en dos líneas.
Pieces in one line differ by less than about @. → Las piezas de una línea difieren en menos de unas @.
Pieces in one line differ by less than @. → Las piezas de una línea difieren en menos de @.
# other pieces need a notch, a hole, an angle or a template: see the sheet of each surface. → Otras # piezas llevan muesca, hueco, ángulo o plantilla: vea la hoja de cada superficie.
One other piece needs a notch, a hole, an angle or a template: see the sheet of each surface. → Otra pieza lleva muesca, hueco, ángulo o plantilla: vea la hoja de cada superficie.
Backer → Tablero
Backer board → Tablero de respaldo
Backer board, *. → Tablero de respaldo, *.
Waterproofing, *. → Impermeabilización, *.
Work plan, *. → Plan de trabajo, *.
Buying list, *. → Lista de compras, *.
Floor warming, *. → Piso con calefacción, *.
Floor warming, * → Piso con calefacción, *
Taking out the old, *. → Demolición de lo viejo, *.
The floor under the tile, *. → El piso debajo del azulejo, *.
The floor under the tile, * → El piso debajo del azulejo, *
Job package, *. → Paquete de la obra, *.
*: job package → *: paquete de la obra
*: labels → *: etiquetas
*: waterproofing → *: impermeabilización
*: the floor under the tile → *: el piso debajo del azulejo
*: taking out the old → *: demolición de lo viejo
*: floor warming → *: piso con calefacción
*: backer board → *: tablero de respaldo
*: work plan → *: plan de trabajo
*: buying list → *: lista de compras
For ~. → Para ~.
Band and corners lap at least @, and go on every seam and fastener (page #). → La banda y las esquinas traslapan por lo menos @, y van sobre cada junta y cada tornillo (página #).
Bare studs, then ~, then ~ → Montantes a la vista, luego ~, luego ~
Bare studs, then ~ → Montantes a la vista, luego ~
Cement board that is up, then ~, then ~ → Tablero de cemento ya colocado, luego ~, luego ~
Cement board that is up, then ~ → Tablero de cemento ya colocado, luego ~
Plywood or OSB, then ~, then ~ → Madera contrachapada u OSB, luego ~, luego ~
Plywood or OSB, then ~ → Madera contrachapada u OSB, luego ~
Concrete, then ~, then ~ → Concreto, luego ~, luego ~
Concrete, then ~ → Concreto, luego ~
Concrete slab, then ~, then ~ → Losa de concreto, luego ~, luego ~
Concrete slab, then ~ → Losa de concreto, luego ~
Drywall that stays, then ~, then ~ → Tablaroca que se queda, luego ~, luego ~
Drywall that stays, then ~ → Tablaroca que se queda, luego ~
Cement board on studs → Tablero de cemento sobre montantes
Cement board → Tablero de cemento
Concrete slab → Losa de concreto
Drywall → Tablaroca
Drywall that stays → Tablaroca que se queda
Made up for the sample: cement board on studs, sloped mortar bed → Inventado para el ejemplo: tablero de cemento sobre montantes, base de mortero con pendiente
Before the mortar sets, check with a straight edge that no tile edge stands more than your limit of @ above the next one. → Antes de que el mortero fragüe, revise con una regla que ningún borde de azulejo sobresalga del siguiente más que su límite de @.
Before the mortar sets, check with a straight edge that no tile edge stands more than your limit of @ above the next one, beyond what the bow of the tile itself makes. → Antes de que el mortero fragüe, revise con una regla que ningún borde de azulejo sobresalga del siguiente más que su límite de @, aparte de lo que cause la curvatura del propio azulejo.
Begin at the thermostat’s wall and press the cable into the mat as drawn, # pegs from run to run. → Empiece en la pared del termostato y meta el cable a presión en el tapete como está dibujado, a # clavijas de un tramo a otro.
Begin at the thermostat’s wall and press the cable into the mat as drawn, # studs from run to run. → Empiece en la pared del termostato y meta el cable a presión en el tapete como está dibujado, a # botones de un tramo a otro.
Behind the tile → Detrás del azulejo
Under the tile → Debajo del azulejo
Under the tile of *. → Debajo del azulejo de *.
Benches, curbs and sills → Bancos, bordillos y repisas
Besides those boxed with the drain → Además de las que vienen en la caja del desagüe
Black lines: the sheets, each # tiles across and # up. → Líneas negras: las hojas, cada una de # azulejos de ancho y # de alto.
Trim the others in place, after the whole ones are set out dry. → Recorte las demás en su lugar, después de presentar en seco las enteras.
Sizes are what is left of the tile, at its widest, as the pattern lies. → Las medidas son lo que queda del azulejo, en lo más ancho, según va el patrón.
Left of each → Queda de cada una
Cut at → Cortar en
tips of tiles only → solo puntas de azulejos
a piece out of it, for what is in the way → se le quita un pedazo, por lo que estorba
* square: ready inside corner; open square: outside corner. → Cuadro *: rincón prefabricado; cuadro vacío: esquina exterior.
Blue: sealant, no grout. → Azul: sellador, sin lechada.
Green: trim or band. → Verde: perfil o banda.
Purple: the level line of the room. → Morado: la línea de nivel del cuarto.
Yellow: cut tiles, with the number of the cut. → Amarillo: azulejos cortados, con el número del corte.
Yellow: cut boards. → Amarillo: tableros cortados.
Gray: whole sheets. → Gris: hojas enteras.
Pink: cuts with a very narrow part. → Rosa: cortes con una parte muy angosta.
Red dashes: layout lines. → Rayas rojas: líneas de trazo.
Red outline: the first tile. → Contorno rojo: el primer azulejo.
Red outline: the first tile or sheet. → Contorno rojo: el primer azulejo o la primera hoja.
Tile on sheets has no numbers: see the list of sheets. → El azulejo en hojas no lleva números: vea la lista de hojas.
Numbers in circles: corners. → Números en círculos: esquinas.
Brown dashes: studs. → Rayas cafés: montantes.
Brown: bands, or corners that are coated first. → Café: bandas, o rincones que se cubren primero.
Dots: screws. → Puntos: tornillos.
Circles: pipes and valve. → Círculos: tubos y válvula.
Order of setting the tile → Orden para colocar el azulejo
This follows from the corners of the drawing: tile that runs behind goes first, and tile that stops against it or laps over it comes after and is cut to it. → Sale de las esquinas del dibujo: primero va el azulejo que pasa por detrás, y después el que termina contra él o lo tapa, cortado a su medida.
Measure those cuts when the tile they meet is set. → Mida esos cortes cuando ya esté puesto el azulejo con el que topan.
Where the corners leave the order open, it is our own. → Donde las esquinas no lo deciden, el orden es nuestro.
What to set → Qué se coloca
Cut to the tile of → Cortado contra el azulejo de
All but the lowest row, on a straight board fixed level. → Todo menos la hilera más baja, sobre una regla fijada a nivel.
The lowest row, cut down to the floor tile. → La hilera más baja, cortada hasta el azulejo del piso.
Not set yet: hold a tile of it in place, with its joint, and cut to that. → Todavía sin colocar: sostenga en su lugar un azulejo de esa superficie, con su junta, y corte contra él.
After the tile → Después del azulejo
How long to wait → Cuánto esperar
Grouting → Poner la lechada
Grout stays out of the joints that get sealant. → No ponga lechada en las juntas que llevan sellador.
Fixtures, glass and door come last, by their makers’ instructions. → Al final van los accesorios, el vidrio y la puerta, según las instrucciones de sus fabricantes.
*: cut this hole square. → *: corte este hueco cuadrado.
It has to take the plasterguard of the valve, @ × @, whose front stands flush with the finished tile. → Tiene que dejar pasar el protector de yeso de la válvula, @ × @, cuyo frente queda al ras del azulejo terminado.
It is drawn @ square, and the tile is cut larger by its edge gap. → Está dibujado cuadrado, de @ de lado, y el azulejo se corta más grande por la junta de su borde.
The drawing shows it round, @ across, only for its place. → El dibujo lo muestra redondo, de @ de diámetro, solo para indicar su lugar.
Hold the trim against the hole before you cut: its plate has to cover it all round. → Ponga la placa de la válvula sobre el hueco antes de cortar: tiene que taparlo por todos lados.
*, opened out flat → *, desplegado en plano
The back is in the middle and the four sides are folded outwards; their outer edges are the front of the niche. → El fondo está en el centro y los cuatro lados están doblados hacia afuera; sus bordes exteriores son el frente del nicho.
Left side, @ → Lado izquierdo, @
Right side, @ → Lado derecho, @
Sill, @ → Repisa inferior, @
Top, @ → Parte de arriba, @
Hatched: laps. → Rayado: traslapes.
Boards are drawn edge to edge. → Los tableros están dibujados borde con borde.
Screws are drawn at least # in from the edge, which is our starting value. → Los tornillos están dibujados a por lo menos # pulg del borde, un valor inicial nuestro.
Boards: seal seams and corners ~ and every screw with the sealant their maker names. → Tableros: selle las juntas y esquinas ~ y cada tornillo con el sellador que indica su fabricante.
Bring the cold lead down in a conduit that begins no more than @ over the floor. → Baje el cable frío por un conducto que empiece a no más de @ sobre el piso.
Burn thin-set in with the flat side, comb it with the KERDI-TROWEL or a # x # in V-notch, bed the sheet and work it down until it is fully covered behind, without air pockets (page #). → Apriete el mortero de capa delgada con el lado liso, péinelo con la KERDI-TROWEL o una llana en V de # x # pulg, asiente la hoja y presiónela hasta que quede cubierta por completo por detrás, sin bolsas de aire (página #).
Buy → Comprar
To buy → Por comprar
To buy, with #% waste → Por comprar, con #% de desperdicio
Buy octagons that match the small squares, or clip square tile; whole ones are not in the cut list. → Compre octágonos que casen con los cuadros chicos, o recorte azulejo cuadrado; los enteros no están en la lista de cortes.
By → Por
By @ at its highest spot and up to @ at its lowest, with mortar and tile but without mat or board. → @ en su punto más alto y hasta @ en el más bajo, con mortero y azulejo pero sin tapete ni tablero.
By how much joints are staggered, and the distance from corners, are our starting values. → Cuánto se desfasan las juntas y la distancia a las esquinas son valores iniciales nuestros.
By how much they are staggered, and how far screws stay from the edge, are our starting values. → Cuánto se desfasan y qué tan lejos del borde van los tornillos son valores iniciales nuestros.
The distance from corners is our starting value. → La distancia a las esquinas es un valor inicial nuestro.
The # in between boards on walls and the # in of stagger are our starting values. → Las # pulg entre tableros en paredes y las # pulg de desfase son valores iniciales nuestros.
Cable → Cable
Cable to ground → Cable a tierra
Cable, ohms → Cable, ohmios
Sensors, ohms → Sensores, ohmios
Ceramic or porcelain tile on cement board → Azulejo de cerámica o porcelanato sobre tablero de cemento
Ceramic or porcelain tile on drywall → Azulejo de cerámica o porcelanato sobre tablaroca
Ceramic or porcelain tile on mortar bed → Azulejo de cerámica o porcelanato sobre base de mortero
Check by tape before anything is cut or ordered. → Compruebe con cinta métrica antes de cortar o pedir nada.
Check every product with its maker before ordering. → Compruebe cada producto con su fabricante antes de pedir.
Check it against the measured surfaces and the makers’ data sheets before ordering. → Compárela con las superficies medidas y las hojas técnicas de los fabricantes antes de pedir.
Check it with a level, and do not make it plumb after cutting. → Compruébela con un nivel, y no la ponga a plomo después de cortar.
Check its data sheet before ordering. → Revise su hoja técnica antes de pedir.
Check its data sheet. → Revise su hoja técnica.
Check their data sheets. → Revise sus hojas técnicas.
Check on site first → Primero, revisar en la obra
Check that everything is solid, clean and flat, that the drain is fixed, and that the shower floor falls to it all the way. → Revise que todo esté firme, limpio y plano, que el desagüe esté fijo y que todo el piso de la ducha tenga caída hacia él.
Check the bare surface with a straightedge in several directions. → Revise la superficie sin azulejo con una regla en varias direcciones.
Your limits for this tile: no gap wider than @ in @, or @ in @. → Sus límites para este azulejo: ninguna separación mayor de @ en @, o de @ en @.
Level it first where it is worse. → Nivele primero donde sea mayor.
Checked against the real product → Comparado con el producto real
Checked with a straightedge after: → Revisado con regla después:
Choose a sealant or mark the edge as free, under Setting. → Elija un sellador o marque el borde como libre, en Setting.
Choose which one laps over, under Setting. → Elija cuál tapa al otro, en Setting.
Choose which tile runs behind, under Setting. → Elija qué azulejo pasa por detrás, en Setting.
Neither tile covers the edge of the other at: *. → Ninguno de los azulejos tapa el borde del otro en: *.
Cuts do not allow for the tile on the next surface at: *. → Los cortes no toman en cuenta el azulejo de la superficie siguiente en: *.
No movement joint at: *. → Falta junta de movimiento en: *.
side # to # (*) → lado # a # (*)
side # to # → lado # a #
Side # to # → Lado # a #
Corner # to # → Esquina # a #
Diagonal # to # → Diagonal # a #
Its edge shows along @ of outside corners. → Su borde queda a la vista en @ de esquinas exteriores.
It turns outside corners along @. → Dobla esquinas exteriores a lo largo de @.
One goes in every row: # piece, # with waste. → Va una en cada hilada: # pieza, # con desperdicio.
One goes in every row: # pieces, # with waste. → Va una en cada hilada: # piezas, # con desperdicio.
One goes in every row: # pieces, # with waste, of its corner piece *, which has a line of its own. → Va una en cada hilada: # piezas, # con desperdicio, de su pieza de esquina *, que tiene su propia línea.
One goes in every row: # pieces, # with waste, of its corner piece *, which you put on the list yourself: compare the number. → Va una en cada hilada: # piezas, # con desperdicio, de su pieza de esquina *, que usted puso en la lista: compare el número.
What the corners cover is not taken off the panels: the length of their legs is not known. → Lo que cubren las esquinas no se descuenta de los paneles: no se conoce el largo de sus lados.
The two legs of a corner piece cover @ of its row, by the size its maker gives. → Los dos lados de una pieza de esquina cubren @ de su hilada, según la medida que da su fabricante.
That is taken off the panels: # panels fewer. → Eso se descuenta de los paneles: # paneles menos.
That is taken off the panels: # panel fewer. → Eso se descuenta de los paneles: # panel menos.
They are not on this list: their item number is not known. → No están en esta lista: no se conoce su número de artículo.
Order its maker’s corner pieces for there: they are not counted here. → Pida para esas partes las piezas de esquina de su fabricante: no están contadas aquí.
Counted with offcuts used, as stacked stone is set: # pieces in place of #, before waste. → Contado con los recortes usados, como se coloca la piedra apilada: # piezas en lugar de #, antes del desperdicio.
Order tile with a finished edge (such as bullnose) for there, polish it, or choose a trim under Setting. → Pida azulejo con borde terminado (como bullnose) para esas partes, púlalo, o elija un perfil en Setting.
Clean the grout haze → Limpiar el velo de lechada
Client → Cliente
Installer → Instalador
Date → Fecha
Signature → Firma
Closing floor → Piso del clóset
Coat # → Capa #
Each coat → Cada capa
Coat corners and where floor meets wall first, more than @ on either side. → Cubra primero los rincones y donde el piso toca la pared, más de @ a cada lado.
Coat round and over the flange twice; when dry, run LATASIL where the membrane meets the throat of the drain (page #). → Cubra dos veces alrededor y encima de la brida; cuando seque, ponga LATASIL donde la membrana toca la garganta del desagüe (página #).
Coat the corners ~ first, @ wide on both sides. → Cubra primero los rincones ~, @ de ancho a cada lado.
Coat the corners ~ first, about @ on each side. → Cubra primero los rincones ~, unas @ a cada lado.
Coat the corners ~ first, more than @ on each side. → Cubra primero los rincones ~, más de @ a cada lado.
Corners to coat first: @. → Rincones que se cubren primero: @.
Corners, edges and seams → Rincones, bordes y juntas
Correct this list by it. → Corrija esta lista según eso.
Cost → Costo
Counted from the drawings. → Contado de los dibujos.
The buying list is not complete yet. → La lista de compras aún no está completa.
The buying list is out of date. → La lista de compras no está al día.
Do not order from it. → No haga pedidos con ella.
Drawn after the list was worked out, so not counted: → Dibujado después de hacer la lista, así que no está contado:
Still counted, though it is no longer in the drawing: → Todavía contado, aunque ya no está en el dibujo:
Bring the list up to date in the app, then print this again. → Ponga la lista al día en la aplicación y vuelva a imprimir esta hoja.
What is missing or left over is named under Buying. → Lo que falta o sobra se nombra en la parte de compras.
Counted in sheets of # x # in, a size of our own to start with → Contado en hojas de # x # pulg, un tamaño inicial nuestro
Cover mat and wire with a full bed of modified thin-set at least @ thick, and set the tile. → Cubra el tapete y el cable con una cama completa de mortero de capa delgada modificado de por lo menos @ de espesor, y ponga el azulejo.
Coverage for: *. → Rendimiento para: *.
# gal pail, waterproofing, all coats → cubeta de # gal, impermeabilización, todas las capas
Curb width needed: #-#” minimum threshold. → Ancho necesario del bordillo: umbral de #-#” como mínimo.
Cut → Corte
Cut a strip a little long and trim it in place. → Corte la tira un poco larga y recórtela en su lugar.
Cut along the line where the old wall stays. → Corte por la línea donde se queda la pared vieja.
Cut out of it → Se le recorta
Cut pieces → Piezas cortadas
Cuts that differ by less than about @ share a number. → Los cortes que difieren en menos de unas @ comparten número.
Cuts that differ by less than @ share a number. → Los cortes que difieren en menos de @ comparten número.
Cuts: # piece in # kind → Cortes: # pieza de # tipo
Cuts: # pieces in # kind → Cortes: # piezas de # tipo
Cuts: # pieces in # kinds → Cortes: # piezas de # tipos
Face up, on the outline of the whole tile. → Con la cara hacia arriba, sobre el contorno del azulejo entero.
Some are used turned round. → Algunos se usan volteados.
Patterned tile lies here with its pattern as shown: look which end is cut off. → El azulejo con dibujo está aquí con su dibujo como se ve: fíjese qué extremo se corta.
Whole tiles: * # * #. → Azulejos enteros: * #, * #.
Whole tiles: *. → Azulejos enteros: *.
* # → * #
Day → Día
Days → Días
Depth from the finished tile → Profundidad desde el azulejo terminado
Depth is measured: from the finished wall to the face of the stringer behind the valve, not to the middle of the valve. → La profundidad se mide: de la pared terminada a la cara del travesaño detrás de la válvula, no al centro de la válvula.
Depth is measured: to the stringer → La profundidad se mide: hasta el travesaño
Difference → Diferencia
Diverter behind the wall → Desviador detrás de la pared
Diverter trim, between head and hand shower → Llave del desviador, entre regadera fija y de mano
Done → Hecho
Drain → Desagüe
Drain: * → Desagüe: *
A drain with a bonding flange, or a clamping ring with weep holes. → Un desagüe con brida de unión, o con anillo de fijación y orificios de drenaje.
Abrade and clean the flange, coat it twice, and run a bead of silicone or urethane at the throat of the drain (pages # and #). → Lije y limpie la brida, cúbrala dos veces y ponga un cordón de silicona o uretano en la garganta del desagüe (páginas # y #).
Coat from the bed onto the drain flange, set pieces of reinforcing fabric about @ long round it in the liquid, and coat everything again when it is dry (page #). → Cubra desde la base hasta encima de la brida del desagüe, asiente alrededor pedazos de malla de refuerzo de unas @ de largo en el líquido, y vuelva a cubrir todo cuando seque (página #).
Run it onto the flange of the drain by its data sheet. → Llévela hasta encima de la brida del desagüe según su hoja técnica.
The KERDI collar of the drain is bedded in thin-set on the bonding flange and the floor (pages # to #). → El collar KERDI del desagüe se asienta con mortero de capa delgada sobre la brida de unión y el piso (páginas # a #).
Drawn with the thermostat # in (# mm) up, our own starting value. → Dibujado con el termostato a # pulg (# mm) de altura, un valor inicial nuestro.
Dries after it → Se seca después
Dry film: # to # mils in all. → Película seca: de # a # milésimas en total.
Dry film: at least # mils on a solid wall above the floor cove or tub. → Película seca: por lo menos # milésimas en pared firme, arriba del encuentro con el piso o la tina.
Dry film: at least about # mils in all. → Película seca: por lo menos unas # milésimas en total.
Emptied, date and time → Vaciada, fecha y hora
Filled, date and time → Llenada, fecha y hora
Enter how many litres one bag makes to count bags. → Indique cuántos litros rinde una bolsa para contar bolsas.
Enter those sizes before any tile is cut or glass is ordered. → Anote esas medidas antes de cortar azulejo o pedir el vidrio.
Enter what one box holds to count boxes. → Indique cuánto trae una caja para contar cajas.
Entrance → Entrada
Every # in → Cada # pulg
Fabric is not needed in corners; # in fabric can be set there in the wet coat (pages # and #). → No hace falta malla en los rincones; se puede asentar ahí malla de # pulg en la capa fresca (páginas # y #).
Field → Campo
Field tile → Azulejo del campo
*: @ joints, *. → *: juntas de @, *.
*: set in *. → *: póngalo con *.
The drawings count on @ of mortar behind the tile once it is pressed in, and a # x # in trowel usually leaves about @ (half its notch, held at 45 degrees; our own figure): check yours before you cut at a corner. → Los dibujos cuentan con @ de mortero detrás del azulejo ya presionado, y una llana de # x # pulg suele dejar unas @ (la mitad de su ranura, sostenida a 45 grados; cifra nuestra): revise el suyo antes de cortar en una esquina.
The drawings count on @ of mortar behind the tile once it is pressed in: check yours before you cut at a corner. → Los dibujos cuentan con @ de mortero detrás del azulejo ya presionado: revise el suyo antes de cortar en una esquina.
@ joints, *. → Juntas de @, *.
Leave @ open at the edges of the surface and around openings, for sealant or trim. → Deje @ libres en los bordes de la superficie y alrededor de los huecos, para sellador o perfil.
Leave @ open at the edges of the surface and around openings, for sealant or trim, but not in the doorway where the tile goes on. → Deje @ libres en los bordes de la superficie y alrededor de los huecos, para sellador o perfil, pero no en la puerta por donde sigue el azulejo.
*: # whole sheets, # cut → *: # hojas enteras, # cortadas
*: # whole sheet, # cut → *: # hoja entera, # cortadas
*: # whole sheets → *: # hojas enteras
*: # whole, # cut → *: # enteros, # cortados
*: # whole → *: # enteros
*: every tile loses its corners here, so there are no lines to snap. → *: aquí todos los azulejos pierden sus esquinas, así que no hay líneas que marcar.
Lay it by the sizes of the cuts. → Colóquelo según las medidas de los cortes.
*: lay the sheet outlined in red first, with the marked corner of its lowest left tile where the lines cross. → *: ponga primero la hoja marcada en rojo, con la esquina señalada de su azulejo de abajo a la izquierda donde se cruzan las líneas.
*: lay the sheet outlined in red first, with the marked corner of its marked tile where the lines cross. → *: ponga primero la hoja marcada en rojo, con la esquina señalada de su azulejo marcado donde se cruzan las líneas.
*: lay the sheet outlined in red first, with the middle of its lowest left tile where the lines cross. → *: ponga primero la hoja marcada en rojo, con el centro de su azulejo de abajo a la izquierda donde se cruzan las líneas.
*: lay the sheet outlined in red first, with the middle of its marked tile where the lines cross. → *: ponga primero la hoja marcada en rojo, con el centro de su azulejo marcado donde se cruzan las líneas.
*: lay the tile outlined in red first, with its lower left corner where the lines cross. → *: ponga primero el azulejo marcado en rojo, con su esquina de abajo a la izquierda donde se cruzan las líneas.
*: lay the tile outlined in red first, with the marked corner where the lines cross. → *: ponga primero el azulejo marcado en rojo, con la esquina señalada donde se cruzan las líneas.
*: lay the tile outlined in red first, with its middle where the lines cross. → *: ponga primero el azulejo marcado en rojo, con su centro donde se cruzan las líneas.
Keep the joint between sheets the same as inside them. → Deje entre las hojas la misma junta que tienen por dentro.
It is in the lowest row of whole tiles; the cut tiles below that row can follow. → Está en la hilada más baja de azulejos enteros; los cortados de abajo pueden ir después.
*: rows of * move by #%. → *: las hiladas de * se corren #%.
*: set all of it first. → *: póngalo todo primero.
*: hold each tile that meets it in its place, mark the outline one joint away, and cut it with a wet saw, inside corners with a grinder. → *: presente en su sitio cada azulejo que lo toca, marque el contorno a una junta de distancia y córtelo con sierra de agua; las esquinas interiores, con amoladora.
*: snap the red lines: *; *. → *: marque con el tiralíneas las líneas rojas: *; *.
the level one from *, to * → la de nivel desde *, hasta *
the upright one from *, to * → la vertical desde *, hasta *
the line across the sheet from *, to * → la línea a lo ancho de la hoja desde *, hasta *
the line up the sheet from *, to * → la línea a lo alto de la hoja desde *, hasta *
one from *, to * → una desde *, hasta *
the other from *, to * → la otra desde *, hasta *
the level one is the edge of the surface → la de nivel es el borde de la superficie
the upright one is the edge of the surface → la vertical es el borde de la superficie
the line across the sheet is the edge of the surface → la línea a lo ancho de la hoja es el borde de la superficie
the line up the sheet is the edge of the surface → la línea a lo alto de la hoja es el borde de la superficie
one is the edge of the surface → una es el borde de la superficie
the other is the edge of the surface → la otra es el borde de la superficie
@ from corner # towards corner # → @ de la esquina # hacia la esquina #
corner # → la esquina #
Fill corners and where floor meets wall smooth with fortified thin-set, then coat them first, about @ wide. → Rellene y alise los rincones y donde el piso toca la pared con mortero de capa delgada fortificado; luego cúbralos primero, unas @ de ancho.
Fill gaps over @, then coat corners and where floor meets wall first, @ on both sides, twice. → Rellene las separaciones de más de @; luego cubra primero los rincones y donde el piso toca la pared, @ a cada lado, dos veces.
Fill pinholes before the second coat. → Tape los poros antes de la segunda capa.
Fill the mat with SET, ALL-SET, FAST-SET or an unmodified thin-set, comb more of it over the mat, and set the tile. → Llene el tapete con SET, ALL-SET, FAST-SET o un mortero de capa delgada sin modificar, peine más encima y ponga el azulejo.
Find out whether the house is from before #. → Averigüe si la casa es de antes de #.
Find the real ones first: if they are elsewhere, enter it under Cutting and print again. → Busque primero los de verdad: si están en otro lugar, anótelo en Cutting e imprima de nuevo.
Finish → Acabado
Finished wall to the back of the mounting bracket: # +/-#" (# mm). → De la pared terminada a la parte de atrás del soporte: # +/-#" (# mm).
First run starts → El primer tramo empieza
Fixtures → Accesorios
Fixtures and glass → Accesorios y vidrio
Fixtures, glass and clean up → Accesorios, vidrio y limpieza
Flat and level → Plano y nivel
Flat enough → Lo bastante plano
Flatness: your own limits under Setting. → Planitud: los límites que usted puso en Setting.
Floor → Piso
Floors → Pisos
Wall → Pared
Walls → Paredes
Floor sensor → Sensor de piso
*: # point, listed on its sheet. → *: # punto, anotado en su hoja.
*: # points, listed on its sheet. → *: # puntos, anotados en su hoja.
Fold KERDI-BAND over the outside edges ~. → Doble KERDI-BAND sobre las esquinas exteriores ~.
For → Para
For # side, in pieces of @. → Para # lado, en piezas de @.
For # sides, in pieces of @. → Para # lados, en piezas de @.
For # sides, in rolls of @. → Para # lados, en rollos de @.
For # side, in rolls of @. → Para # lado, en rollos de @.
About @ is left over, with the waste of the job counted. → Sobran unos @, contando el desperdicio del trabajo.
These rolls are for # lines of this list together: # rolls in all, before rounding up. → Estos rollos son para # líneas de esta lista juntas: # rollos en total, antes de redondear hacia arriba.
Counted only as wide as the steps. → Se cuenta solo el ancho de los escalones.
Nothing is counted for the other @ of that side of the floor. → No se cuenta nada para los otros @ de ese lado del piso.
The one at the side of the floor that falls is counted, but not in the drawing. → El del lado del piso con pendiente está contado, pero no aparece en el dibujo.
For chipping hammers with a motor, OSHA’s Table 1 asks for water at the point of impact, or a shroud with a dust collector, and indoors a respirator of at least APF 10 as well. → Para martillos demoledores con motor, la Tabla 1 de OSHA pide agua en el punto de impacto, o una cubierta con aspiradora de polvo, y bajo techo además un respirador de APF 10 por lo menos.
Tile, mortar and cement board give off silica dust. → El azulejo, el mortero y el tablero de cemento sueltan polvo de sílice.
For tile over @ long your limit is #%, because the bow of long tile makes edges stand out. → Para azulejo de más de @ de largo su límite es #%, porque la curvatura del azulejo largo hace que los bordes sobresalgan.
Found → Encontrado
To settle first → Por aclarar primero
This wet floor falls #%. → Este piso mojado tiene una pendiente de #%.
Your limit is #% towards the drain. → Su límite es de #% hacia el desagüe.
Check the bare surface with a straightedge, and level it where it is worse than your limit. → Revise la superficie sin azulejo con una regla y nivélela donde pase de su límite.
Before the mortar sets, check the edges of the tile with a straight edge. → Antes de que el mortero fragüe, revise con una regla los bordes del azulejo.
On every surface → En todas las superficies
The sheets of the surfaces name these by their letter. → Las hojas de las superficies los nombran por su letra.
What the sizes in corners count on is on the first page: measure the last tile at each corner in place before cutting it. → En la primera página se explica cómo se calculan las medidas en las esquinas: mida en su lugar la última pieza de cada esquina antes de cortarla.
All cuts are of *. → Todos los cortes son de *.
* hangs over * on *, where nothing can hold it. → * queda sobre * en *, donde nada la puede sujetar.
Move it: the nearest free place at this height is with its middle @ from the left. → Muévala: el lugar libre más cercano a esta altura queda con su centro a @ de la izquierda.
At this height the wall has no free place long enough: choose another height, a shorter bar or another wall. → A esta altura la pared no tiene un lugar libre lo bastante largo: elija otra altura, una barra más corta u otra pared.
☐ What stood where the new shower goes: a tub, a tiled shower, a ready shower pan, or nothing? → ☐ ¿Qué había donde va la ducha nueva: una tina, una ducha con azulejo, un plato de ducha prefabricado o nada?
Nothing is counted for it yet. → Todavía no se cuenta nada por ello.
☐ How high did the old tile go? → ☐ ¿Hasta qué altura llegaba el azulejo viejo?
Until it is said, * is counted as high as the new tile. → Mientras no se diga, * se cuenta hasta la altura del azulejo nuevo.
Until it is said, * are counted as high as the new tile. → Mientras no se diga, * se cuentan hasta la altura del azulejo nuevo.
☐ Does the old floor come out, and what is it? → ☐ ¿Se quita el piso viejo, y de qué es?
* is not in the list yet. → * todavía no está en la lista.
* are not in the list yet. → * todavía no están en la lista.
Wall above the old tile → Pared encima del azulejo viejo
Found behind the old tile, to be repaired: → Encontrado detrás del azulejo viejo, por reparar:
Found when opened → Encontrado al abrir
From @ to @ from the left, and from @ to @ from the bottom. → De @ a @ desde la izquierda, y de @ a @ desde abajo.
From a feather edge to #-# in at once. → Desde cero hasta #-# pulg de una vez.
From the bottom → Desde abajo
From the left → Desde la izquierda
From the face of one support to the face of the next, below the floor. → De la cara de un apoyo a la cara del siguiente, debajo del piso.
Gap of @ under a straightedge @ long → Separación de @ bajo una regla de @ de largo
Step of @ between two tiles → Desnivel de @ entre dos azulejos
Out of plumb: up to @. → Fuera de plomo: hasta @.
Top leans @ away from the room over @ → La parte de arriba se inclina @ hacia afuera del cuarto en @ de altura
Top leans @ into the room over @ → La parte de arriba se inclina @ hacia el cuarto en @ de altura
Gets wet, and nothing keeps it dry yet: *. → Se moja, y todavía nada lo protege: *.
Gets wet, but no waterproofing chosen: *. → Se moja, pero no se ha elegido impermeabilización: *.
Glass door or screen → Puerta o panel de vidrio
Goes on → Va sobre
Goes out → Sale
Set aside and put back → Se aparta y se vuelve a poner
Grout → Lechada
Grouted → Con lechada
Hand shower → Regadera de mano
*, to its middle → *, a su centro
Handed over by → Entregado por
Received by → Recibido por
Hang backer board → Poner tablero de respaldo
Has a very narrow part → Tiene una parte muy angosta
Have a licensed electrician plan the circuit, the box and the connection for # W at # V before the wall is closed. → Pida a un electricista con licencia que planee el circuito, la caja y la conexión para # W a # V antes de cerrar la pared.
Have the power to the room switched off at the panel, and test that it is. → Haga cortar la luz del cuarto en el tablero eléctrico, y compruebe que no hay corriente.
Heat near a fireplace or cooktop, and handrails, are not checked either. → Tampoco se revisan el calor cerca de una chimenea o estufa ni los pasamanos.
Steps, * → Escalones, *
Steps from the side → Escalones vistos de lado
Step → Escalón
Nosing → Perfil de borde
Before tile → Antes del azulejo
With the tile on → Con el azulejo puesto
floor on top → piso de arriba
# steps, each @ high with the tile on → # escalones, cada uno de @ de alto con el azulejo puesto
# steps, each @ high with the tile on, treads @ deep from nosing to nosing → # escalones, cada uno de @ de alto con el azulejo puesto, huellas de @ de fondo de borde a borde
# steps, @ to @ high with the tile on → # escalones, de @ a @ de alto con el azulejo puesto
# steps, @ to @ high with the tile on, treads @ deep from nosing to nosing → # escalones, de @ a @ de alto con el azulejo puesto, huellas de @ de fondo de borde a borde
One step, each @ high with the tile on → Un escalón, de @ de alto con el azulejo puesto
The last step is @ high at one end and @ at the other, because * falls along it. Put the steps at the low side, or have a level strip cast there. → El último escalón tiene @ de alto en un extremo y @ en el otro, porque * baja a lo largo de él. Ponga los escalones en el lado bajo, o haga colar allí una franja a nivel.
With the tile on, the steps are not even: @ at step #, @ at step #. They may differ by @ in one flight. → Con el azulejo puesto, los escalones no son parejos: @ en el escalón #, @ en el escalón #. Pueden variar @ en un mismo tramo.
With the tile on, the steps are not even: @ at step #, @ at steps # to #. They may differ by @ in one flight. → Con el azulejo puesto, los escalones no son parejos: @ en el escalón #, @ en los escalones # a #. Pueden variar @ en un mismo tramo.
With the tile on, the steps are not even: @ at step #, @ at steps # and #. They may differ by @ in one flight. → Con el azulejo puesto, los escalones no son parejos: @ en el escalón #, @ en los escalones # y #. Pueden variar @ en un mismo tramo.
With the tile on, the steps are not even: @ at steps # to #, @ at step #. They may differ by @ in one flight. → Con el azulejo puesto, los escalones no son parejos: @ en los escalones # a #, @ en el escalón #. Pueden variar @ en un mismo tramo.
With the tile on, the steps are not even: @ at steps # and #, @ at step #. They may differ by @ in one flight. → Con el azulejo puesto, los escalones no son parejos: @ en los escalones # y #, @ en el escalón #. Pueden variar @ en un mismo tramo.
A step rises @ with the tile on, at step #. The most is @. → Un escalón sube @ con el azulejo puesto: el escalón #. Lo máximo es @.
A step rises @ with the tile on, at steps # to #. The most is @. → Hay escalones que suben @ con el azulejo puesto: del # al #. Lo máximo es @.
A step rises only @ with the tile on, at step #. The least is @. → Un escalón sube solo @ con el azulejo puesto: el escalón #. Lo mínimo es @.
A tread is @ deep from nosing to nosing. The least is @. → Una huella tiene @ de fondo de borde a borde. Lo mínimo es @.
The treads differ by @ in depth. They may differ by @ in one flight. → Las huellas varían @ en fondo. Pueden variar @ en un mismo tramo.
Raise the floor at the foot by @, for example with the same tile and mortar in front of the steps, or take the first tread down that much before tiling. → Suba @ el piso al pie, por ejemplo con el mismo azulejo y mortero frente a los escalones, o rebaje esa medida la primera huella antes de poner azulejo.
The first step is @ lower than the others: build its tread up by that much before tiling. → El primer escalón es @ más bajo que los demás: suba su huella esa medida antes de poner azulejo.
The last step to the floor on top is @ lower than the others: that floor has to come up by as much, or every tread down. → El último escalón hasta el piso de arriba es @ más bajo que los demás: ese piso tiene que subir lo mismo, o bajar todas las huellas.
The last step to the floor on top is @ higher than the others: build the treads up, each by its share. → El último escalón hasta el piso de arriba es @ más alto que los demás: suba las huellas, cada una la parte que le toca.
Limits taken here: a step at most @ high, treads at least @ deep, @ between the highest and the lowest. → Límites usados aquí: escalón de @ de alto como máximo, huellas de @ de fondo como mínimo, @ entre el más alto y el más bajo.
Measure every step from edge to edge, left and right, and write the heights beside those above. → Mida cada escalón de borde a borde, a la izquierda y a la derecha, y anote las alturas junto a las de arriba.
Even out the steps first, with patch or mortar that its maker allows on this base, and let it cure. → Primero empareje los escalones, con un mortero o compuesto que su fabricante permita sobre esta base, y déjelo curar.
Lay a tread and a riser dry, with the nosing, and check the height to the next step. → Presente en seco una huella y una contrahuella, con el perfil de borde, y revise la altura hasta el siguiente escalón.
Start at the top or keep people off: a tread that is stepped on early comes loose. → Empiece por arriba o no deje pasar a nadie: una huella que se pisa antes de tiempo se despega.
Cut each nosing to the width of the step and press it into fresh mortar, level and in line with the riser tile, then set the tread tile against it with a joint between. → Corte cada perfil al ancho del escalón y asiéntelo en mortero fresco, a nivel y alineado con el azulejo de la contrahuella; luego ponga el azulejo de la huella contra él, con una junta entre los dos.
Leave a joint for sealant where a tread meets the riser behind it. → Deje una junta para sellador donde la huella se encuentra con la contrahuella de atrás.
Measure the finished steps again before grouting. → Mida otra vez los escalones terminados antes de poner la lechada.
Limits: International Building Code 2021, sections 1011.5.2 and 1011.5.4, read on up.codes on 2026-12-25. Homes often come under another code (IRC), which was not read. The local building department decides, also about handrails, landings and how far a nosing stands out. → Límites: International Building Code 2021, secciones 1011.5.2 y 1011.5.4, leídas en up.codes el 2026-12-25. Las casas suelen regirse por otro código (IRC), que no se leyó. Decide la oficina local de construcción, también sobre pasamanos, descansos y cuánto sobresale el borde.
Height: * → Altura: *
At least up to the shower head (page #). → Por lo menos hasta la regadera (página #).
The sheet names no height. → La hoja no indica altura.
Up to the shower head at least is our starting value. → Por lo menos hasta la regadera es nuestro valor inicial.
Heights → Alturas
Heights are from the drawing. → Las alturas son del dibujo.
Heights are from the drawing, over the floor line of the room; the sheet of a wall measures from the bottom edge of that wall, so its numbers can differ. → Las alturas son del dibujo, sobre la línea del piso del cuarto; la hoja de una pared mide desde el borde inferior de esa pared, así que sus números pueden ser distintos.
Heights are measured from the bathroom floor. → Las alturas se miden desde el piso del baño.
Heights are measured from the countertop, @ above the floor. → Las alturas se miden desde la cubierta, a @ sobre el piso.
Holes and depths are from the makers’ sheets named on the buying list. → Los huecos y las profundidades son de las hojas de los fabricantes que se nombran en la lista de compras.
Hold the real parts against them before the wall is closed. → Compárelos con las piezas reales antes de cerrar la pared.
Notch @ wide and @ deep in the top edge, @ from the left end. → Muesca de @ de ancho y @ de fondo en el borde superior, a @ del extremo izquierdo.
Notch @ wide and @ deep in the bottom edge, @ from the left end. → Muesca de @ de ancho y @ de fondo en el borde inferior, a @ del extremo izquierdo.
Notch @ wide and @ deep in the left edge, @ from the bottom end. → Muesca de @ de ancho y @ de fondo en el borde izquierdo, a @ del extremo inferior.
Notch @ wide and @ deep in the right edge, @ from the bottom end. → Muesca de @ de ancho y @ de fondo en el borde derecho, a @ del extremo inferior.
Notch @ wide and @ high out of the upper left corner. → Muesca de @ de ancho y @ de alto en la esquina superior izquierda.
Notch @ wide and @ high out of the upper right corner. → Muesca de @ de ancho y @ de alto en la esquina superior derecha.
Notch @ wide and @ high out of the lower left corner. → Muesca de @ de ancho y @ de alto en la esquina inferior izquierda.
Notch @ wide and @ high out of the lower right corner. → Muesca de @ de ancho y @ de alto en la esquina inferior derecha.
Hole @ across. → Hueco de @ de diámetro.
Hole @ × @, @ from the left and @ from the bottom of the tile. → Hueco de @ × @, a @ de la izquierda y a @ de la parte de abajo del azulejo.
Hole in the wall → Hueco en la pared
Holes for pipes (*): before drilling, hold each fitting to the wall and check that its plate covers the hole and that the tile face is within the depth its maker allows. → Huecos para tubos (*): antes de perforar, presente cada accesorio en la pared y compruebe que su placa tape el hueco y que la cara del azulejo quede dentro de la profundidad que permite su fabricante.
Seal round the pipe before the plate goes on. → Selle alrededor del tubo antes de poner la placa.
How high and for how long is for the local code and the inspector to say. → Hasta qué altura y por cuánto tiempo lo dicen el código local y el inspector.
How many → Cuántos
How stiff each wood is was worked back from the spans there that stiffness decides. → La rigidez de cada madera se calculó a partir de los claros de esa tabla en los que decide la rigidez.
How to cut the roll → Cómo cortar el rollo
How to cut the sheets → Cómo cortar las hojas
I approve the design as shown here, for: *. → Apruebo el diseño como se muestra aquí, para: *.
If in doubt, treat them as if they did and leave them alone until a trained and accredited professional has taken samples: do not sand, scrape, drill, sweep or vacuum them (EPA). → Si hay duda, trátelos como si lo tuvieran y no los toque hasta que un profesional capacitado y acreditado tome muestras: no los lije, raspe, perfore, barra ni aspire (EPA).
Old flooring, its backing and other building materials can hold asbestos. → Los pisos viejos, su respaldo y otros materiales de construcción pueden tener asbesto.
If it is: whoever is paid to disturb painted surfaces there has to be certified for lead-safe work (EPA). → Si lo es: quien cobre por trabajar superficies pintadas ahí tiene que estar certificado para trabajo seguro con plomo (EPA).
The house is from before #: whoever is paid to disturb painted surfaces there has to be certified for lead-safe work (EPA). → La casa es de antes de #: quien cobre por trabajar superficies pintadas ahí tiene que estar certificado para trabajo seguro con plomo (EPA).
Small repairs of up to @ of paint in a room are excepted, but not when painted surfaces are demolished. → Se exceptúan las reparaciones chicas de hasta @ de pintura en un cuarto, pero no cuando se demuelen superficies pintadas.
If one is off, enter them all under On site, correct the drawing there and print again: the cuts change with it. → Si alguna no coincide, anótelas todas en On site, corrija ahí el dibujo e imprima de nuevo: los cortes cambian con él.
Measure the surface and fill in the sizes on this sheet. → Mida la superficie y anote las medidas en esta hoja.
If the floor or counter is off level, trust this line and check the cuts below it. → Si el piso o la cubierta no está a nivel, confíe en esta línea y revise los cortes de abajo.
In ~ take the @ band: the boards are screwed there, and it has to reach @ past the screws (page #). → En ~ use la banda de @: ahí van atornillados los tableros, y tiene que pasar @ más allá de los tornillos (página #).
In a corner with screws the band has to reach @ past them, for which the # in band may be needed (page #). → En un rincón con tornillos la banda tiene que pasar @ más allá de ellos; para eso puede hacer falta la banda de # pulg (página #).
In all → En total
In an inside corner, tile that stops against the next surface’s tile is cut to clear it, and in an outside corner tile that laps over or is mitered runs on to its face, both with the mortar thickness entered. → En un rincón, el azulejo que topa con el de la superficie siguiente se corta para librarlo, y en una esquina exterior el azulejo que tapa o va a inglete llega hasta la cara del otro, los dos con el espesor de mortero indicado.
Sizes are to the bare surface. → Las medidas son a la superficie sin azulejo.
Where a corner is not decided, cuts go to the bare surface. → Donde una esquina no está decidida, los cortes llegan a la superficie sin azulejo.
Measure the last tile at each corner in place before cutting it. → Mida en su lugar el último azulejo de cada esquina antes de cortarlo.
In bags. → En bolsas.
In the drawing → En el dibujo
In the words of the sheet → Según dice la hoja
In this order → En este orden
Inside corner → Rincón
Inside corner, @ band → Rincón, banda de @
Inside corner, floor to wall → Rincón, piso con pared
Outside edge → Esquina exterior
It goes on light sage green and is ready for the second coat when it is evenly olive green (pages # and #). → Se aplica verde claro y está lista para la segunda capa cuando queda verde olivo parejo (páginas # y #).
It has to lie between # and # ohms. → Tiene que estar entre # y # ohmios.
It is not an approval of the floor: someone qualified decides about its structure. → No es una aprobación del piso: sobre su estructura decide alguien calificado.
It is out of level by @ from its highest to its lowest mark, which tile does not mind; a tub, cabinets and doors may. → Está desnivelado @ de la marca más alta a la más baja; al azulejo no le afecta, pero a una tina, gabinetes o puertas quizá sí.
It is pink when wet and solid red when dry, in # to #-# hours; in cold or damp conditions it can take #. → Es rosa cuando está fresca y rojo sólido cuando seca, en # a #-# horas; con frío o humedad puede tardar #.
When both coats are fully dry, with no pink left (page #). → Cuando las dos capas estén secas del todo, sin nada de rosa (página #).
It leaves out much that the handbook says about each assembly. → Deja fuera mucho de lo que el manual dice de cada sistema.
Its cuts and those beside it are made for that. → Sus cortes y los de al lado están hechos para eso.
Its manual names no distance from a toilet or a floor drain: @ from the middle of a toilet drain is taken from Schluter, @ from a floor drain from its own rule for vents. → Su manual no indica distancia a un inodoro ni a un desagüe de piso: @ desde el centro del desagüe del inodoro se toma de Schluter, y @ desde un desagüe de piso, de su propia regla para rejillas.
Its middle, marked in red, is @ from the left edge and @ from the bottom edge of the whole tile, so it lies off this tile. → Su centro, marcado en rojo, está a @ del borde izquierdo y a @ del borde de abajo del azulejo entero, así que queda fuera de este azulejo.
Its middle, marked in red, is @ from the left edge and @ from the bottom edge of the whole tile. → Su centro, marcado en rojo, está a @ del borde izquierdo y a @ del borde de abajo del azulejo entero.
Its middle, marked in red, is @ outside the left edge and @ from the bottom edge of the whole tile, so it lies off this tile. → Su centro, marcado en rojo, está @ afuera del borde izquierdo y a @ del borde de abajo del azulejo entero, así que queda fuera de este azulejo.
Its middle, marked in red, is @ from the left edge and @ outside the bottom edge of the whole tile, so it lies off this tile. → Su centro, marcado en rojo, está a @ del borde izquierdo y @ afuera del borde de abajo del azulejo entero, así que queda fuera de este azulejo.
Its middle, marked in red, is @ outside the left edge and @ outside the bottom edge of the whole tile, so it lies off this tile. → Su centro, marcado en rojo, está @ afuera del borde izquierdo y @ afuera del borde de abajo del azulejo entero, así que queda fuera de este azulejo.
Its page does not give the size of the dot: @ is worked out for octagons with eight equal sides. → Su página no da el tamaño del cuadrito: @ se calculó para octágonos de ocho lados iguales.
Its page gives the sheet as # x # in, which is taken as what it covers → Su página da la hoja como de # x # pulg, y se toma como lo que cubre
Its place is under Places. → Su lugar está en Lugares.
Its sheet → Su hoja
Joint → Junta
Joists → Viguetas
Judge color, finish and grout from real samples in the light of the room. → Juzgue el color, el acabado y la lechada con muestras reales y la luz del cuarto.
KERDI-KERECK goes in all inside and outside corners (page #). → KERDI-KERECK va en todos los rincones y esquinas exteriores (página #).
KERDI-BAND: @. → KERDI-BAND: @.
KERDI-TROWEL # x # in, KERDI to wall or floor → KERDI-TROWEL de # x # pulg, KERDI a pared o piso
DITRA-HEAT/-XL-TROWEL # x # in, DITRA-HEAT or DITRA-XL to the floor → DITRA-HEAT/-XL-TROWEL de # x # pulg, DITRA-HEAT o DITRA-XL al piso
LATICRETE asks for tile of at least @ over STRATA_HEAT Mat, and * is *. → LATICRETE pide azulejo de por lo menos @ sobre STRATA_HEAT Mat, y * es *.
thinner → más delgado
Under thinner tile its manual wants a leveling compound over the mat first. → Bajo azulejo más delgado, su manual pide primero un compuesto nivelador sobre el tapete.
LATICRETE: lengths, power, distances and steps were read in ~. → LATICRETE: los largos, la potencia, las distancias y los pasos se leyeron en ~.
Schluter: lengths, power, distances and steps were read in ~. → Schluter: los largos, la potencia, las distancias y los pasos se leyeron en ~.
Laid in the mat → Puesto en el tapete
Lap each strip @ over the one before it, where the drawings are hatched. → Traslape cada tira @ sobre la anterior, donde los dibujos están rayados.
Lay all of them out dry in the order of their numbers, then set them with the same joint between sections as inside them. → Presente todas en seco en el orden de sus números, y luego péguelas con la misma junta entre secciones que por dentro.
Lay and test the heating cable and both sensors as on the floor warming sheet, before any mortar goes over them. → Ponga y pruebe el cable de calefacción y los dos sensores como dice la hoja del piso con calefacción, antes de cubrirlos con mortero.
Lay the floor sensor in the middle between two runs, @ into the warmed part, and not across the wire. → Ponga el sensor de piso en medio de dos tramos, @ dentro de la parte calentada, y sin cruzar el cable.
Lay the tips of both floor sensors in the middle between two runs, at least @ into the layout. → Ponga las puntas de los dos sensores de piso en medio de dos tramos, por lo menos @ dentro del trazo.
Layer → Capa
Leave about @ between mat and wall, and do not leave it open for more than a week. → Deje unas @ entre tapete y pared, y no lo deje descubierto más de una semana.
Leave the floor off for at least # days after grouting, longer for natural stone. → No encienda el piso por lo menos # días después de la lechada; más tiempo con piedra natural.
Leave the floor off for at least # days after grouting; the sheet of the wire says # hours, that of the mat # days. → No encienda el piso por lo menos # días después de la lechada; la hoja del cable dice # horas, la del tapete # días.
Length → Largo
Level at the end → Nivel al final
Level at the start → Nivel al principio
Lift one now and then: its whole back has to be covered. → Levante uno de vez en cuando: todo el reverso tiene que estar cubierto.
Linear drain → Desagüe lineal
Look at it from below, at a register or in a drilled hole: plywood or OSB, how thick, and tongue and groove or not. → Mírelo desde abajo, en una rejilla o en un hueco perforado: contrachapado u OSB, qué espesor, y si es machihembrado o no.
Look for pinholes and coat them again (page #). → Busque poros y vuelva a cubrirlos (página #).
Look for pipes and wires before every deep cut. → Busque tubos y cables antes de cada corte profundo.
Look over every seam, corner and pipe, and mend what is open. → Revise cada junta, esquina y tubo, y repare lo que esté abierto.
Lot or shade → Lote o tono
Mark one level line at the same height on this wall and on *, with a laser or a long level. → Marque una línea de nivel a la misma altura en esta pared y en *, con láser o un nivel largo.
Here it runs from *, to *. → Aquí va desde *, hasta *.
*: the next row starts @ above it. → *: la hilada siguiente empieza @ arriba de ella.
*: a row starts on it, with the bottom edge of its tiles. → *: una hilada empieza en ella, con el borde de abajo de sus azulejos.
Mark the toilet, cabinets, tub and floor registers, because the cable may not lie under or against them. → Marque el inodoro, los gabinetes, la tina y las rejillas del piso, porque el cable no puede ir debajo ni pegado a ellos.
Mark what stands on the floor. → Marque lo que está sobre el piso.
Material → Material
Materials → Materiales
Materials used → Materiales usados
Measure a third time when the tile is down. → Mida por tercera vez cuando el azulejo esté puesto.
Measure it before ordering or cutting. → Mídalo antes de pedir o cortar.
Measure on site before you cut. → Mida en la obra antes de cortar.
Measure the cable and the sensors with an ohmmeter while they are still on the spool, and write the readings below. → Mida el cable y los sensores con un óhmetro cuando todavía están en el carrete, y anote abajo las lecturas.
Measure the free span of the joists → Mida el claro libre de las viguetas
Measured → Medido
Measured on site (in) → Medido en la obra (pulg)
Measured on site (mm) → Medido en la obra (mm)
Your limit (in) → Su límite (pulg)
Your limit (mm) → Su límite (mm)
Miter: * → Inglete: *
Mortar → Mortero
Mortar, * → Mortero, *
Mortar, waterproofing, sealant, trim and movement joints are listed as they were entered. → El mortero, la impermeabilización, el sellador, los perfiles y las juntas de movimiento están como se indicaron.
The app does not judge whether they suit the wall or floor behind the tile, or each other: the installer has to settle that, by the local code and the makers’ instructions. → El programa no juzga si convienen a la pared o al piso detrás del azulejo, ni entre sí: eso lo tiene que resolver el instalador, según el código local y las instrucciones de los fabricantes.
Name → Nombre
Never switch it on while it is on the spool. → Nunca lo encienda mientras está en el carrete.
Niche → Nicho
Nipped chips are counted too. → También se cuentan las teselas recortadas.
Sections are numbered from the upper left, row by row. → Las secciones se numeran desde arriba a la izquierda, fila por fila.
Section → Sección
*, pattern ~: chips for each section → *, patrón ~: teselas de cada sección
*: make the sections on pattern ~, face up on mesh or face down on the mirrored pattern. → *: arme las secciones sobre el patrón ~, con la cara hacia arriba en malla o hacia abajo en el patrón espejado.
Its arrows show which way the veins run in each piece. → Sus flechas muestran hacia dónde corren las vetas en cada pieza.
*: lay all # pieces out dry on map ~ before setting any. → *: presente en seco las # piezas sobre el mapa ~ antes de pegar ninguna.
The full-size map is under Cutting. → El mapa a tamaño real está en Cutting.
The full-size pattern is under Cutting. → El patrón a tamaño real está en Cutting.
* (map ~) → * (mapa ~)
Inlay, map ~ → Incrustación, mapa ~
Mosaic, pattern ~ → Mosaico, patrón ~
*: a band @ wide, @ inside the edge of the surface. → *: una franja de @ de ancho, @ adentro del borde de la superficie.
*: a band @ wide, just inside the edge of the surface. → *: una franja de @ de ancho, justo adentro del borde de la superficie.
*: a band @ wide, just inside an outline of its own. → *: una franja de @ de ancho, justo adentro de un contorno propio.
*: a band @ wide, @ inside an outline of its own. → *: una franja de @ de ancho, @ adentro de un contorno propio.
*: a straight level strip @ wide. → *: una franja recta a nivel de @ de ancho.
*: a straight upright strip @ wide. → *: una franja recta vertical de @ de ancho.
No approval is recorded. → No hay ninguna aprobación registrada.
No coat thicker than # mils wet (pages # and #). → Ninguna capa de más de # milésimas en fresco (páginas # y #).
No lot numbers entered yet. → Todavía no hay números de lote.
No mortar chosen for *. → No se ha elegido mortero para *.
*: * → *: *
No plumber, inspector or installer has checked these sheets. → Ningún plomero, inspector ni instalador ha revisado estas hojas.
None of them has checked this sheet. → Ninguno de ellos ha revisado esta hoja.
No price entered. → Sin precio.
No spare is counted: @ is left on the roll. → No se cuenta repuesto: quedan @ en el rollo.
No spare sheet is counted, and nothing is added for the width of a saw cut: scoring and snapping loses nothing. → No se cuenta ninguna hoja de repuesto ni se agrega nada por el ancho del disco: rayar y quebrar no pierde material.
No time is entered for: *. → Falta el tiempo de: *.
The plan counts none, so it takes longer than it says. → El plan no lo cuenta, así que tarda más de lo que dice.
tear out and prepare → demoler y preparar
hang backer board → poner tablero de respaldo
waterproof → impermeabilizar
tile benches, curbs and sills → poner azulejo en bancos, bordillos y repisas
set shower floor tile → poner azulejo en el piso de la ducha
set wall tile → poner azulejo en paredes
set floor tile → poner azulejo en el piso
grout → lechada
seal corners and joints → sellar rincones y juntas
fixtures → accesorios
glass and clean up → vidrio y limpieza
fixtures, glass and clean up → accesorios, vidrio y limpieza
Tear out and prepare → Demoler y preparar
Waterproof → Impermeabilizar
Tile benches, curbs and sills → Poner azulejo en bancos, bordillos y repisas
Set shower floor tile → Poner azulejo en el piso de la ducha
Set wall tile → Poner azulejo en paredes
Set tile base → Poner el zócalo de azulejo
Floor tile, before anyone kneels on it → Azulejo del piso, antes de arrodillarse sobre él
Set floor tile → Poner azulejo en el piso
Seal corners and joints → Sellar rincones y juntas
Seal the stone → Sellar la piedra
Sealing the stone → Sellado de la piedra
Level the floor → Nivelar el piso
Lay floor warming → Poner la calefacción del piso
Water test → Prueba de agua (estanqueidad)
*, begin → *, empezar
*, finish → *, terminar
*, before grouting → *, antes de la lechada
Wall tile, before grouting → Azulejo de pared, antes de la lechada
Shower floor tile, before grouting → Azulejo del piso de la ducha, antes de la lechada
Floor tile, before grouting → Azulejo del piso, antes de la lechada
Wall tile → Azulejo de pared
Shower floor tile → Azulejo del piso de la ducha
Floor tile → Azulejo del piso
*: # hours, until * → *: # horas, hasta *
*: # days, until * → *: # días, hasta *
late that evening → tarde esa noche
The grout, before anyone steps on it → La lechada, antes de que alguien la pise
The grout, before the stone is sealed → La lechada, antes de sellar la piedra
The waterproofing, before the water test → La impermeabilización, antes de la prueba de agua
Water in the shower → Agua en la ducha
*: Grout after # hours → *: Lechada después de # horas
*: Time to grout # hours → *: Tiempo para la lechada: # horas
*: Open to foot traffic # hours → *: Se puede pisar a las # horas
*: Open to traffic and water after # hours → *: Se puede pisar y mojar después de # horas
*: Water exposure (intermittent) after # days → *: Contacto con agua (intermitente) después de # días
No wet slip resistance (DCOF) entered for *. → Falta la resistencia al deslizamiento en mojado (DCOF) de *.
No. → No.
Yes: ~ → Sí: ~
Nobody can see the cable afterwards. → Después nadie puede ver el cable.
Not counted, because of a problem to fix first: *. → No se contó, por un problema que hay que arreglar primero: *.
Go by the numbers, not by measuring the drawing. → Guíese por los números, no mida sobre el dibujo.
Scale #:#, @ for @, printed at actual size. → Escala #:#, @ por @, impreso a tamaño real.
Scale #:#, printed at actual size. → Escala #:#, impreso a tamaño real.
Scale full size, printed at actual size. → Escala natural, impreso a tamaño real.
Not known if * suit floors. → No se sabe si * sirven para pisos.
Not known if * suit wet areas. → No se sabe si * sirven para zonas mojadas.
Not known if * suits floors. → No se sabe si * sirve para pisos.
Not known if * suits wet areas. → No se sabe si * sirve para zonas mojadas.
Note → Nota
Nothing entered yet. → Todavía no se ha anotado nada.
Nothing found wrong, # points still to look at. → No se encontró nada mal; faltan # puntos por revisar.
Nothing measured yet. → Todavía no se ha medido nada.
Nothing on it. → No tiene nada.
Nothing stands on * in the drawing. → En el dibujo no hay nada sobre *.
Nothing to do on this job → Nada que hacer en esta obra
Numbers at the edges: seams from the left and from the bottom. → Números en los bordes: juntas desde la izquierda y desde abajo.
Numbers at the edges: where each strip begins, from the left and from the bottom. → Números en los bordes: dónde empieza cada tira, desde la izquierda y desde abajo.
On a stainless steel flange it is glued with KERDI-FIX, at least @ wide (page #). → Sobre una brida de acero inoxidable se pega con KERDI-FIX, por lo menos @ de ancho (página #).
On site that morning → En la obra esa mañana
On the label → En la etiqueta
On the list → En la lista
On the spool → En el carrete
On the studs, cut as on the board sheets → Sobre los montantes, cortado como en las hojas del tablero
Over the subfloor, cut as on the board sheets → Sobre el contrapiso, cortado como en las hojas del tablero
On walls the upper one lies over the lower one; that order is ours, so that water runs over the lap. → En paredes la de arriba tapa a la de abajo; ese orden es nuestro, para que el agua corra sobre el traslape.
On wood the mortar has to be a modified one. → Sobre madera el mortero tiene que ser modificado.
One bag fills # litres of joint, worked out from its coverage table → Una bolsa llena # litros de junta, calculado de su tabla de rendimiento
One box fills # litres of joint, worked out from its coverage table → Una caja llena # litros de junta, calculado de su tabla de rendimiento
One crew, one thing after the other. → Una cuadrilla, una cosa después de la otra.
The speeds are the ones you entered. → Los tiempos son los que usted indicó.
One is connected, the other is the spare. → Uno se conecta, el otro es el repuesto.
Only from the scan so far: *. → Hasta ahora solo del escaneo: *.
Options → Opciones
Outlet → Tomacorriente
Outlets and switches are drawn as the box in the wall, without its cover plate. → Los tomacorrientes y apagadores están dibujados como la caja en la pared, sin su placa.
Measure the real box before cutting. → Mida la caja real antes de cortar.
Leave no more than @ beside it, so that the plate covers the cut. → No deje más de @ a su lado, para que la placa cubra el corte.
Where the box lies more than @ behind the face of the tile, it needs a box extender: ask the electrician. → Donde la caja quede a más de @ detrás de la cara de la pieza, necesita una extensión de caja: pregunte al electricista.
Over DITRA-HEAT Schluter wants its own SET, ALL-SET or FAST-SET, or an unmodified thin-set. → Sobre DITRA-HEAT, Schluter pide su propio SET, ALL-SET o FAST-SET, o un mortero de capa delgada sin modificar.
Part → Parte
Photos → Fotos
Piece → Pieza
Pieces → Piezas
Pieces to cut → Piezas por cortar
Place → Lugar
Places → Lugares
Plasterguard of the rough valve: Face of plasterguard should be flush with finished wall line. → Protector de la válvula: la cara del protector debe quedar al ras de la pared terminada.
Plasterguard: #" (# mm) by #" (# mm). → Protector de la válvula: #" (# mm) por #" (# mm).
Plug the drain, fill the shower floor to just under the top of the curb or a dam at the entrance, and mark the level. → Tape el desagüe, llene el piso de la ducha hasta justo debajo de la parte de arriba del bordillo o de una barrera en la entrada, y marque el nivel.
Plug the drain. → Tape el desagüe.
Pour * without a break. → Vierta * sin interrupción.
Pour only when it is dry as its sheet says. → Vierta solo cuando esté seco como dice su hoja.
Poured over *, at least @ over the highest spot → Vertido sobre *, por lo menos @ sobre el punto más alto
Power → Potencia
Price → Precio
Product → Producto
Punch list → Lista de pendientes
Punch list: # point open → Lista de pendientes: falta # punto
Punch list: # points open → Lista de pendientes: faltan # puntos
Punch list: all done → Lista de pendientes: todo hecho
Put up the backer board, *: ~ on the board sheets, with screws every @. → Ponga el tablero de respaldo, *: ~ en las hojas del tablero, con tornillos cada @.
Set the * mat over the whole floor, by its maker’s instructions. → Ponga el tapete * en todo el piso, según las instrucciones de su fabricante.
Waterproof the surface with *, in the order of the waterproofing sheets, and test it before any tile. → Impermeabilice la superficie con *, en el orden de las hojas de impermeabilización, y pruébela antes de poner azulejo.
Waterproof the surface with *, strip ~, in the order of the waterproofing sheets, and test it before any tile. → Impermeabilice la superficie con *, tira ~, en el orden de las hojas de impermeabilización, y pruébela antes de poner azulejo.
Waterproof the surface with *, strips ~, in the order of the waterproofing sheets, and test it before any tile. → Impermeabilice la superficie con *, tiras ~, en el orden de las hojas de impermeabilización, y pruébela antes de poner azulejo.
Waterproof the surface with *, by its maker’s instructions, and test it before any tile. → Impermeabilice la superficie con *, según las instrucciones de su fabricante, y pruébela antes de poner azulejo.
The * is waterproof itself. → * ya es impermeable.
Set it and seal its joints as on the waterproofing sheets, and test it before any tile. → Póngalo y selle sus juntas como en las hojas de impermeabilización, y pruébelo antes de poner azulejo.
This surface gets wet, and no waterproofing is chosen for it. → Esta superficie se moja, y no se ha elegido impermeabilización.
That has to be settled and in place before any tile. → Eso tiene que estar resuelto y puesto antes de poner azulejo.
Keep a movement joint @ wide free of mortar and grout, level across the sheet, with its middle @ up from the lowest point of the surface. → Deje libre de mortero y lechada una junta de movimiento de @ de ancho, a nivel a lo ancho de la hoja, con su centro a @ del punto más bajo de la superficie.
Keep a movement joint @ wide free of mortar and grout, straight up the sheet, with its middle @ from the leftmost point of the surface. → Deje libre de mortero y lechada una junta de movimiento de @ de ancho, vertical en la hoja, con su centro a @ del punto más a la izquierda de la superficie.
Fill it with sealant at the end. → Rellénela con sellador al final.
Set the profile there, *, into the mortar with the tile. → Coloque ahí el perfil, *, en el mortero junto con el azulejo.
Rake the mortar out of the movement joints. → Saque el mortero de las juntas de movimiento.
Sealant goes over a backer rod: @ deep in joints up to @ wide, half as deep as wide in wider ones, unless its maker says otherwise. → El sellador va sobre un cordón de respaldo: @ de profundidad en juntas de hasta @ de ancho, y la mitad del ancho en las más anchas, salvo que su fabricante diga otra cosa.
Sealant goes over a backer rod, @ to @ deep where the tile is thick enough, unless its maker says otherwise. → El sellador va sobre un cordón de respaldo, de @ a @ de profundidad donde el grueso del azulejo alcance, salvo que su fabricante diga otra cosa.
The movement joint @ up lies over a joint of the slab. → La junta de movimiento a @ de altura queda sobre una junta de la losa.
The movement joint @ from the left lies over a joint of the slab. → La junta de movimiento a @ de la izquierda queda sobre una junta de la losa.
Measure that joint again before you snap the first line: the tile follows it. → Vuelva a medir esa junta antes de marcar la primera línea: el azulejo se guía por ella.
A joint of the slab lies @ beside the movement joint. → Una junta de la losa queda a @ de la junta de movimiento.
Cover the whole floor with a crack isolation membrane that its maker approves for this. → Cubra todo el piso con una membrana antifractura que su fabricante apruebe para esto.
A movement joint is @ wide. → Una junta de movimiento mide @ de ancho.
Outdoors at least @ is asked for where joints are up to @ apart, and @ up to @. → En exteriores se piden al menos @ con juntas a no más de @ entre sí, y @ hasta @.
The least is @, and @ is better. → El mínimo es @, y @ es mejor.
A joint where the slab moves is not carried through the tile. → Una junta donde la losa se mueve no continúa a través del azulejo.
The movement joint has to lie right over it: no membrane bridges it. → La junta de movimiento tiene que quedar justo encima: ninguna membrana la salva.
* is @ high, and the tile @ thick. → * mide @ de alto, y el azulejo @ de grueso.
Choose the height that fits. → Elija la altura que corresponda.
Movement joint across, middle @ up → Junta de movimiento horizontal, centro a @ de altura
Movement joint up, middle @ from the left → Junta de movimiento vertical, centro a @ de la izquierda
This wall is drawn as it was found, out of plumb: its top leans @ into the room over @. → Esta pared está dibujada como se encontró, fuera de plomo: arriba se inclina @ hacia el cuarto en @ de altura.
This wall is drawn as it was found, out of plumb: its top leans @ away from the room over @. → Esta pared está dibujada como se encontró, fuera de plomo: arriba se inclina @ hacia afuera del cuarto en @ de altura.
Read in → Leído en
Read in: ~ → Leído en: ~
Readings → Lecturas
Real ones differ in height and in how far their point runs out, so lay a few of the real ones out dry and compare them before relying on the cuts. → Los reales varían en altura y en qué tan larga es su punta; presente algunos en seco y compárelos antes de confiar en los cortes.
Real ones differ in how round their shoulders and how blunt their points are, so lay a few of the real ones out dry and compare them before relying on the cuts. → Los reales varían en lo redondo de los hombros y lo romo de las puntas; presente algunos en seco y compárelos antes de confiar en los cortes.
The arms of real crosses can be wider or slimmer, so lay a few of the real ones out dry and compare them before relying on the cuts. → Los brazos de las cruces reales pueden ser más anchos o más delgados; presente algunas en seco y compárelas antes de confiar en los cortes.
Real tile and stone differ from piece to piece. → El azulejo y la piedra reales varían de una pieza a otra.
Robe hook → Gancho para bata
Roll → Rollo
Roll # → Rollo #
Room → Cuarto
Room for cable → Espacio para cable
Rough-in: #" Rough-In. → Profundidad para empotrar: #".
Row of screws → Fila de tornillos
Sand off paint and glue, and vacuum. → Lije la pintura y el pegamento, y aspire.
Schluter’s Shower System Installation Handbook (#, page #) allows at most @ on walls. → El manual de instalación Shower System de Schluter (#, página #) permite como máximo @ en paredes.
Schluter’s rules for gaps were not read. → No se leyeron las reglas de Schluter sobre separaciones.
Screws: every @. → Tornillos: cada @.
Screws # to # in from the edge (USG screw sheet). → Tornillos a # a # pulg del borde (hoja de tornillos de USG).
Seal the boards with KERDI-BAND, centered: ~ on every seam and every row of screws. → Selle los tableros con KERDI-BAND, centrada: ~ en cada junta y cada fila de tornillos.
Sealant → Sellador
Sealant on the seams of boards: @. → Sellador en las juntas de los tableros: @.
Seam → Junta
Seam (sealant) → Junta (sellador)
Seams and inside corners → Juntas y rincones
Seams are lapped @, or butted with KERDI-BAND centered over the joint (page #). → Las juntas se traslapan @, o van a tope con KERDI-BAND centrada encima (página #).
Seams, corners and screw heads → Juntas, esquinas y cabezas de tornillo
Seams, rows of screws and outside edges → Juntas, filas de tornillos y esquinas exteriores
Seen from above. → Visto desde arriba.
Seen from the front. → Visto de frente.
Self-leveler → Nivelador
Self-leveler is counted as heavy as mortar. → El nivelador se cuenta tan pesado como el mortero.
Set KERDI-BAND in the inside corners ~ folded in the middle, at least @ on each side. → Ponga KERDI-BAND en los rincones ~ doblada a la mitad, por lo menos @ a cada lado.
Set KERDI-BAND in the inside corners ~, folded in the middle, at least @ on each side. → Ponga KERDI-BAND en los rincones ~, doblada a la mitad, por lo menos @ a cada lado.
Set strips ~ of *: Dampen a dry, porous wall. → Ponga las tiras ~ de *: humedezca la pared si está seca y porosa.
Set strip ~ of *: Dampen a dry, porous wall. → Ponga la tira ~ de *: humedezca la pared si está seca y porosa.
Set the DITRA-HEAT over the whole tiled floor, also where no cable goes, with a # x # in square notch. → Ponga el DITRA-HEAT en todo el piso con azulejo, también donde no va cable, con llana de ranuras cuadradas de # x # pulg.
Set the STRATA_HEAT Mat over the whole tiled floor, also where no cable goes, with a # x # in square notch. → Ponga el STRATA_HEAT Mat en todo el piso con azulejo, también donde no va cable, con llana de ranuras cuadradas de # x # pulg.
Setting out, in an order to start from → Trazo, en un orden para empezar
Sheet → Hoja
Sheet # → Hoja #
Sheets → Hojas
Short side not marked: *. → Lado corto sin marcar: *.
Short sides not marked: *. → Lados cortos sin marcar: *.
Shower arm and flange → Brazo de regadera y brida
Shower head → Regadera
Shower valve → Válvula de la ducha
Shower valve trim → Llave de la ducha
*: Seal every pipe by its data sheet. → *: selle cada tubo según su hoja técnica.
*: Shower head, mixing valve and anything else that goes through takes KERDI-SEAL-PS or -MV, KERDI-FIX or another suitable sealant (page #). → *: la regadera, la válvula mezcladora y todo lo demás que atraviese lleva KERDI-SEAL-PS o -MV, KERDI-FIX u otro sellador adecuado (página #).
*: notch @ × @, @ from the left, at the bottom → *: muesca de @ × @, a @ de la izquierda, abajo
*: notch @ × @, @ from the left, @ up → *: muesca de @ × @, a @ de la izquierda, a @ de altura
*: notch @ × @, at the left edge, @ up → *: muesca de @ × @, en el borde izquierdo, a @ de altura
*: notch @ × @, at the left edge, at the bottom → *: muesca de @ × @, en el borde izquierdo, abajo
*: hole @ × @, @ from the left, @ up → *: hueco de @ × @, a @ de la izquierda, a @ de altura
*: round hole @ across, middle @ from the left, @ up → *: hueco redondo de @ de diámetro, centro a @ de la izquierda, a @ de altura
Step in the edge → Escalón en el borde
Size → Medida
Sizes are made up. → Las medidas son inventadas.
Sizes are of the board as it stands on its wall, seen from the front, with the gaps already taken off. → Las medidas son del tablero como va en su pared, visto de frente, con las separaciones ya descontadas.
Sizes are to the bare board, seen from the front. → Las medidas son al tablero sin azulejo, visto de frente.
Sizes in inches, to the nearest #. → Medidas en pulgadas, redondeadas a #.
Sizes in millimetres, to the nearest #. → Medidas en milímetros, redondeadas a #.
Spans: ~ for No. # lumber, # lb per sq ft of people and furniture. → Claros: ~ para madera No. #, # lb por pie² de personas y muebles.
Stiffness: ~, which sums up the # TCNA Handbook: under all the load, usually L/# for ceramic or glass and L/# for natural stone. → Rigidez: ~, que resume el manual TCNA de #: con toda la carga, normalmente L/# para cerámica o vidrio y L/# para piedra natural.
Subfloors: Table A of the same note. → Contrapisos: Tabla A de la misma nota.
Stand-in: the real product is still to be confirmed → Provisional: falta confirmar el producto real
Studs are drawn @ apart, the first one that far from the left end. → Los montantes están dibujados cada @, el primero a esa distancia del extremo izquierdo.
Such tile is not counted apart. → Ese azulejo no se cuenta aparte.
Supply elbow for the hand shower → Codo de alimentación para la regadera de mano
Surface → Superficie
Surfaces → Superficies
T is the thermostat on the wall, the dashed line its cold lead, the ring the far end of the cable. → T es el termostato en la pared, la línea de rayas su cable frío, y el aro el extremo final del cable.
Take photos of the whole floor with a tape in the picture, and measure again. → Tome fotos de todo el piso con una cinta métrica en la foto, y mida de nuevo.
Taking out the old → Demolición de lo viejo
Tape set in the liquid is for extra protection at changes of plane, and over gaps wider than @ (page #). → La cinta asentada en el líquido es protección extra en los cambios de plano y sobre separaciones de más de @ (página #).
Tax, delivery and labor are never in this list. → Los impuestos, la entrega y la mano de obra nunca están en esta lista.
The cable goes nowhere in the grey. → El cable no va en ninguna parte de lo gris.
The cable has to be within #% of the value on its silver tag, with no connection to the ground braid. → El cable tiene que estar dentro del #% del valor de su etiqueta plateada, sin conexión con la malla de tierra.
The cable never crosses or touches itself, and is never cut. → El cable nunca se cruza ni se toca a sí mismo, y nunca se corta.
The cable stays @ off walls and fixed cabinets. → El cable queda a @ de paredes y gabinetes fijos.
The chips are cut from # x # in stone tiles here; the real ones are the user’s choice. → Aquí las teselas se cortan de losas de piedra de # x # pulg; las reales las elige el usuario.
The stones are # x # in tiles here; the real ones are the user’s choice. → Aquí las piedras son losas de # x # pulg; las reales las elige el usuario.
The dotted parts ~ follow at the end of this sheet, larger. → Las partes punteadas ~ están al final de esta hoja, más grandes.
The numbers of the cuts are too small to read here. → Aquí los números de los cortes son demasiado chicos para leerse.
Where no part is marked, there are no numbered cuts. → Donde no hay parte marcada, no hay cortes numerados.
The fabric is optional: @ on the floor and @ up the wall, @ on each side of an upright corner (pages # and #). → La malla es opcional: @ en el piso y @ hacia arriba en la pared, @ a cada lado de un rincón vertical (páginas # y #).
The floor gets higher → El piso sube
The front door is at the bottom of the drawing; the corner at the top right is a closet. → La puerta de entrada está abajo en el dibujo; la esquina de arriba a la derecha es un clóset.
The instructions in the box and the local code decide, and an electrician everything electrical. → Deciden las instrucciones de la caja y el código local, y un electricista en todo lo eléctrico.
The instructions of this membrane were not read. → No se leyeron las instrucciones de esta membrana.
@ on both sides of every corner is our starting value. → @ a cada lado de cada rincón es nuestro valor inicial.
The instructions of * were not read: laps, coats and waiting times here are for you to fill in from its data sheet. → No se leyeron las instrucciones de *: los traslapes, las capas y los tiempos de espera los tiene que completar usted con su hoja técnica.
The joints of the subfloor are not in the drawing: keep the seams off them. → Las juntas del contrapiso no están en el dibujo: no deje las juntas del tablero encima de ellas.
The maker’s own instructions and the local code decide. → Deciden las instrucciones del fabricante y el código local.
The number at each mark is how deep the self-leveler gets there; sand is the highest, blue the lowest. → El número en cada marca es el espesor que tendrá ahí el nivelador; color arena es lo más alto, azul lo más bajo.
The outline crosses itself. → El contorno se cruza consigo mismo.
The surface has no area. → La superficie no tiene área.
The path of the cable is this app’s own drawing. → El recorrido del cable es un dibujo propio de este programa.
The splice between cold lead and cable goes into the floor, under the tile: cut the mat, and the subfloor if need be, to sink it in. → El empalme entre el cable frío y el cable va dentro del piso, debajo del azulejo: corte el tapete, y si hace falta el contrapiso, para hundirlo.
The thermostat brings a ground fault breaker of # mA. → El termostato trae protección de falla a tierra de # mA.
Then test the insulation at # V. → Después pruebe el aislamiento a # V.
Thicker wall: * → Pared más gruesa: *
Thin wall: ~ might be needed → Pared delgada: puede hacer falta ~
Without blocking in tile: * → Sin refuerzo detrás del azulejo: *
Thickness → Espesor
Thicknesses are our own starting values until a wall was opened. → Los espesores son valores iniciales nuestros hasta que se abra una pared.
Think of doors, the toilet flange, the dishwasher and the step to the next room. → Piense en las puertas, la brida del inodoro, el lavaplatos y el escalón al cuarto siguiente.
This is what makers’ sheets and the table of the code say, worked out from what was entered. → Esto es lo que dicen las hojas de los fabricantes y la tabla del código, calculado con lo que se indicó.
Threshold: must be level → Umbral: tiene que estar a nivel
Tight? → ¿Sin fugas?
Tile → Azulejo
Stone → Piedra
Glass → Vidrio
Tile is set on → El azulejo va sobre
Tile set → Juego de azulejo
Tile set or sheet → Juego u hoja de azulejo
Tile: * → Azulejo: *
# to # minutes after the second coat; # hours for large and heavy tile mortar (page #). → de # a # minutos después de la segunda capa; # horas con mortero para azulejo grande y pesado (página #).
After the water test, which is strongly recommended before any tile (page #). → Después de la prueba de agua, que se recomienda mucho antes de poner azulejo (página #).
By its data sheet. → Según su hoja técnica.
When dry to the touch, after the flood test (pages # and #). → Cuando esté seca al tacto, después de la prueba de estanqueidad (páginas # y #).
When dry; where the sun reaches it, cover it within # hours (page #). → Cuando esté seca; donde le dé el sol, cúbrala antes de # horas (página #).
You can follow at once. → Se puede seguir de inmediato.
You can follow at once (page #). → Se puede seguir de inmediato (página #).
Each large tile has @ clipped off its corners, measured along the sides. → A cada azulejo grande se le quitan @ de las esquinas, medidas a lo largo de los lados.
Stars and crosses are drawn @ from point to point, with straight sides and the same joint all round. → Las estrellas y cruces están dibujadas de @ de punta a punta, con lados rectos y la misma junta alrededor.
The lanterns are drawn with sides that swing in and out evenly, @ wide and @ from point to point. → Los faroles están dibujados con lados que entran y salen parejo, de @ de ancho y @ de punta a punta.
The scales are drawn as a half round @ wide, with hollows that leave the same joint all round. → Las escamas están dibujadas como un medio círculo de @ de ancho, con huecos que dejan la misma junta alrededor.
To seal: *. → Por sellar: *.
nothing goes through → nada la atraviesa
# inside corners → # rincones
# inside corner → # rincón
# outside corners → # esquinas exteriores
# outside corner → # esquina exterior
# drain → # desagüe
# drains → # desagües
# pipe → # tubo
# pipes → # tubos
# mixing valve → # válvula mezcladora
# mixing valves → # válvulas mezcladoras
To settle before work starts → Por resolver antes de empezar
To tile → Por cubrir
Toilet → Inodoro
Total → Total
Total so far, without # item that has no cost → Total hasta ahora, sin # artículo que no tiene costo
Total so far, without # items that have no cost → Total hasta ahora, sin # artículos que no tienen costo
No total yet: nothing on this list has a price → Aún no hay total: nada de esta lista tiene precio
Trim or band → Perfil o banda
Trim or band, @ long → Perfil o banda, @ de largo
Tub → Tina
Tub spout → Salida de la tina
Shower head @ → Regadera @
Tub spout @ → Salida de la tina @
Hand shower @ → Regadera de mano @
Pot filler @ → Llave para ollas @
Tub surround niche → Nicho de la tina
Tub surround niche, * → Nicho de la tina, *
Tub surround bench, * → Banco de la tina, *
Bathroom floor, * → Piso del baño, *
Tub spout drop: no less than #" (# mm) but no more than #" (# mm) long. → Bajada del surtidor de la tina: no menos de #" (# mm) ni más de #" (# mm) de largo.
Two coats with a # in nap roller, each dried to an even color. → Dos capas con rodillo de pelo de # pulg, cada una seca hasta un color parejo.
Two coats, each # to # mils wet: check with a wet film gauge. → Dos capas, cada una de # a # milésimas en fresco: compruebe con un medidor de película húmeda.
With a roller or brush at least two coats, the second at right angles to the first. → Con rodillo o brocha por lo menos dos capas, la segunda cruzada a la primera.
Two floor sensors come with each cable → Con cada cable vienen dos sensores de piso
Under the self-leveler of *, not thinned → Debajo del nivelador de *, sin diluir
Under the self-leveler of *. → Debajo del nivelador de *.
Unproven until checked on site: measure every surface before cutting, and cut one test tile of each kind. → Sin comprobar hasta revisarlo en la obra: mida cada superficie antes de cortar, y corte un azulejo de prueba de cada tipo.
Use the joint of the sheet. → Use la junta de la hoja.
Valve → Válvula
Valve behind the wall → Válvula detrás de la pared
Vanity → Mueble del lavabo
Wait. → Espere.
Wait. # hours after the final cure at # °F and #% humidity, # hours after it at # to # °F; mortar beds have to be # hours old before they are coated (pages # and #). → Espere. # horas después del curado final a # °F y #% de humedad, # horas después a # a # °F; las bases de mortero tienen que tener # horas antes de cubrirse (páginas # y #).
Waiting times are the longest that the maker’s sheet names, mostly for about # °F. Cold and damp make them longer: the sheet and the feel of the work decide, not this plan. → Los tiempos de espera son los más largos que indica la hoja del fabricante, casi siempre para unos # °F. El frío y la humedad los alargan: deciden la hoja y el estado del trabajo, no este plan.
Warm floor of * → Piso con calefacción de *
Warmed → Calentado
Waterproofing → Impermeabilización
Weight → Peso
Weight, about → Peso, aprox.
Wet or odd material weighs more. → El material mojado o fuera de lo común pesa más.
Weights are worked out from ~, which takes most of them from ~. → Los pesos se calcularon con ~, que toma la mayoría de ~.
Weights: ~, which takes most of them from ~. → Pesos: ~, que toma la mayoría de ~.
Weights are worked out from ~. → Los pesos se calcularon con ~.
Weights: ~. → Pesos: ~.
What → Qué
What comes out → Qué sale
What happens to it → Qué se hace con ello
What lies on the joists → Qué hay sobre las viguetas
What the law asks depends on the place. → Lo que pide la ley depende del lugar.
What waits → Qué espera
What was found → Qué se encontró
When → Cuándo
Where → Dónde
Where it goes → Dónde va
Where the cold lead joins the wire goes into the mat too, at least @ from the wall and covered with mortar. → La unión del cable frío con el cable también va en el tapete, por lo menos a @ de la pared y cubierta con mortero.
Where the waiting times come from → De dónde salen los tiempos de espera
Where two walls meet, the board that goes up first runs on behind the other: add the thickness of the board to that piece. → Donde se juntan dos paredes, el tablero que se pone primero pasa por detrás del otro: agregue a esa pieza el espesor del tablero.
Where, measured to the finished wall → Dónde, medido a la pared terminada
Whole job → Toda la obra
Width × height → Ancho × alto
Window → Ventana
Without it nobody can say how far they bend. → Sin eso nadie puede decir cuánto se doblan.
Work → Trabajo
Work done → Trabajo hecho
Work plan → Plan de trabajo
Worst: nothing to measure along @; your limit there is @. → Lo peor: nada que medir en @; su límite ahí es @.
Worst: @ along @; your limit there is @. → Lo peor: @ en @; su límite ahí es @.
Write down and photograph what has to be repaired, and agree on its price before going on. → Anote y fotografíe lo que hay que reparar, y acuerde su precio antes de seguir.
Your limit without a movement joint → Su límite sin junta de movimiento
Your local code may differ. → Su código local puede ser distinto.
Pictures and drawings are our own likeness of each material, made by computer and not the maker’s pictures, and screens and paper change colors. → Las imágenes y los dibujos son una representación nuestra de cada material, hecha por computadora y no del fabricante, y las pantallas y el papel cambian los colores.
a side is not square: cut to the drawing, or measure in place → un lado no está a escuadra: corte según el dibujo, o mida en su lugar
not square: @ high at the left, @ at the right → no está a escuadra: @ de alto a la izquierda, @ a la derecha
cut to the drawing → corte según el dibujo
at the edge → en el borde
cut # → cortar #
drawn @, Shower head @; the sheet gives none → dibujado @, regadera @; la hoja no la da
drawn @; the sheet gives none → dibujado @; la hoja no la da
drawn @ square; the sheet gives none → dibujado cuadrado, de @ de lado; la hoja no la da
drawn @ square, Shower head @; the sheet gives none → dibujado cuadrado, de @ de lado, regadera @; la hoja no la da
drawn @ square, *; the sheet gives none → dibujado cuadrado, de @ de lado, *; la hoja no la da
from the catalog → del catálogo
its edge shows, so it needs a finished edge → su borde queda a la vista, así que necesita un borde terminado
left → izquierda
right → derecha
top → arriba
bottom → abajo
width → ancho
height → alto
depth → fondo
left @ × @ → sobra @ × @
left # → izquierda #
right # → derecha #
level → nivel
none → ninguna
none: * is waterproof by itself → ninguna: * ya es impermeable
not checked → sin comprobar
not chosen → sin elegir
not entered → sin indicar
nothing chosen → nada elegido
no sealant needed → no necesita sellador
only beside the channel → solo junto al canal
only in front of the steps → solo delante de los escalones
@ of it → @ de él
its collar seals along it → a lo largo de él sella su collar
over the limit → fuera del límite
within it → dentro del límite
drawing changed since → el dibujo cambió después
sensor → sensor
dot → cuadrito
whole sheet → hoja entera
tile stops at the tile of the next surface → el azulejo topa con el de la superficie siguiente
tile runs behind the next surface’s → el azulejo pasa por detrás del de la superficie siguiente
tile stops behind the next surface’s, which laps over it → el azulejo termina detrás del de la superficie siguiente, que lo tapa
tile laps over the next surface’s: its end is flush with that face and shows, so it needs a finished edge → el azulejo tapa al de la superficie siguiente: su canto queda al ras de esa cara y a la vista, así que necesita un borde terminado
tile laps over the next surface’s: a trim showing @ ends flush with its face → el azulejo tapa al de la superficie siguiente: un perfil con @ a la vista termina al ras de su cara
tile is mitered with the next surface’s: not worked out → el azulejo va a inglete con el de la superficie siguiente: sin calcular
tile is mitered with the next surface’s: bevel the back of this end by #° from square, the face stays as long as the cut list says. → el azulejo va a inglete con el de la superficie siguiente: bisele el reverso de este extremo #° desde la escuadra; la cara queda tan larga como dice la lista de cortes.
# piece: * → # pieza: *
# pieces: * → # piezas: *
*, with * → *, con *
*, showing @ → *, con @ a la vista
*, where it stops at the top → *, donde termina arriba
*, where it stops at the bottom → *, donde termina abajo
*, where it stops on the left → *, donde termina a la izquierda
*, where it stops on the right → *, donde termina a la derecha
*, where it stops on a slope → *, donde termina en diagonal
* has nowhere to go: its area is off the surface or covered by other tile. → * no tiene dónde ir: su área está fuera de la superficie o cubierta por otro azulejo.
* is under the tile of *: check that it is unmodified. → * va debajo del azulejo de *: compruebe que sea sin modificar.
* of each → * de cada uno
* on * surfaces: @ for each coat, about # mils wet, which is what the coverage on its sheet comes to. → * en * superficies: @ por capa, unas # milésimas en fresco, que es lo que resulta del rendimiento de su hoja.
* on *: @ for each coat, about # mils wet, which is what the coverage on its sheet comes to. → * en *: @ por capa, unas # milésimas en fresco, que es lo que resulta del rendimiento de su hoja.
* on # surfaces: Coats and thickness are on its data sheet. → * en # superficies: las capas y el espesor están en su hoja técnica.
* on *: Coats and thickness are on its data sheet. → * en *: las capas y el espesor están en su hoja técnica.
*: @, @ for all # coats, about # mils wet for each, before waste. → *: @, @ para las # capas, unas # milésimas en fresco cada una, sin contar desperdicio.
*: @, before waste. → *: @, sin contar desperdicio.
*: # strip from # roll for @, laps of @. → *: # tira de # rollo para @, traslapes de @.
*: # strips from # roll for @, laps of @. → *: # tiras de # rollo para @, traslapes de @.
*: # strips from # rolls for @, laps of @. → *: # tiras de # rollos para @, traslapes de @.
*: waterproof itself on *. → *: ya es impermeable en *.
*: Its joint is not the one inside the sheets of *, so every sheet would show. → *: su junta no es la que traen por dentro las hojas de *, así que se notaría cada hoja.
The rows run on from * through the doorway: carry its lines on into this room, and check the red lines here against them before any tile is set. → Las hiladas siguen desde * por la puerta: pase sus líneas a este cuarto y compare con ellas las líneas rojas de aquí antes de poner azulejo.
A tile that lies across a doorway is one piece. → El azulejo que queda a través de una puerta es una sola pieza.
It is cut and numbered on the sheet of the room with the larger part of it; the part on the other sheet is gray, with the same number. → Se corta y se numera en la hoja del cuarto que tiene la parte más grande; la parte en la otra hoja va en gris, con el mismo número.
Gray without a number is a whole tile. → En gris y sin número es un azulejo entero.
Gray: part of a tile that lies across a doorway. → Gris: parte de un azulejo que queda a través de una puerta.
Lies across the doorway into *. → Queda a través de la puerta hacia *.
Cut it in one piece. → Córtelo en una sola pieza.
Across to: * → Sigue en: *
The marks are too far apart to say → Las marcas están demasiado separadas para saberlo
They are @ apart, and flatness is judged along 10 ft: a bump or dip between two marks does not show. → Están a @ una de otra, y lo plano se juzga a lo largo de 10 pies: un bulto o un hundimiento entre dos marcas no se nota.
Read them at most @ apart, better every @, or go over the floor with a 10 ft straightedge. → Mídalas a no más de @, mejor cada @, o revise el piso con una regla de 10 pies.
Between the highest and the lowest mark there are @. → Entre la marca más alta y la más baja hay @.
*: its rows do not run on from * through the doorway (*). They are * beside each other. Moving the tile of either floor brings both together. → *: sus hiladas no siguen las de * por la puerta (*). Están a * una al lado de otra. Al mover el azulejo de uno de los pisos se juntan.
Tile runs @ without a movement joint, from * on through the doorway (*). Your limit here is @. A joint in the doorway parts it. → El azulejo corre @ sin junta de movimiento, desde * y por la puerta (*). Su límite aquí es @. Una junta en la puerta lo divide.
*: its rows do not meet those on *. → *: sus hiladas no coinciden con las de *.
*: its pattern does not meet that on *. → *: su patrón no coincide con el de *.
It is @ apart in height at the corner. → En la esquina hay @ de diferencia de altura.
They are @ apart in height at the corner. → En la esquina hay @ de diferencia de altura.
*, middle @ from the left and @ above the floor line → *, centro a @ de la izquierda y a @ sobre la línea del piso
*, in * → *, en *
* (for inlay) → * (para incrustación)
*, item ~ → *, artículo ~
*, part ~ → *, parte ~
Tile backer panel on a steel frame → Panel de respaldo para azulejo sobre marco de acero
Under smaller tile its manual wants a leveling compound over the mat first. → Bajo azulejo más chico, su manual pide primero un compuesto nivelador sobre el tapete.
smaller → más chico
The days are not set yet. → Los días todavía no están fijados.
Backer panel on a steel frame → Panel de respaldo sobre marco de acero
Otherwise as before. → Por lo demás, como antes.
After # hours. → Después de # horas.
☐ * → ☐ *
Carry it out in bags of no more than # lb (# kg). → Sáquelo en bolsas de no más de # lb (# kg).
Check it with a straightedge and write the result under On site. → Revíselo con una regla y anote el resultado en On site.
Close every hole, gap and pipe with foam or patch, and dam the door openings, or it runs into the room below. → Tape cada hueco, separación y tubo con espuma o parche, y ponga barreras en las puertas, o se escurre al cuarto de abajo.
Close the door openings and air vents with plastic, and protect the way out and the floors that stay. → Cierre las puertas y las rejillas de aire con plástico, y proteja la salida y los pisos que se quedan.
Fasten metal lath over the primed wood every # to # in, with fasteners that do not rust. → Fije malla metálica sobre la madera imprimada cada # a # pulg, con sujetadores que no se oxiden.
Have all bags, water and helpers ready before the first is mixed, with the amount of water on the bag. → Tenga listas todas las bolsas, el agua y los ayudantes antes de mezclar la primera, con la cantidad de agua que dice la bolsa.
Keep off, and shut out sun and draft, until it can be walked on. → No lo pise, y evite sol y corrientes de aire, hasta que se pueda pisar.
Leave a gap to walls and pipes, so that wood and leveler can move, and carry movement joints through. → Deje separación con paredes y tubos, para que la madera y el nivelador puedan moverse, y continúe las juntas de movimiento.
Look at the open walls and floor: rot, mold, leaks, cut or weak studs and joists, loose subfloor. → Revise las paredes y el piso abiertos: pudrición, moho, fugas, montantes y viguetas cortados o débiles, contrapiso suelto.
Measure the open space again, and once more when the new board is up. → Mida otra vez el espacio abierto, y una vez más cuando esté puesto el tablero nuevo.
Now is the time for blocking behind grab bars, glass hinges, a bench or a niche, and for the plumber to move the valve or drain. → Es el momento de poner refuerzos detrás de barras de apoyo, bisagras de vidrio, un banco o un nicho, y de que el plomero mueva la válvula o el desagüe.
Open one small spot in every wall and floor first, and see what is behind the tile and how thick it is. → Abra primero un lugar chico en cada pared y piso, y vea qué hay detrás del azulejo y qué espesor tiene.
Prime with *, undiluted. → Aplique * como imprimador, sin diluir.
Pull or drive in every nail and screw, and sweep up with a vacuum made for fine dust. → Saque o meta cada clavo y tornillo, y limpie con una aspiradora para polvo fino.
Screw loose plywood or OSB down to the joists until nothing squeaks or gives. → Atornille a las viguetas el contrachapado u OSB suelto hasta que nada rechine ni ceda.
Set height pins from the same level line: @ over the highest spot, @ at the lowest. → Ponga marcadores de altura desde la misma línea de nivel: @ sobre el punto más alto, @ en el más bajo.
Shut the water off and test the taps. → Cierre el agua y pruebe las llaves.
Take out and set aside, to be put back: *. → Saque y aparte, para volver a poner: *.
Take out for good: *. → Saque para desechar: *.
Take photos of everything as it is, also of damage that is there already. → Tome fotos de todo como está, también de los daños que ya existen.
Take the walls down from the top. → Tumbe las paredes de arriba hacia abajo.
Then the floor, down to what stays. → Después el piso, hasta lo que se queda.
toilet → inodoro
tub → tina
vanity → mueble del lavabo
tile → azulejo
small → chico

* to * → * con *
* per bag → * por bolsa
* per box → * por caja
* per pail → * por cubeta
* per piece → * por pieza
* per roll → * por rollo
* per sheet → * por hoja
* per tube → * por tubo
* per pack → * por paquete
* per sq ft → * por pie²
* per m² → * por m²
* per ft → * por pie
* per m → * por m
# W, # A at # V, # W/sq ft → # W, # A a # V, # W/pie²
Left wall → Pared izquierda
Right wall → Pared derecha
Back wall → Pared del fondo
Front wall → Pared del frente
*, from the left → *, desde la izquierda
Tile can follow at once. → El azulejo se puede poner de inmediato.
Tile after # hours. → Azulejo después de # horas.
Sample: * → Ejemplo: *
Sample job. → Obra de ejemplo.
I approve the design as shown here, for: → Apruebo el diseño como se muestra aquí, para:
~ (client), ~. by email → ~ (cliente), ~. por correo electrónico
James Hardie guide HB1710 (pages 1 and 2): at most # in on walls and floors. → Guía HB1710 de James Hardie (páginas 1 y 2): como máximo # pulg en paredes y pisos.
James Hardie guide HB1908 (03/20): at most # in on walls and floors. → Guía HB1908 de James Hardie (03/20): como máximo # pulg en paredes y pisos.
James Hardie installation guide: upright or level; edges along the framing on a stud; # in above the floor, tub or pan; on floors # in between boards and from walls and cabinets, joints staggered, never four corners together, and not over the joints of the subfloor; screws # in from edges and # in from corners. → Guía de instalación de James Hardie: vertical u horizontal; los bordes a lo largo de la estructura van sobre un montante; # pulg arriba del piso, la tina o la base; en pisos # pulg entre tableros y hasta paredes y gabinetes, juntas desfasadas, nunca cuatro esquinas juntas, y no sobre las juntas del contrapiso; tornillos a # pulg de los bordes y # pulg de las esquinas.
James Hardie guide HB1908 (03/20): upright or level; edges along the framing on a stud; # in above the floor, tub or pan; on floors # in between boards and from walls and cabinets, joints staggered, never four corners together, and not over the joints of the subfloor; screws # in from edges and # in from corners. → Guía HB1908 de James Hardie (03/20): vertical u horizontal; los bordes a lo largo de la estructura van sobre un montante; # pulg arriba del piso, la tina o la base; en pisos # pulg entre tableros y hasta paredes y gabinetes, juntas desfasadas, nunca cuatro esquinas juntas, y no sobre las juntas del contrapiso; tornillos a # pulg de los bordes y # pulg de las esquinas.
USG installation guide CB237EG (pages # and #): # in on walls and floors. → Guía de instalación CB237EG de USG (páginas # y #): # pulg en paredes y pisos.
USG guide CB237EG (10-19): edges close but not forced together; # in above the tub or pan; # in from the walls on a floor; floor joints staggered at least # in, never four corners together, and at least # in from the joints of the subfloor. → Guía CB237EG de USG (10-19): bordes juntos pero sin forzar; # pulg arriba de la tina o la base; # pulg desde las paredes en un piso; juntas del piso desfasadas por lo menos # pulg, nunca cuatro esquinas juntas, y por lo menos a # pulg de las juntas del contrapiso.
Custom data sheet TDS-266 (page #): # in on walls, # to # in on floors. → Hoja técnica TDS-266 de Custom (página #): # pulg en paredes, # a # pulg en pisos.
Custom data sheet TDS-266 (January 2023): # to # in at all joints and corners; joints staggered from row to row on walls and floors, and not over the joints of the subfloor; screws # to # in from the edge; studs at most # in apart. → Hoja técnica TDS-266 de Custom (enero de 2023): # a # pulg en todas las juntas y esquinas; juntas desfasadas de una hilada a otra en paredes y pisos, y no sobre las juntas del contrapiso; tornillos a # a # pulg del borde; montantes a # pulg como máximo.
LATICRETE data sheet DS-40 (page #): # in, heads flush, no washers on walls. → Hoja técnica DS-40 de LATICRETE (página #): # pulg, cabezas al ras, sin arandelas en paredes.
LATICRETE data sheet DS-40-0926: a bead of sealant on the tub or pan before the first board; a gap over # in is filled first; floor boards staggered, with a screw on both sides of a seam. → Hoja técnica DS-40-0926 de LATICRETE: un cordón de sellador sobre la tina o la base antes del primer tablero; una separación de más de # pulg se rellena primero; tableros del piso desfasados, con un tornillo a cada lado de la junta.
Johns Manville step-by-step guide (2016, page #): at most # in on walls, # to # in from the edge. → Guía paso a paso de Johns Manville (2016, página #): como máximo # pulg en paredes, a # a # pulg del borde.
Its spacing on floors was not read, so the same is used. → No se leyó su separación en pisos, así que se usa la misma.
Johns Manville step-by-step guide (2016, pages 3, 5 and 7): # in between boards and at floors and walls, filled with polyurethane sealant or with mortar and mesh tape; joints not over those of the subfloor. → Guía paso a paso de Johns Manville (2016, páginas 3, 5 y 7): # pulg entre tableros y en pisos y paredes, rellenas con sellador de poliuretano o con mortero y cinta de malla; juntas no encima de las del contrapiso.
By how much they are staggered is our starting value. → Cuánto se desfasan es un valor inicial nuestro.
The instructions of this board were not read. → No se leyeron las instrucciones de este tablero.
Every gap and distance here is our starting value: check them with the maker. → Todas las separaciones y distancias de aquí son valores iniciales nuestros: compruébelas con el fabricante.
*: a seam has no stud behind it. → *: una junta no tiene montante detrás.
Put in blocking or a stud there, or change where the first stud is. → Ponga ahí un refuerzo o un montante, o cambie dónde está el primero.
* is larger than a sheet. → * es más grande que una hoja.
This board is for studs up to @ apart. → Este tablero es para montantes a @ como máximo.
not square: @ wide at the bottom, @ at the top → no está a escuadra: @ de ancho abajo, @ arriba
very narrow → muy angosto
*, at the left edge → *, en el borde izquierdo
Studs are drawn @ apart, the first one where it was entered. → Los montantes están dibujados cada @, el primero donde se indicó.
The sheet does not say how a pipe is sealed: coat up to it and seal round it. → La hoja no dice cómo se sella un tubo: cubra hasta el tubo y selle alrededor.
Pack the gap round a pipe with fortified thin-set, coat round it twice and bring the membrane up to the level of the tile. → Rellene el hueco alrededor del tubo con mortero de capa delgada fortificado, cubra dos veces alrededor y suba la membrana hasta el nivel del azulejo.
When dry, seal with LATASIL (page #). → Cuando seque, selle con LATASIL (página #).
Band or fabric → Banda o malla
Ready inside corner → Rincón prefabricado
Ready outside corner → Esquina exterior prefabricada
Pipe → Tubo
Mixing valve → Válvula mezcladora
Strip → Tira
Outside corner → Esquina exterior
*: how wide and long its roll is, is not known, so its strips are not laid out. → *: no se sabe el ancho ni el largo de su rollo, así que sus tiras no están trazadas.
*: # of its strips do not fit on a roll. → *: # de sus tiras no caben en un rollo.
Cabinet, tub or island → Gabinete, tina o isla
Toilet (the drain in the middle of it) → Inodoro (el desagüe en su centro)
Floor drain or air duct → Desagüe de piso o ducto de aire
Fireplace or heater → Chimenea o calentador
The two cables start side by side and go round the floor in opposite ways. → Los dos cables empiezan lado a lado y recorren el piso en sentidos opuestos.
Power modules → Módulos de potencia
Cable #, ohms → Cable #, ohmios
On the label of the cable, between # and # ohms → En la etiqueta del cable, entre # y # ohmios
wood not known → madera desconocida
The dashed line is where the floor is worst against its limit. → La línea de rayas es donde el piso está peor respecto a su límite.
The number at each mark is how far it lies under the highest one, 0; the bluer, the lower. → El número en cada marca es cuánto está por debajo de la más alta, 0; mientras más azul, más baja.
No heights yet. → Todavía no hay alturas.
*, joists @ apart → *, viguetas cada @
an uncoupling mat → un tapete de desacople
backer board → tablero de respaldo
cement self-leveler → nivelador de cemento
natural stone → piedra natural
ceramic, porcelain or glass → cerámica, porcelanato o vidrio
ceramic and porcelain → cerámica y porcelanato
glass tile → azulejo de vidrio
Ask for the stiffness of the joists → Pregunte la rigidez de las viguetas
Stiff enough: L/# → Bastante rígido: L/#
The joists bend too much: L/# → Las viguetas se doblan demasiado: L/#
Which wood the joists are → De qué madera son las viguetas
Longer than the table of the code → Más largo que la tabla del código
Outside the table of the code → Fuera de la tabla del código
A long span under stone → Un claro largo debajo de piedra
Tile cannot go on boards → El azulejo no puede ir sobre duela
The subfloor is thin → El contrapiso es delgado
The joists are too far apart for this subfloor. → Las viguetas están demasiado separadas para este contrapiso.
A crack with one side higher → Una grieta con un lado más alto
The slab is moving up or down there. → Ahí la losa se mueve hacia arriba o hacia abajo.
No membrane holds that: find out why before any tile is set. → Ninguna membrana aguanta eso: averigüe por qué antes de poner azulejo.
Cracks in the slab → Grietas en la losa
Fill those that do not move, and put a crack isolation membrane or uncoupling mat over them. → Rellene las que no se mueven y póngales encima una membrana antifracturas o un tapete de desacople.
Joints of the slab carry through to the face of the tile. → Las juntas de la losa continúan hasta la cara del azulejo.
Look for cracks in the slab → Busque grietas en la losa
Take the old floor off and look, also for a crack with one side higher than the other. → Quite el piso viejo y revise, también si hay una grieta con un lado más alto que el otro.
No cracks found → No se encontraron grietas
Joints of the slab still carry through to the face of the tile. → Las juntas de la losa de todos modos continúan hasta la cara del azulejo.
Moisture not tested → Humedad sin probar
LATICRETE’s sheets of its self-levelers ask for a moisture test of the concrete (ASTM F2170 or F1869 are named by Custom), and a leveler does not stop vapor. → Las hojas de los niveladores de LATICRETE piden una prueba de humedad del concreto (Custom nombra ASTM F2170 o F1869), y un nivelador no detiene el vapor.
Moisture tested → Humedad probada
Keep the reading with the job, and compare it with the sheets of membrane, mortar and tile. → Guarde la lectura con la obra y compárela con las hojas de la membrana, el mortero y el azulejo.
Will mortar hold on it? → ¿Se va a pegar el mortero?
Put a few drops of water on it: where they stay on top, something seals it. → Ponga unas gotas de agua: donde se quedan encima, algo lo sella.
Paint, curing compound, old glue and polish have to come off, or need a primer made for them. → La pintura, el compuesto de curado, el pegamento viejo y la cera se tienen que quitar, o necesitan un imprimador hecho para eso.
Measure how flat it is → Mida qué tan plano está
nothing to measure → nada que medir
# of # marks are read. → # de # marcas están leídas.
Flat so far → Plano hasta ahora
Flat once the leveler is poured → Plano cuando se vierta el nivelador
Not flat enough → No está bastante plano
Grind or plane the bump down, or pour self-leveler round it. → Rebaje el bulto, o vierta nivelador alrededor.
Fill it with a patch or self-leveler. → Rellénelo con parche o nivelador.
Mortar is not made to fill low spots. → El mortero no está hecho para rellenar partes bajas.
Too deep for one pour → Demasiado hondo para una sola capa
@ at the lowest mark, and its sheet stops at @. → @ en la marca más baja, y su hoja llega a @.
Fill the low part first, or take another product. → Rellene primero la parte baja, o use otro producto.
Thin over the highest spot → Delgado sobre el punto más alto
Lath is missing → Falta la malla metálica
Another primer → Otro imprimador
Its sheet asks for a primer of its own maker. → Su hoja pide un imprimador del mismo fabricante.
# to put right before tile → # por corregir antes del azulejo
Nothing found that speaks against tile → No se encontró nada en contra del azulejo
Nothing found wrong, # point still to look at. → No se encontró nada mal; falta # punto por revisar.
Look at this floor first: say what carries it. → Revise primero este piso: diga qué lo sostiene.
Take off paint, glue, curing compound and dust, and vacuum. → Quite pintura, pegamento, compuesto de curado y polvo, y aspire.
Fill cracks that do not move. → Rellene las grietas que no se mueven.
Go over the floor again with a straightedge, and grind or patch what is over the limit. → Repase el piso con una regla, y rebaje o rellene lo que pase del límite.
Carry the joints of the slab through. → Continúe las juntas de la losa.
Prime with *. → Aplique * como imprimador.
Prime with *, not thinned. → Aplique * como imprimador, sin diluir.
Prime with *, thinned with # parts of water. → Aplique * como imprimador, diluido con # partes de agua.
the primer its maker names → el imprimador que indica su fabricante
the self-leveler → el nivelador
Tile and mortar → Azulejo y mortero
Stone tile → Azulejo de piedra
Ceramic or porcelain tile → Azulejo de cerámica o porcelanato
Acrylic or fiberglass panels → Paneles de acrílico o fibra de vidrio
Vinyl, linoleum or asphalt tile → Vinilo, linóleo o loseta de asfalto
Nothing on it → Nada encima
Mortar bed → Base de mortero
Plaster on lath → Yeso sobre listones
Plywood → Contrachapado
It stays: only the covering comes off → Se queda: solo sale el recubrimiento
In bags → En bolsas
Into a dumpster → A un contenedor
Into a dumpster. → A un contenedor.
Somebody else hauls it → Otra persona se lo lleva
Somebody else hauls it. → Otra persona se lo lleva.
Carry it into the dumpster. → Llévelo al contenedor.
Ask the company how much weight it may hold: tile and mortar are heavy long before it is full. → Pregunte a la compañía cuánto peso aguanta: el azulejo y el mortero pesan mucho antes de que se llene.
Leave it where the others pick it up, as agreed. → Déjelo donde lo recogen los otros, según lo acordado.
Sink → Fregadero
Washbasin → Lavabo
Wash basin → Lavabo
Bathtub → Tina
Bath → Baño
Kitchen → Cocina
Glass screen → Panel de vidrio
Glass door → Puerta de vidrio
Sliding glass door → Puerta corrediza de vidrio
Shower valve and trim → Válvula y llave de la ducha
Shower pan → Base de la ducha
Baseboard → Zócalo
Cabinet → Gabinete
Counter → Cubierta
Other → Otro
Other wall → Otra pared
Other floor → Otro piso
sink → fregadero
washbasin → lavabo
glass screen → panel de vidrio
glass door → puerta de vidrio
sliding glass door → puerta corrediza de vidrio
shower valve and trim → válvula y llave de la ducha
shower pan → base de la ducha
baseboard → zócalo
cabinet → gabinete
Nothing comes out yet. → Todavía no sale nada.
Now, tile to tile → Ahora, de azulejo a azulejo
With the old out → Sin lo viejo
With the new tile on → Con el azulejo nuevo
not known → desconocido
How the room changes → Cómo cambia el cuarto
Reckoned with a new board of @. → Calculado con un tablero nuevo de @.
further back → más atrás
Width → Ancho
Depth → Fondo
Height → Altura
Take out the old → Sacar lo viejo
Prime and pour self-leveler → Imprimar y verter nivelador
Slope the shower floor → Dar pendiente al piso de la ducha
Set the mat on dry floors → Poner el tapete en pisos secos
Prepare walls and floors → Preparar paredes y pisos
prepare walls and floors → preparar paredes y pisos
take out the old → sacar lo viejo
prime and pour self-leveler → imprimar y verter nivelador
slope the shower floor → dar pendiente al piso de la ducha
set the mat on dry floors → poner el tapete en pisos secos
water test → prueba de agua
Bags for debris → Bolsas para escombro
The mortar bed, before it is covered → La base de mortero, antes de cubrirla
The self-leveler, before anything goes on it → El nivelador, antes de ponerle algo encima
*: no mortar is chosen, so its time before grouting is not known. → *: no se ha elegido mortero, así que no se sabe cuánto esperar antes de la lechada.
*, before this grout → *, antes de esta lechada
*, go on → *, seguir
As approved → Como se aprobó
Changed since approval → Cambió después de la aprobación
Removed since approval: *. → Se quitó después de la aprobación: *.
Not part of the approval: *. → No es parte de la aprobación: *.
Cannot be laid out now: *. → Ahora no se puede trazar: *.
* (no longer in the drawing) → * (ya no está en el dibujo)
Hole @ × @ → Hueco de @ × @
Its middle, marked in red, is @ outside the left edge and @ from the bottom edge of the whole tile. → Su centro, marcado en rojo, está @ afuera del borde izquierdo y a @ del borde de abajo del azulejo entero.
# that is whole otherwise → # que por lo demás está entero
# that are whole otherwise → # que por lo demás están enteros
*, # that is whole otherwise → *, # que por lo demás está entero
*, # that are whole otherwise → *, # que por lo demás están enteros
# piece: *, # that is whole otherwise → # pieza: *, # que por lo demás está entera
# pieces: *, # that is whole otherwise → # piezas: *, # que por lo demás está entera
# pieces: *, # that are whole otherwise → # piezas: *, # que por lo demás están enteras
# pieces: # that are whole otherwise → # piezas: # que por lo demás están enteras
# piece: # that is whole otherwise → # pieza: # que por lo demás está entera
*, on hand → *, en existencia
@, # on hand → @, # en existencia
Not counted: * has a problem to fix first. → No se contó: * tiene un problema que hay que arreglar primero.
Total so far, # without a cost → Total hasta ahora, # sin costo
Comes on the sheets of * → Viene en las hojas de *
Its page does not name the color of the small square, which is drawn like the rest → Su página no dice el color del cuadrito, que se dibuja como los demás
* is not listed by its maker for shower floors. → Su fabricante no indica * para pisos de ducha.
The source of * does not name shower floors. → La fuente de * no menciona pisos de ducha.
Ask its maker. → Pregunte a su fabricante.
# edges of the tile would stand out above it → # bordes del azulejo sobresaldrían de él
*: sealant is chosen, but the edge gap there is 0, so there is no room for it. → *: se eligió sellador, pero ahí la separación del borde es 0, así que no hay espacio para él.
*: # movement joints have no sealant chosen. → *: # juntas de movimiento no tienen sellador elegido.
*: # movement joint has no sealant chosen. → *: # junta de movimiento no tiene sellador elegido.
A movement joint has no sealant chosen. → Una junta de movimiento no tiene sellador elegido.
# movement joints have no sealant chosen. → # juntas de movimiento no tienen sellador elegido.
* stands @ proud of * next to it. → * sobresale @ de *, que está al lado.
* stands @ out over *, as a cap does. → * sobresale @ de *, como lo hace un remate.
Its lower edge shows: see that it is glazed or finished. → Su borde inferior queda a la vista: revise que esté esmaltado o terminado.
How thick * is, its source does not say, so it is drawn level with the tile. → Su fuente no dice qué espesor tiene *, así que está dibujado al ras del azulejo.
Ask its maker how far it stands out. → Pregunte al fabricante cuánto sobresale.
Under Setting, bed the lower one thicker, or leave it if it is meant to stand out. → En Setting, ponga más mortero al más bajo, o déjelo si debe sobresalir.
*: * is @ thinner than *. → *: * es @ más delgado que *.
*: * are @ thinner than *. → *: * son @ más delgados que *.
*: * are thinner than *. → *: * son más delgados que *.
* (@) → * (@)
Bed each thinner tile that much thicker, or its face lies lower. → Ponga esa diferencia de mortero de más a cada azulejo delgado, o su cara queda más baja.
Shower walls → Paredes de la ducha
Curb → Bordillo
Niches → Nichos
Bench and other wet tops → Banco y otras superficies mojadas
Dry walls → Paredes secas
Outdoors → Exterior
Concrete → Concreto
Concrete or masonry → Concreto o mampostería
Plywood or OSB → Contrachapado u OSB
Bare studs → Montantes a la vista
Your choice. → Elección suya.
The board you asked for. → El tablero que usted pidió.
One of the three that Schluter approves for its membranes; SET is not recommended over plywood or OSB. → Uno de los tres que Schluter aprueba para sus membranas; SET no se recomienda sobre contrachapado u OSB.
Sloped shower tray → Base de ducha con pendiente
Its top is KERDI already. → Su cara superior ya es KERDI.
It slopes one way to the drain; its height in the list is that of the high end, from which its direction was read. → Tiene pendiente en un solo sentido hacia el desagüe; su altura en la lista es la del extremo alto, de donde se leyó su dirección.
Cut it back evenly, so that its drain stays in the middle of the slopes. → Recórtela pareja, para que el desagüe quede en el centro de las pendientes.
Its drain lies toward one end, as it is drawn here. → Su desagüe está hacia un extremo, como está dibujado aquí.
Cut it back so that the drain stays where it is drawn. → Recórtela de modo que el desagüe quede donde está dibujado.
Cut it back so that its drain comes where it is drawn. → Recórtela de modo que su desagüe quede donde está dibujado.
With its drain under the one that is drawn, the tray ends short of the floor: *. → Con su desagüe debajo del que está dibujado, la base no llega a cubrir el piso: *.
Fill that up in the slope of the tray, or choose a tray with its drain in another place, or a mortar bed. → Rellene eso con la pendiente de la base, o elija una base con el desagüe en otro lugar, o una cama de mortero.
It is waterproof itself and ready to tile; the collar for the drain comes with it. → Ya es impermeable y está lista para el azulejo; trae el collar del desagüe.
Hold its size against the slope you want before you order. → Compare su medida con la pendiente que quiere antes de pedir.
Read in the maker’s instructions how far it may be cut. → Lea en las instrucciones del fabricante cuánto se puede recortar.
Mortar under the tray → Mortero debajo de la base
Mortar under the band → Mortero debajo de la cinta
Screws → Tornillos
Wide band where two walls meet → Cinta ancha donde se encuentran dos paredes
Sealant beside another grout → Sellador junto a otra lechada
Mortar under the boards → Mortero debajo de los tableros
Mortar under the membrane → Mortero debajo de la membrana
Mortar under the mat → Mortero debajo del tapete
Mortar under the tile → Mortero debajo del azulejo
a # x # in trowel, which has to fill the whole back of the tray → una llana de # x # pulg, que tiene que llenar todo el reverso de la base
the # x # in trowel that its sheet asks for → la llana de # x # pulg que pide su hoja
a # x # in trowel. It fills the hollows; the screws hold the board → una llana de # x # pulg. Rellena los huecos; los tornillos sostienen el tablero
the # x # in trowel made for it → la llana de # x # pulg hecha para eso
the # in trowel made for DITRA → la llana de # pulg hecha para DITRA
a # x # in trowel, for you to check with the mat’s sheet → una llana de # x # pulg, que usted debe comprobar con la hoja del tapete
Sloped mortar bed → Base de mortero con pendiente
No ready tray in the catalog covers a floor of @ x @, so a mortar bed is planned. → Ninguna base prefabricada del catálogo cubre un piso de @ x @, así que se planea una base de mortero.
Counted for @ at the drain, rising with the slope that is drawn. → Contado con @ en el desagüe, subiendo con la pendiente dibujada.
That thickness is our own starting value. → Ese espesor es un valor inicial nuestro.
Settle the thickness, and how the bed is held to the floor, with the maker’s instructions. → Decida el espesor, y cómo se fija la base al piso, con las instrucciones del fabricante.
Linear drain body → Cuerpo del desagüe lineal
Drain grate → Rejilla del desagüe
Drain body → Cuerpo del desagüe
Ready curb → Bordillo prefabricado
Screws and washers → Tornillos y arandelas
Mesh tape for the seams → Cinta de malla para las juntas
Alkali-resistant tape, bedded in mortar over every seam and corner. → Cinta resistente a los álcalis, asentada en mortero sobre cada junta y esquina.
Foam board → Tablero de espuma
Waterproof foam board → Tablero de espuma impermeable
Sheet membrane → Membrana en rollo
Liquid membrane → Membrana líquida
Band in the corners → Banda en los rincones
Fabric or band in the corners → Malla o banda en los rincones
Band over seams, screws and edges → Banda sobre juntas, tornillos y bordes
Band over the outside edges → Banda sobre las esquinas exteriores
Ready inside corners → Rincones prefabricados
Ready outside corners → Esquinas exteriores prefabricadas
Pipe seals → Sellos para tubos
Pipe collar → Collar para tubo
Sealer for natural stone → Sellador para piedra natural
Valve seal → Sello de la válvula
Uncoupling mat → Tapete de desacople
Mat that holds the heating cable → Tapete que sostiene el cable de calefacción
Sealant for joints and screws → Sellador para juntas y tornillos
Sealant in corners and movement joints → Sellador en rincones y juntas de movimiento
Check the place of the outlet with the plumber. → Confirme el lugar de la salida con el plomero.
Check the place of the outlet and the pipe with the plumber. → Confirme el lugar de la salida y del tubo con el plomero.
The longest channel whose flange fits on the @ side. → El canal más largo cuya brida cabe en el lado de @.
The longest trough whose flange fits on the @ side. → El canal más largo cuya brida cabe en el lado de @.
Outlet in the middle. → Salida en el centro.
Its flange bonds to HYDRO BAN, so the membrane runs straight onto it. → Su brida se une a HYDRO BAN, así que la membrana sigue directo sobre ella.
Choose the look and finish. → Elija el modelo y el acabado.
Bonding flange for KERDI, boxed with # inside and # outside corners, a pipe seal and a valve seal. → Brida de unión para KERDI, en caja con # rincones y # esquinas exteriores, un sello para tubo y uno para válvula.
PVC or ABS, 2 or 3 in: it has to match the waste pipe. → PVC o ABS, de 2 o 3 pulg: tiene que coincidir con el tubo de desagüe.
Flange and grate are sold apart. → La brida y la rejilla se venden por separado.
Sold apart from the drain. → Se vende aparte del desagüe.
Smallest tile → Azulejo más chico
on studs @ apart → sobre montantes a @
How far apart they go is for the maker’s instructions. → La separación la dicen las instrucciones del fabricante.
A firm base for tile over the subfloor. → Una base firme para el azulejo sobre el contrapiso.
It does not make the floor stiffer. → No hace más rígido el piso.
Light foam board that takes the tile. → Tablero ligero de espuma que recibe el azulejo.
Takes the tile and stands up to moisture. → Recibe el azulejo y resiste la humedad.
It is not waterproof by itself, so the membrane goes over it. → No es impermeable por sí mismo, así que la membrana va encima.
It is not waterproof by itself, which a dry wall does not need. → No es impermeable por sí mismo, y una pared seca no lo necesita.
It goes straight on the studs and is waterproof by itself once its joints and screws are sealed. → Va directo sobre los montantes y es impermeable por sí mismo cuando sus juntas y tornillos están sellados.
Goes straight on the studs and is waterproof by itself, so no sheet membrane is needed on it. → Va directo sobre los montantes y es impermeable por sí mismo, así que no necesita membrana en rollo.
A foam curb that is waterproof by itself, for the @ entrance. → Un bordillo de espuma impermeable por sí mismo, para la entrada de @.
Seals the seams between boards and every row of screws, and folds over the outside edges of niches, bench and curb. → Sella las juntas entre tableros y cada fila de tornillos, y se dobla sobre las esquinas exteriores de nichos, banco y bordillo.
Folds over the outside edges of niches, bench and curb. → Se dobla sobre las esquinas exteriores de nichos, banco y bordillo.
LATICRETE wants every joint and fastener of the board sealed. → LATICRETE pide sellar cada junta y cada sujetador del tablero.
One tube fills # ft of # x # in joint. → Un tubo llena # pies de junta de # x # pulg.
Johns Manville wants every joint, edge, corner and screw of the board sealed, also where it meets the pan or tub. → Johns Manville pide sellar cada junta, borde, esquina y tornillo del tablero, también donde toca la base o la tina.
Sealed so, it needs no membrane, except in a steam shower. → Sellado así no necesita membrana, salvo en una ducha de vapor.
Rolled on in two coats over *. → Se aplica con rodillo en dos capas sobre *.
One pail counts for all its coats. → Una cubeta cuenta para todas sus capas.
Build it up to the wet thickness on the pail, and flood-test the shower floor before you tile. → Aplíquela hasta el espesor en fresco que dice la cubeta, y haga la prueba de estanqueidad del piso de la ducha antes de poner azulejo.
Build it up to the wet thickness on the pail. → Aplíquela hasta el espesor en fresco que dice la cubeta.
Runs down every inside corner and along the floor, where a building moves most. → Baja por cada rincón y sigue el piso, donde más se mueve una construcción.
Some makers let their membrane go without it. → Algunos fabricantes permiten su membrana sin ella.
Read the data sheet. → Lea la hoja técnica.
Where three waterproofed faces meet. → Donde se juntan tres caras impermeabilizadas.
At the ends of the curb and the front of niches. → En los extremos del bordillo y el frente de los nichos.
The floor is warmed: its studs hold the cable, and it lets the floor move a little without cracking the tile. → El piso lleva calefacción: sus botones sostienen el cable, y deja que el piso se mueva un poco sin agrietar el azulejo.
Lets * move a little without cracking the tile. → Deja que * se mueva un poco sin agrietar el azulejo.
the wood floor → el piso de madera
the slab → la losa
Keeps small cracks of the floor out of the tile. → Evita que las grietas chicas del piso pasen al azulejo.
White, because the tile is light, stone or glass and gray could show through → Blanco, porque el azulejo es claro, de piedra o de vidrio y el gris podría notarse
Gray, because the tile is not see-through → Gris, porque el azulejo no es translúcido
your own choice → elección suya
our starting value → un valor inicial nuestro
Lift a tile now and then and look at its back: the sheet wants nearly all of it covered in wet areas. → Levante un azulejo de vez en cuando y mire el reverso: la hoja pide que esté cubierto casi todo en zonas mojadas.
Silicone in the grout’s color, never grout, wherever two planes meet. → Silicona del color de la lechada, nunca lechada, donde se junten dos planos.
SET is under the tile only. → SET va solo debajo del azulejo.
Schluter does not recommend it for bonding the mat to plywood or OSB. → Schluter no lo recomienda para pegar el tapete a contrachapado u OSB.
The color nearest to “~”. → El color más parecido a “~”.
Judge the color on a sample board. → Juzgue el color en una muestra.
Check that it is still good to use. → Compruebe que todavía sirva.
Check that its lot and shade match before mixing it in. → Compruebe que el lote y el tono coincidan antes de mezclarlo.
Some of it is taken off the sheets and set tile by tile. → Parte se despega de las hojas y se pone azulejo por azulejo.
Leveling clips, broken off after the mortar has set → Clips niveladores, se rompen cuando el mortero ya fraguó
Leveling clips, broken off after the mortar has set. The clip is thinner than the joint: the spacers on this list make the joint → Clips niveladores, se rompen cuando el mortero ya fraguó. El clip es más delgado que la junta: los separadores de esta lista hacen la junta
Used again: enough for the surface with the most clips → Se reutilizan: suficientes para la superficie con más clips
One with each color tub (part A). The grout is mixed from both → Uno con cada envase de color (parte A). La lechada se mezcla con ambos
One with each sand/colorant pack. The grout is mixed from both → Uno con cada paquete de arena y color. La lechada se mezcla con ambos
One where the corners of tiles meet → Uno donde se juntan las esquinas de los azulejos
One where the corners of tiles meet, on edge where four meet → Uno donde se juntan las esquinas de los azulejos, de canto donde se juntan cuatro
For the stone, once the grout has dried # hours → Para la piedra, cuando la lechada haya secado # horas
For the stone, after grouting, when its label allows → Para la piedra, después de la lechada, cuando lo permita su etiqueta
Strips of *, * → Tiras de *, *
Strips of * → Tiras de *
Custom’s sheet of LevelQuik RS says the same (~); LATICRETE’s sheets say L/# for stone (~). → La hoja de LevelQuik RS de Custom dice lo mismo (~); las hojas de LATICRETE dicen L/# para piedra (~).
Bath # → Baño #
Bedroom → Recámara
Bathroom → Baño
Hall → Pasillo
Laundry → Lavandería
Fireplace → Chimenea
Hearth → Base de la chimenea
Riser # → Contrahuella #
Tread # → Huella #
Curb, * → Bordillo, *
Bench, * → Banco, *
Brown → Café
White → Blanco
Black → Negro
Tan → Beige
Grey → Gris
Gray → Gris
# of #-# → # de #-#
#-# → #-#
width @ → ancho @
depth @ → fondo @
Worked out for the new board, to be measured when it is up: *. → Calculado para el tablero nuevo; hay que medirlo cuando esté puesto: *.
The drawings end at the old tile. → Los dibujos llegan hasta el azulejo viejo.
The drawings end at the new board. → Los dibujos llegan hasta el tablero nuevo.
The drawings end at the new board in *, and at the old tile elsewhere. → Los dibujos llegan hasta el tablero nuevo en *, y hasta el azulejo viejo en lo demás.
Measure when the new board is up, before any tile is cut. → Mida cuando el tablero nuevo esté puesto, antes de cortar azulejo.
width @ (may be off by @) → ancho @ (puede variar @)
depth @ (may be off by @) → fondo @ (puede variar @)
height @ (may be off by @) → altura @ (puede variar @)
*: its rim is @ above the floor, and the tile starts at @, so about @ of wall stays bare. → *: su borde queda a @ sobre el piso y el azulejo empieza a @, así que quedan unas @ de pared sin cubrir.
*: its rim is @ above the floor, and the tile starts at @, so the tub covers about @ of tile. → *: su borde queda a @ sobre el piso y el azulejo empieza a @, así que la tina tapa unas @ de azulejo.
Take a higher tub, or draw the tile from its rim. → Use una tina más alta, o dibuje el azulejo desde su borde.
Take a lower tub, or draw the tile from its rim. → Use una tina más baja, o dibuje el azulejo desde su borde.
*, drawn @ → *, dibujado @
drawn @, *; the sheet gives none → dibujado @, *; la hoja no la da
*, DITRA to the floor → *, DITRA al piso
DITRA-TROWEL #, DITRA to the floor → DITRA-TROWEL #, DITRA al piso
DITRA-TROWEL # x # in, DITRA to the floor → DITRA-TROWEL de # x # pulg, DITRA al piso
Tile flange: #" → Pestaña para azulejo: #"
Tile flange: Integral 3-sided tile/water retention flange → Pestaña para azulejo: pestaña integrada en 3 lados que retiene el agua
Soaking depth: * → Profundidad de agua: *
Water depth to overflow: * → Profundidad de agua hasta el rebosadero: *
Sink depth: * → Profundidad del fregadero: *
Rough-in: #" → Distancia de instalación: #"
Rough-in: #" (#mm) → Distancia de instalación: #" (#mm)
Rough-in: #mm (#") → Distancia de instalación: #mm (#")
Rough-in: # in, plus or minus # in, pipe centerline to front of finished wall → Distancia de instalación: # pulg, más o menos # pulg, del centro del tubo al frente de la pared terminada
Plasterguard of the rough valve: Face of plasterguard should be flush with finish wall line. → Protector de la válvula: la cara del protector debe quedar al ras de la pared terminada.
Blocking: 2 x 4 blocking is required at the location of any structural member of the unit → Refuerzo: hace falta refuerzo de 2 x 4 donde vaya cualquier parte estructural de la unidad
Blocking: Wall plates must be mounted to a brace between the wall studs → Refuerzo: las placas de pared se montan en un travesaño entre los montantes
Counter cutout: cut out template included; the sheet gives no cutout size → Recorte de la cubierta: trae plantilla; la hoja no da la medida
Counter cutout: cut-out templates included; the sheet gives no cutout size → Recorte de la cubierta: trae plantillas; la hoja no da la medida
Counter cutout: cut to Kohler template ~, required, not included; the sheet gives no cutout size → Recorte de la cubierta: corte con la plantilla Kohler ~, obligatoria, no incluida; la hoja no da la medida
Counter thickness: the older sheet asks for # (# cm) minimum for its clamps → Espesor de la cubierta: la hoja anterior pide # (# cm) como mínimo para sus abrazaderas
Curb width needed: #” minimum threshold → Ancho necesario del bordillo: umbral de #” como mínimo
Curb width needed: #” (#mm) minimum threshold → Ancho necesario del bordillo: umbral de #” (#mm) como mínimo
Curb width needed: Minimum of #” threshold required → Ancho necesario del bordillo: umbral de #” como mínimo
Hole, thin wall: @ → Hueco, pared delgada: @
Mounting: Concealed, no exposed set screws → Montaje: oculto, sin tornillos a la vista
Out of level or plumb: #” adjustment range provides increased plumb and level tolerance → Fuera de nivel o plomo: #” de ajuste
Out of level or plumb: up to #” for level and plumb → Fuera de nivel o plomo: hasta #”
Out of plumb: #" (#mm) maximum per side → Fuera de plomo: #" (#mm) como máximo por lado
Out of plumb: NO adjustment for width or out-of-plumb (uneven walls) → Fuera de plomo: SIN ajuste de ancho ni de plomo (paredes desparejas)
Out of plumb: The rollers have a built-in adjustment for walls that are not 100% perpendicular to the floor; no amount given → Fuera de plomo: las ruedas tienen ajuste para paredes que no están a escuadra con el piso; no dice cuánto
Out of plumb: up to #” (#mm) within the vertical U-channel → Fuera de plomo: hasta #” (#mm) dentro del canal en U vertical
Shower arm flange: @ → Brida del brazo de regadera: @
Smallest cabinet: #" left to right, #" front to back → Gabinete más chico: #" de lado a lado, #" de fondo
extension kits: ~ → kits de extensión: ~
Thicker wall: ~ Available Extension Kit → Pared más gruesa: kit de extensión disponible ~
extension kit ~ adds up to #" installation depth → el kit de extensión ~ agrega hasta #" de profundidad
stem extension kit ~ allows for an additional #" wall thickness → el kit de extensión ~ permite #" más de espesor de pared
Tile/Masonry-Plastic Anchors → taquetes de plástico para azulejo o mampostería
Tile/Masonry-Plastic or lead Anchors → taquetes de plástico o plomo para azulejo o mampostería
Thickest counter: @ → Cubierta más gruesa: @
Thickest counter: #" (# mm) Max. Deck Thickness → Cubierta más gruesa: #" (# mm)
Thickest counter: @ at the handles, @ at the spout → Cubierta más gruesa: @ en las llaves, @ en la salida
Thickest counter: #" (# mm); ~ extends it #" → Cubierta más gruesa: #" (# mm); ~ agrega #"
Thickest counter: #" (# mm) without the escutcheon, #" (# mm) with it → Cubierta más gruesa: #" (# mm) sin la placa, #" (# mm) con ella
Wall thickness: Adjusts for up to #" wall thickness → Espesor de pared: se ajusta hasta #"
# bags of * → # bolsas de *
# bag of * → # bolsa de *
# pieces of * → # piezas de *
# piece of * → # pieza de *
# sheets of * → # hojas de *
# sheet of * → # hoja de *
Metal lath, # lb per sq yd → Malla metálica, # lb por yarda²
Open to foot traffic and water after * → Se puede pisar y mojar después de *
Open to light traffic and water after * → Se puede pisar con cuidado y mojar después de *
Schluter Shower System Installation Handbook, ~ → Schluter Shower System Installation Handbook, ~
# hours after the final cure at # °F and #% humidity, # hours after it at # to # °F; mortar beds have to be # hours old before they are coated (pages # and #). → # horas después del curado final a # °F y #% de humedad, # horas después a # a # °F; las bases de mortero tienen que tener # horas antes de cubrirse (páginas # y #).
HYDRO BAN data sheet ~ → hoja técnica de HYDRO BAN ~
RedGard data sheet ~ → hoja técnica de RedGard ~
Mapelastic AquaDefense data sheet, ~ → hoja técnica de Mapelastic AquaDefense, ~
# pail for @ → # cubeta para @
# pails for @ → # cubetas para @
* on * surfaces: @ for each coat, about # mm wet, which is what the coverage on its sheet comes to. → * en * superficies: @ por capa, unos # mm en fresco, que es lo que resulta del rendimiento de su hoja.
* on *: @ for each coat, about # mm wet, which is what the coverage on its sheet comes to. → * en *: @ por capa, unos # mm en fresco, que es lo que resulta del rendimiento de su hoja.
*: @, @ for all # coats, about # mm wet for each, before waste. → *: @, @ para las # capas, unos # mm en fresco cada una, sin contar desperdicio.
# days of work, done *. → # días de trabajo; terminado *.
# day of work, done *. → # día de trabajo; terminado *.
# days of work. → # días de trabajo.
# day of work. → # día de trabajo.
At least # days of work, done *. → Por lo menos # días de trabajo; terminado *.
At least # days of work. → Por lo menos # días de trabajo.
At least # day of work, done * at the earliest. → Por lo menos # día de trabajo; terminado * como muy pronto.
Water in the shower from *. → Agua en la ducha desde *.
# roll for @ → # rollo para @
# rolls for @ → # rollos para @
# tubes for # litres → # tubos para # litros
# boxes for # litres → # cajas para # litros
#-# hours → #-# horas
#-# days → #-# días
#-# minutes → #-# minutos
# to # hours → # a # horas
# to # days → # a # días
# to # minutes → # a # minutos
# hour to # hours → # hora a # horas
# hours minimum → # horas como mínimo
# hours (*) → # horas (*)
* typical at # F → * normalmente a # °F
* at # F → * a # °F
* at # to # F → * a # a # °F
* above # F → * a más de # °F
* after second coat → * después de la segunda capa
* after final cure → * después del curado final
* on shower walls → * en paredes de ducha
* on shower floors → * en pisos de ducha
Light foot traffic after * → Se puede pisar con cuidado después de *
Light traffic after * → Se puede pisar con cuidado después de *
Open to foot traffic * → Se puede pisar: *
Open to foot traffic after * → Se puede pisar después de *
Open to light traffic * → Se puede pisar con cuidado: *
Open to light traffic after * → Se puede pisar con cuidado después de *
Open to light foot traffic * → Se puede pisar con cuidado: *
Open to light foot traffic after * → Se puede pisar con cuidado después de *
Open to traffic * → Se puede usar: *
Open to traffic after * → Se puede usar después de *
Open to traffic and water after * → Se puede pisar y mojar después de *
Open to water after * → Se puede mojar después de *
Water exposure after * → Contacto con agua después de *
Water exposure (intermittent) after * → Contacto con agua (intermitente) después de *
Water exposure (shower) after * → Contacto con agua (ducha) después de *
Wait after setting tile * → Espera después de poner el azulejo: *
Wait after setting in cement mortar * → Espera después de pegar con mortero de cemento: *
Keep foot traffic off for * → No pisar durante *
Keep water and rain off for * → Proteger del agua y la lluvia durante *
Keep water off for * → Proteger del agua durante *
Keep dry * → Mantener seco durante *
Seal new work after * → Sellar el trabajo nuevo después de *
Seal new grout after * → Sellar la lechada nueva después de *
Whether the corners are caulked before the stone is sealed, as this plan has it, or after, is our own choice: go by the labels of the caulk and the sealer. → Si los rincones se sellan con silicona antes de sellar la piedra, como en este plan, o después, es decisión nuestra: siga las etiquetas del silicona y del sellador.
Stay off for * → No pisar durante *
Flood test after * → Prueba de estanqueidad después de *
Grout after * → Lechada después de *
Grout walls after * → Lechada en paredes después de *
Grout floors after * → Lechada en pisos después de *
Tile after * → Azulejo después de *
Time to grout * → Tiempo para la lechada: *
Mortar cure before grouting * → Curado del mortero antes de la lechada: *
Liquid waterproofing after * → Impermeabilizante líquido después de *
Use of shower floors after * → Uso de pisos de ducha después de *
Residential shower use after * → Uso de duchas en casas después de *
Fill round the pipe, then brush the membrane round it and up onto it, twice. → Rellene alrededor del tubo, luego aplique la membrana con brocha alrededor y sobre el tubo, dos veces.
End it with a bead of silicone or urethane (page #). → Termine con un cordón de silicona o uretano (página #).
*: ends below the highest pipe of the shower. → *: termina debajo del tubo más alto de la ducha.
*: the coverage entered comes to # mils wet for each coat, and its sheet asks for #. → *: el rendimiento indicado da # milésimas en fresco por capa, y su hoja pide #.
*: narrower than # in, which is hard to fasten. → *: más angosto que # pulg, y es difícil de fijar.
Shift the first stud or turn the boards. → Mueva el primer montante o gire los tableros.
*: about @. → *: unas @.
*: about @, # bags of up to @. → *: unas @, # bolsas de hasta @.
Not in the weight, because it is not known: *. → No está en el peso, porque no se conoce: *.
nothing comes out → no sale nada
@ of wall → @ de pared
@ of floor → @ de piso
@ of wall, *: about @, # bags of up to @. → @ de pared, *: unas @, # bolsas de hasta @.
@ of wall, @ of floor: about @. → @ de pared, @ de piso: unas @.
@ of wall, @ of floor, *: about @. → @ de pared, @ de piso, *: unas @.
@ of floor, *: about @. → @ de piso, *: unas @.
Valve and trim → Válvula y llave
The cable is @ long, and only @ of runs fit on * now. → El cable mide @, y ahora solo caben @ de tramos en *.
A cable is never cut: choose a shorter one before it is ordered. → Un cable nunca se corta: elija uno más corto antes de pedirlo.
The cable fits only just: by its list it warms @, and @ are free inside the margins of *. → El cable cabe muy justo: según su lista calienta @, y hay @ libres dentro de los márgenes de *.
The next shorter one leaves some to spare. → El siguiente más corto deja algo de margen.
From the thermostat to the first run is about @, with the thermostat @ up, and the cold lead is @ long. → Del termostato al primer tramo hay unas @, con el termostato a @ de altura, y el cable frío mide @.
Move the thermostat nearer to where the cable starts, or ask the electrician. → Acerque el termostato a donde empieza el cable, o pregunte al electricista.
The cables draw # A, and one thermostat carries # A. → Los cables consumen # A, y un termostato soporta # A.
~ wants a contactor or relay for more, which is not in the catalog: settle it with the electrician. → ~ pide un contactor o relé para más, que no está en el catálogo: acuérdelo con el electricista.
The cable crosses * of *. → El cable cruza * de *.
a movement joint → una junta de movimiento
# movement joints → # juntas de movimiento
LATICRETE forbids laying the wire across expansion joints in the floor: each side needs a wire of its own. → LATICRETE prohíbe pasar el cable sobre juntas de expansión del piso: cada lado necesita su propio cable.
If the joint goes on through the floor below, ask Schluter first: no rule for it was read. → Si la junta sigue en el piso de abajo, pregunte primero a Schluter: no se leyó ninguna regla.
Only a dry floor indoors can be warmed here. → Aquí solo se puede calentar un piso seco bajo techo.
I-joists and trusses are not worked out here. → Aquí no se calculan viguetas I ni armaduras.
Ask their maker or the engineer whether they stay within L/# under * in all. → Pregunte a su fabricante o al ingeniero si no pasan de L/# con * en total.
a second joist along each makes it L/# → una segunda vigueta junto a cada una da L/#
a beam or wall under the middle about L/# → una viga o pared debajo del centro, más o menos L/#
Have it designed by someone qualified. → Haga que lo diseñe alguien calificado.
Reckoned as the softest of the four common ones. → Calculado como la más blanda de las cuatro comunes.
The stamp on the joist names it, and its grade: this counts on No. 2 or better. → El sello de la vigueta la indica, con su grado: esto cuenta con No. 2 o mejor.
An engineer has to look at it. → Lo tiene que ver un ingeniero.
The Natural Stone Institute used to recommend no more than # in of bend in all for spans over # ft. → El Natural Stone Institute recomendaba no más de # pulg de flexión en total para claros de más de # pies.
Old boards move, each by itself. → La duela vieja se mueve, cada tabla por su lado.
Every floor listed by the TCNA has tongue and groove plywood or OSB for exterior glue on the joists. → Todos los pisos de la lista del TCNA llevan contrachapado machihembrado u OSB con pegamento para exterior sobre las viguetas.
The thinnest subfloor in the assemblies of the TCNA is # in, most with a second layer on it. → El contrapiso más delgado en los sistemas del TCNA es de # pulg, casi siempre con una segunda capa encima.
This one has @. → Este tiene @.
The handbook says more about each, such as gaps, screws and tongue and groove for exterior glue. → El manual dice más de cada uno, como separaciones, tornillos y machihembrado con pegamento para exterior.
Built like TCNA ~ → Construido como TCNA ~
The maker of a mat or board may allow more: go by its sheet. → El fabricante de un tapete o tablero puede permitir más: siga su hoja.
OSB is named only in F155: # in and more, with # in of plywood on it. → El OSB solo se nombra en F155: # pulg o más, con # pulg de contrachapado encima.
Its sheet names plywood for exterior glue, not OSB. → Su hoja nombra contrachapado con pegamento para exterior, no OSB.
Not named for OSB → No nombrado para OSB
Set a laser or a stretched line level over the floor and write down how far it is to the floor at every mark. → Ponga un láser o un hilo a nivel sobre el piso y anote cuánto hay hasta el piso en cada marca.
Settle first: *. → Resuelva primero: *.
Its sheet asks for *. → Su hoja pide *.
On wood its sheet asks for *. → Sobre madera su hoja pide *.
The sheet of *, as we read it, names no time *. → La hoja de *, según la leímos, no indica tiempo *.
* is not a real product yet, so nobody can say how long to wait *. → * todavía no es un producto real, así que nadie puede decir cuánto esperar *.
before the bed is covered → antes de cubrir la base
before the self-leveler is covered → antes de cubrir el nivelador
before the water test → antes de la prueba de agua
before grouting → antes de la lechada
before anyone steps on it → antes de que alguien lo pise
before the stone is sealed → antes de sellar la piedra
before water → antes de mojarlo
Before tile goes on the membrane: * → Antes de poner azulejo sobre la membrana: *
*: # piece does not fit in one tile of *. → *: # pieza no cabe en un azulejo de *.
*: # pieces do not fit in one tile of *. → *: # piezas no caben en un azulejo de *.
*: # piece does not fit in one tile of * with its veins running that way. → *: # pieza no cabe en un azulejo de * con las vetas en ese sentido.
*: # pieces do not fit in one tile of * with its veins running that way. → *: # piezas no caben en un azulejo de * con las vetas en ese sentido.
Use a larger stone, or a smaller largest piece. → Use una piedra más grande, o haga más chica la pieza mayor.
It is a matter of a hair: with a slightly wider joint between the pieces they fit. → Es cuestión de un pelo: con una junta un poco más ancha entre las piezas, caben.
* is @ wide, and * is made for @ to @. → * mide @ de ancho, y * está hecho para @ a @.
*: the joint is @ wide, and * is made for @ to @. → *: la junta mide @ de ancho, y * está hecho para @ a @.
A movement joint is @ wide, and * is made for @ to @. → Una junta de movimiento mide @ de ancho, y * está hecho para @ a @.
Choose another grout, or change the joint. → Elija otra lechada, o cambie la junta.
Choose another sealant, or change the joint. → Elija otro sellador, o cambie la junta.
* is @ high and * is @ thick, so the edge of the tile would stand out above it. → * mide @ de alto y * tiene @ de espesor, así que el borde del azulejo sobresaldría.
* is @ high and * is @ thick, so the trim would stand out above the tile. → * mide @ de alto y * tiene @ de espesor, así que el perfil sobresaldría del azulejo.
Choose the next height up. → Elija la altura siguiente.
Choose the height that goes with the tile. → Elija la altura que va con el azulejo.
*: # of its pieces are too small for the mat under them. → *: # de sus piezas son demasiado chicas para el tapete que llevan debajo.
*: * is too small for the mat under it. → *: * es demasiado chico para el tapete que lleva debajo.
The maker of * asks for tile of at least @ each way. → El fabricante de * pide azulejo de por lo menos @ por lado.
Leave the mat out there, or keep the small pieces off it. → No ponga el tapete ahí, o no ponga las piezas chicas encima de él.
* is marked as not suitable for wet areas. → * está marcado como no apto para zonas mojadas.
* is marked as not suitable for floors. → * está marcado como no apto para pisos.
* is marked as not suitable for outdoor use. → * está marcado como no apto para exterior.
* are marked as not suitable for wet areas. → * están marcados como no aptos para zonas mojadas.
* are marked as not suitable for floors. → * están marcados como no aptos para pisos.
* are marked as not suitable for outdoor use. → * están marcados como no aptos para exterior.
* is marked as not suitable for floors, and one steps or sits here. Lay a tile that its maker allows on floors. → * está marcado como no apto para pisos, y aquí se pisa o se sienta uno. Ponga un azulejo que su fabricante permita en pisos.
* are marked as not suitable for floors, and one steps or sits here. Lay a tile that its maker allows on floors. → * están marcados como no aptos para pisos, y aquí se pisa o se sienta uno. Ponga un azulejo que su fabricante permita en pisos.
Not known if * suits outdoor use. → No se sabe si * sirve para exterior.
Not known if * suit outdoor use. → No se sabe si * sirven para exterior.
Wet slip resistance (DCOF) of * is #. → La resistencia al deslizamiento en mojado (DCOF) de * es #.
Your limit is #. → Su límite es #.
*: its stones are not all the same thickness, so the faces will not be level unless each is bedded to suit. → *: sus piedras no tienen todas el mismo espesor, así que las caras no quedan parejas si no se ajusta el mortero de cada una.
# inlay piece has a part narrower than the shop's limit (red). → # pieza de incrustación tiene una parte más angosta que el límite del taller (en rojo).
# inlay pieces have a part narrower than the shop's limit (red). → # piezas de incrustación tienen una parte más angosta que el límite del taller (en rojo).
Back → Fondo
Left → Izquierda
Right → Derecha
Shower → Ducha
Bathroom floor → Piso del baño
Bath floor → Piso del baño
Kitchen floor → Piso de la cocina
Entry floor → Piso de la entrada
Shower floor → Piso de la ducha
Shower floor, * → Piso de la ducha, *
Shower back wall → Pared del fondo de la ducha
Shower left wall → Pared izquierda de la ducha
Shower right wall → Pared derecha de la ducha
Shower niche → Nicho de la ducha
Shower niche, back → Nicho de la ducha, fondo
Shower niche, sill → Nicho de la ducha, repisa
Shower niche, * → Nicho de la ducha, *
Shower curb → Bordillo de la ducha
Shower curb, top → Bordillo de la ducha, arriba
Shower curb, inside → Bordillo de la ducha, por dentro
Shower curb, outside → Bordillo de la ducha, por fuera
Shower curb, * → Bordillo de la ducha, *
Shower bench seat → Asiento del banco de la ducha
Shower bench front → Frente del banco de la ducha
Shower bench end → Costado del banco de la ducha
Shower corner seat → Asiento de esquina de la ducha
Shower corner seat, top → Asiento de esquina de la ducha, arriba
Shower corner seat, front → Asiento de esquina de la ducha, frente
Shower corner seat, underside → Asiento de esquina de la ducha, por debajo
Shower corner seat # → Asiento de esquina # de la ducha
Shower corner seat #, top → Asiento de esquina # de la ducha, arriba
Shower corner seat #, front → Asiento de esquina # de la ducha, frente
Shower corner seat #, underside → Asiento de esquina # de la ducha, por debajo
Shower footrest → Reposapiés de la ducha
Shower footrest, top → Reposapiés de la ducha, arriba
Shower footrest, front → Reposapiés de la ducha, frente
Shower footrest, underside → Reposapiés de la ducha, por debajo
Shower footrest # → Reposapiés # de la ducha
Shower footrest #, top → Reposapiés # de la ducha, arriba
Shower footrest #, front → Reposapiés # de la ducha, frente
Shower footrest #, underside → Reposapiés # de la ducha, por debajo
Tub surround corner seat → Asiento de esquina de la tina
Tub surround corner seat, top → Asiento de esquina de la tina, arriba
Tub surround corner seat, front → Asiento de esquina de la tina, frente
Tub surround corner seat, underside → Asiento de esquina de la tina, por debajo
Tub surround corner seat # → Asiento de esquina # de la tina
Tub surround corner seat #, top → Asiento de esquina # de la tina, arriba
Tub surround corner seat #, front → Asiento de esquina # de la tina, frente
Tub surround corner seat #, underside → Asiento de esquina # de la tina, por debajo
Tub surround footrest → Reposapiés de la tina
Tub surround footrest, top → Reposapiés de la tina, arriba
Tub surround footrest, front → Reposapiés de la tina, frente
Tub surround footrest, underside → Reposapiés de la tina, por debajo
Tub surround footrest # → Reposapiés # de la tina
Tub surround footrest #, top → Reposapiés # de la tina, arriba
Tub surround footrest #, front → Reposapiés # de la tina, frente
Tub surround footrest #, underside → Reposapiés # de la tina, por debajo
Tub surround back wall → Pared del fondo de la tina
Tub surround left wall → Pared izquierda de la tina
Tub surround right wall → Pared derecha de la tina
Backsplash back wall → Pared del salpicadero
Backsplash left wall → Pared izquierda del salpicadero
Backsplash right wall → Pared derecha del salpicadero
Backsplash → Salpicadero
Niche # → Nicho #
Niche # * → Nicho # *
Niche, * → Nicho, *
Linear drain, * → Desagüe lineal, *
Mural wall → Pared del mural
Window wall → Pared de la ventana
Range wall → Pared de la estufa
Pot filler → Llave para ollas
Outlet, left → Tomacorriente, izquierda
Outlet and switch, right → Tomacorriente y apagador, derecha
Outlet by the window → Tomacorriente junto a la ventana
back → fondo
sill → repisa
front → frente
end → costado
inside → por dentro
outside → por fuera
seat → asiento
Red → Rojo
red → rojo
Blue → Azul
blue → azul
Chrome → Cromo
Polished Chrome → Cromo pulido
gloss → brillante
matte → mate
satin → satinado
*: ready-made. → *: prefabricado.
Ready-made niche → Nicho prefabricado
Ready-made niches → Nichos prefabricados
Ready-made niche, ~ → Nicho prefabricado, ~
In a stud wall → En una pared de montantes
Round the flange → Alrededor de la brida
Sealant for the ready-made niche → Sellador para el nicho prefabricado
Trace round its flange, cut the board out there, and screw the flange to the studs: every corner, and at most @ apart. → Marque alrededor de su brida, recorte ahí el tablero y atornille la brida a los montantes: cada esquina, y como máximo cada @.
Screws with washers go along the seam between board and niche. → Los tornillos con arandela van a lo largo de la junta entre el tablero y el nicho.
Seal the seam with the KERDI-BAND frame from its box, @ over it in all directions. → Selle la junta con el marco de KERDI-BAND que viene en su caja, @ por encima en todas las direcciones.
Screws without washers, about @ from its edge. → Tornillos sin arandela, a unas @ de su borde.
KERDI on the wall runs over the flange and is cut at the opening. → El KERDI de la pared pasa sobre la brida y se corta en la abertura.
Put cross pieces between the studs to carry it, glue its flange to the framing with HYDRO BAN Adhesive & Sealant, and bring the @ board flush up to the flange. → Ponga travesaños entre los montantes para sostenerlo, pegue su brida a la estructura con HYDRO BAN Adhesive & Sealant y lleve el tablero de @ al ras hasta la brida.
Coat the joint between niche and board with HYDRO BAN; wider than @ it takes the fabric too. → Cubra con HYDRO BAN la junta entre el nicho y el tablero; si mide más de @, lleva también la malla.
Cut the board out for its flange and screw that to the middle of studs @ apart: every corner, and every @ at the sides. → Recorte el tablero para su brida y atorníllela al centro de montantes separados @: cada esquina, y cada @ en los lados.
Set wedi Joint Sealant all along the joint between wall and niche. → Ponga wedi Joint Sealant a todo lo largo de la junta entre la pared y el nicho.
Ask the maker of the membrane how it joins. → Pregunte al fabricante de la membrana cómo se une.
Ready-made seat → Asiento prefabricado
Ready-made seats → Asientos prefabricados
Ready-made seat, ~ → Asiento prefabricado, ~
In the corner → En el rincón
Ready-made seat: * → Asiento prefabricado: *
Comb thin-set (ALL-SET, FAST-SET, SET or an unmodified one) onto floor and walls with a notched trowel, press it in firmly, and lift it once to see that all of it is covered. → Peine mortero de capa delgada (ALL-SET, FAST-SET, SET o uno sin modificar) sobre el piso y las paredes con una llana dentada, presione el asiento con firmeza y levántelo una vez para ver que quede todo cubierto.
Set KERDI-BAND over all its joints to the walls and the floor, and the ready corners from its box where they meet. → Ponga KERDI-BAND sobre todas sus juntas con las paredes y el piso, y las esquinas prefabricadas de su caja donde se encuentran.
Level the place first. → Nivele primero el lugar.
Set it in a medium-bed polymer fortified mortar on floor and walls with a @ x @ notch, with its back and bottom skim-coated. → Asiéntelo en un mortero de capa media fortificado con polímero sobre el piso y las paredes, con llana de ranuras de @ x @, y con una capa fina de mortero en su respaldo y su base.
Seal its joints to the walls and the floor with the membrane. → Selle con la membrana sus juntas con las paredes y el piso.
Screw its brackets through the panel into the studs. → Atornille sus soportes a los montantes a través del tablero.
By the word of its maker it carries up to # lb there and needs no further blocking. → Según su fabricante, ahí soporta hasta # lb y no necesita más refuerzo.
Set it in thin-set on floor and walls. → Asiéntelo en mortero de capa delgada sobre el piso y las paredes.
Set wedi Joint Sealant in its joints to the walls and the floor. → Ponga wedi Joint Sealant en sus juntas con las paredes y el piso.
Under the membrane of another maker, ask that maker how it joins. → Bajo la membrana de otro fabricante, pregunte a ese fabricante cómo se une.
Installer’s copy → Copia para el instalador
installer’s copy → copia para el instalador
Draft, not approved. → Borrador, sin aprobar.
draft → borrador
not approved → sin aprobar
Contents → Contenido
The design → El diseño
More pictures → Más imágenes
Every surface in its colors → Cada superficie en sus colores
Products → Productos
Tile, stone and setting materials → Azulejo, piedra y materiales de colocación
Fixtures and what is behind the tile → Accesorios y lo que va detrás del azulejo
Before the tile → Antes del azulejo
Start here → Empiece aquí
Setting the tile → Colocación del azulejo
Which tile goes where → Qué azulejo va en cada lugar
Buying → Compras
Buying list → Lista de compras
Looking after it → Cuidado
Warranties → Garantías
Open points and sources → Puntos abiertos y fuentes
Not known or not checked → Sin saber o sin comprobar
Products nobody has compared with the real thing → Productos que nadie ha comparado con el producto real
Their sizes and item numbers come from the maker’s pages or were typed in. → Sus medidas y números de artículo vienen de las páginas del fabricante o se escribieron a mano.
Measure tile before cutting it, and read the label of the rest. → Mida el azulejo antes de cortarlo y lea la etiqueta de lo demás.
What this book does not tell or judge → Lo que este libro no dice ni juzga
Its place is not in this book → Su lugar no está en este libro
How the shower tray, drain and curb go together: how the tray is cut, where the pipe comes up and what they are bedded in. → Cómo se arman la base, el desagüe y el bordillo de la ducha: cómo se corta la base, por dónde sube el tubo y sobre qué se asientan.
Follow their maker’s handbook. → Siga el manual de su fabricante.
How the framing is built: the studs round a niche, and blocking for glass, valve, seat and grab bars. → Cómo se construye la estructura: los montantes alrededor de un nicho y los refuerzos para vidrio, válvula, asiento y barras de apoyo.
Counted for: @ x @ trowel. → Calculado para: llana de @ x @.
Counted for: * → Calculado para: *
Lift a tile to see that its back is covered. → Levante un azulejo para ver que su reverso esté cubierto.
From the left and from the bottom: straight across and straight down to the edge of this surface, before tile. → Desde la izquierda y desde abajo: en línea recta de lado y hacia abajo hasta el borde de esta superficie, antes del azulejo.
Whether the framing, the floor and the pipes are sound, and what is hidden behind the old work. → Si la estructura, el piso y las tuberías están en buen estado, y lo que está oculto detrás de lo viejo.
The local code, permits and inspections. → El código local, los permisos y las inspecciones.
Heat near a fireplace or cooktop, and handrails. → El calor cerca de una chimenea o estufa, y los pasamanos.
Whether products of different makers may be used together, beyond what their pages say. → Si se pueden usar juntos productos de distintos fabricantes, más allá de lo que dicen sus páginas.
Sources → Fuentes
Read for → Leído para
Page → Página
What it is → Qué es
@ thick → @ de grueso
Everywhere → En todas partes
none noted → no anotado
No page is noted for: * → No hay página anotada para: *
No system warranty of a single maker is named here. → Aquí no se nombra ninguna garantía de sistema de un solo fabricante.
Each product keeps the warranty its own maker gives. → Cada producto conserva la garantía de su fabricante.
Keep the receipts: every maker asks for them. → Guarde los recibos: todos los fabricantes los piden.
Framing: openings and solid wood → Estructura: huecos y madera maciza
What the studs have to leave open and what has to be in the wall before the boards close it. → Lo que los montantes deben dejar abierto y lo que debe estar dentro de la pared antes de que los tableros la cierren.
Seen from the shower, to the face of the boards; the studs are those of the board sheets. → Visto desde la ducha, hasta la cara de los tableros; los montantes son los de las hojas de tableros.
Light: studs and plates. → Claro: montantes y soleras.
Darker: header, sill and cross pieces. → Más oscuro: dintel, travesaño inferior y travesaños.
Blue: wood for the glass. → Azul: madera para el vidrio.
Numbers at the edges: middles of the studs from the left, and heights from the bottom of the wall. → Números en los bordes: centros de los montantes desde la izquierda, y alturas desde la parte de abajo de la pared.
From the bottom of the wall → Desde abajo de la pared
Over the subfloor → Sobre el contrapiso
*: opening between the framing → *: hueco entre la estructura
*: hole in the board → *: hueco en el tablero
@ × @ × @ deep → @ × @ × @ de fondo
@ tall → @ de alto
Cross piece behind the valve body: * → Travesaño detrás del cuerpo de la válvula: *
Cross piece for the elbow of the pipe: * → Travesaño para el codo del tubo: *
Upright wood behind the edge of the glass: * → Madera vertical detrás del borde del vidrio: *
Upright wood behind a seam of the boards → Madera vertical detrás de una junta de los tableros
Cross piece behind both ends: * → Travesaño detrás de los dos extremos: *
From the left: to the near side of an opening, and to the middle of a pipe, a bar or the glass. → Desde la izquierda: hasta el lado más cercano de un hueco, y hasta el centro de un tubo, de una barra o del vidrio.
An opening for a niche built of board is larger than the niche by the board on each side. → El hueco para un nicho hecho de tablero es más grande que el nicho: se suma el tablero en cada lado.
Heights over the subfloor count the base of the shower, without thin-set. → Las alturas sobre el contrapiso incluyen la base de la ducha, sin el mortero.
*: nothing stands behind the back board of *. → *: no hay nada detrás del tablero del fondo de *.
Settle what its screws hold in, such as strips of wood along its edges, before the boards go in. → Decida a qué se atornilla, por ejemplo a tiras de madera a lo largo de sus bordes, antes de poner los tableros.
*: * takes the place of a stud. → *: * ocupa el lugar de un montante.
*: * takes the place of # studs. → *: * ocupa el lugar de # montantes.
Frame a header over it and a sill under it between full studs. → Ponga un dintel encima y un travesaño debajo entre montantes enteros.
If the wall carries load, a carpenter or engineer has to say how. → Si la pared soporta carga, un carpintero o ingeniero debe decir cómo.
*: * needs @ behind the face of the studs, more than a 2 x 4 stud has. → *: * necesita @ detrás de la cara de los montantes, más de lo que tiene un montante de 2 x 4.
Use deeper studs, or fur the wall out. → Use montantes más anchos, o engrose la pared con listones.
*: a stud stands where * comes, @ from the left. → *: hay un montante donde va *, a @ de la izquierda.
~ and ~ stand in the same place, so only one of them is seen. Move one of them. → ~ y ~ están en el mismo lugar, así que solo se ve uno. Mueva uno de los dos.
~ stands in the way of ~: @ of the @ wide doorway. Move one of them, or its drain and pipes come out in the wrong place. → ~ estorba en ~: @ de una entrada de @ de ancho. Mueva uno de los dos, o su desagüe y sus tubos quedarán en el lugar equivocado.
Move the stud, or the pipe. → Mueva el montante, o el tubo.
No glass is in the drawing. → No hay vidrio en el dibujo.
If a door or pane comes later, its wood has to go in now. → Si más adelante se pone una puerta o un panel, su madera debe ponerse ahora.
The valve sets how deep its cross piece sits: see its depth under Fixtures and glass, and hold the real body against a scrap of board, mortar and tile. → La válvula decide a qué profundidad va su travesaño: vea su profundidad en Accesorios y vidrio, y pruebe el cuerpo real contra un trozo de tablero, mortero y azulejo.
Wood for the glass is drawn @ wide, which is our own starting value. → La madera para el vidrio está dibujada de @ de ancho, un valor inicial nuestro.
The manual of the door says where its screws go. → El manual de la puerta dice dónde van sus tornillos.
Wood behind a grab bar is drawn @ high and @ longer than the bar at each end, which is our own starting value. → La madera detrás de una barra de apoyo se dibuja de @ de alto y @ más larga que la barra en cada extremo, valor inicial nuestro.
The sheet that comes with the bar says where its screws go. → La hoja que viene con la barra dice dónde van sus tornillos.
Before the board goes on: solid wood (blocking) in the wall behind both ends, @ and @ from the left, @ above the floor line → Antes de poner el tablero: madera maciza (refuerzo) en la pared detrás de los dos extremos, a @ y a @ de la izquierda, a @ sobre la línea del piso
Grab bar on *: nobody has written down yet that solid wood (blocking) is in the wall behind both ends. → Barra de apoyo en *: nadie ha anotado todavía que hay madera maciza (refuerzo) en la pared detrás de los dos extremos.
It has to be in before the board goes on. → Tiene que estar puesta antes de poner el tablero.
Once it is, note “Blocking behind the grab bar” under Site, as work done. → Cuando esté, anote «Refuerzo detrás de la barra de apoyo» en Obra, como trabajo hecho.
* is on the list and hangs on no wall, so nobody can tell where its solid wood has to go. → * está en la lista y no cuelga de ninguna pared, así que nadie puede decir dónde va su madera maciza.
Draw it at its place. → Dibújela en su lugar.
Grab bars, seats that hang and other heavy things are screwed into solid wood, not into board. → Las barras de apoyo, los asientos colgados y otras cosas pesadas se atornillan a madera maciza, no al tablero.
Put wood in now for any that may come later, and write down where it is. → Ponga ahora madera para lo que pueda venir después, y anote dónde está.
How the wall is framed and nailed, and whether it may be cut, is for a carpenter and the local code to say. → Cómo se arma y se clava la pared, y si se puede cortar, lo dicen un carpintero y el código local.
Shower base: drain and floor → Base de la ducha: desagüe y piso
Floor from the boards to the entrance → Piso desde los tableros hasta la entrada
Floor between the boards → Piso entre los tableros
Blue dashes: where the drawn wall ends at the base. → Línea azul de trazos: donde la pared dibujada termina en la base.
Missing: a tray or a mortar bed for the shower. → Falta: una bandeja o un contrapiso de mortero para la ducha.
Missing: the height of this tray at its edge, which is not in the catalog. → Falta: la altura de esta bandeja en su borde, que no está en el catálogo.
Missing: the tile of the shower floor. → Falta: el azulejo del piso de la ducha.
Missing: the tile of *. → Falta: el azulejo de *.
Missing: the floor outside the entrance, with its mat and tile, because none is drawn there. → Falta: el piso de afuera de la entrada, con su tapete y su azulejo, porque ahí no hay ninguno dibujado.
Entrance without a curb → Entrada sin bordillo
In the shower, over the subfloor → En la ducha, sobre el contrapiso
In the room, over the subfloor → En el cuarto, sobre el contrapiso
Tray at the entrance → Bandeja en la entrada
Mortar bed at the entrance → Contrapiso de mortero en la entrada
Together → En total
Together, as far as it is known → En total, hasta donde se sabe
under # mm → menos de # mm
The shower would stand higher by → La ducha quedaría más alta por
The shower would lie lower by → La ducha quedaría más baja por
As written down: → Según lo anotado:
Entrance without a curb, as written down: * → Entrada sin bordillo, según lo anotado: *
Thin-set is not counted on either side, nor is self-leveler or plywood that lies under only one of them. → El mortero de capa delgada no se cuenta en ningún lado, ni el autonivelante o la madera contrachapada que esté debajo de uno solo.
This shower has no curb, so its floor and the floor outside have to meet at the entrance. → Esta ducha no tiene bordillo, así que su piso y el piso de afuera tienen que quedar al mismo nivel en la entrada.
How much lower the subfloor under the shower has to lie cannot be worked out yet. → Todavía no se puede calcular cuánto más bajo tiene que quedar el contrapiso debajo de la ducha.
Measure the height of the tray at its edge and take off @. → Mida la altura de la bandeja en su borde y réstele @.
Measure the height of the tray at its edge and add @. → Mida la altura de la bandeja en su borde y súmele @.
Measure the height of the tray at its edge: it is that height. → Mida la altura de la bandeja en su borde: es esa altura.
It is not in the catalog. → No está en el catálogo.
This shower has no curb. → Esta ducha no tiene bordillo.
As planned, its tile and the tile outside meet at the entrance, without thin-set. → Como está previsto, su azulejo y el de afuera quedan al mismo nivel en la entrada, sin contar el mortero de capa delgada.
Hold the real parts against each other before the subfloor is closed. → Compare las piezas reales entre sí antes de cerrar el contrapiso.
This shower has no curb, and as planned its tile would stand @ higher at the entrance than the tile outside. → Esta ducha no tiene bordillo y, como está previsto, su azulejo quedaría @ más alto en la entrada que el azulejo de afuera.
So that both meet, the subfloor under the shower has to lie @ lower, or the floor of the room @ higher. → Para que queden al mismo nivel, el contrapiso debajo de la ducha tiene que quedar @ más bajo, o el piso del cuarto @ más alto.
This shower has no curb, and as planned its tile would lie @ lower at the entrance than the tile outside. → Esta ducha no tiene bordillo y, como está previsto, su azulejo quedaría @ más bajo en la entrada que el azulejo de afuera.
So that both meet, the shower has to be built up by @, or the floor of the room has to lie that much lower. → Para que queden al mismo nivel, hay que levantar la ducha @, o el piso del cuarto tiene que quedar más bajo en esa medida.
How the floor is lowered or raised, and whether it can be, is for whoever designs the framing to say, and they have to agree before anything is built. → Cómo se baja o se sube el piso, y si se puede, lo dice quien diseña la estructura, y tiene que estar de acuerdo antes de que se construya algo.
No joist is touched without that. → Sin eso no se toca ninguna vigueta.
The layers are on the sheet of the shower base. → Las capas están en la hoja de la base de la ducha.
Write down how it is solved, in the notes of the job or under Work done, in a line that begins “Shower entrance:”. → Anote cómo se resuelve, en las notas del trabajo o en Trabajo hecho, en una línea que empiece con “Entrada de la ducha:”.
Write down how it is solved, in the notes of the job or under Work done, in a line that begins “Membrane past the entrance:”. → Anote cómo se resuelve, en las notas del trabajo o en Trabajo hecho, en una línea que empiece con “Membrana más allá de la entrada:”.
Along the open side of @ the shower floor falls by @, so a level floor outside can meet it at one end only. → A lo largo del lado abierto de @ el piso de la ducha baja @, así que un piso nivelado afuera solo puede coincidir con él en un extremo.
Settle what closes that side, or how the floor outside follows it. → Decida qué cierra ese lado, o cómo lo sigue el piso de afuera.
The drain is a channel at the entrance. → El desagüe es un canal en la entrada.
How its collar is joined to the floor of the room was not read: take it from the instructions that come with it. → No se leyó cómo se une su cuello al piso del cuarto: tómelo de las instrucciones que trae.
At the entrance the floor of the room comes up to the base. → En la entrada el piso del cuarto llega hasta la base.
Seal the joint between them with KERDI-BAND, before the water test (all seams: handbook of 10/2024, page 15). → Selle la junta entre los dos con KERDI-BAND, antes de la prueba de estanqueidad (todas las juntas: manual de 10/2024, página 15).
At the entrance without a curb: @ → En la entrada sin bordillo: @
* is on the list and has no place on a wall, so its hole is on no sheet. → * está en la lista y no tiene lugar en una pared, así que su perforación no está en ninguna hoja.
Choose the fixtures again under Fixtures: it is then drawn over the valve. → Elija de nuevo los accesorios en Fixtures: entonces se dibuja encima de la válvula.
Membrane past the entrance: * → Membrana más allá de la entrada: *
Joint at the entrance → Junta en la entrada
Floor of the room → Piso del cuarto
Where the shower meets the floor of the room, *: * centered over the joint, @ on each floor. → Donde la ducha se une al piso del cuarto, *: * centrada sobre la junta, @ en cada piso.
The membrane or mat of the room has to be down first. → La membrana o el tapete del cuarto tiene que estar puesto antes.
Where the shower meets the floor of the room, *: coat the joint with the corners, @ on each floor, with * set in the wet coat. → Donde la ducha se une al piso del cuarto, *: cubra la junta junto con los rincones, @ en cada piso, con * colocada en la capa húmeda.
That is our own choice: we have read no maker’s drawing of this joint for a liquid membrane. → Es elección nuestra: no hemos leído ningún dibujo de un fabricante de esta junta para una membrana líquida.
Plug the drain, set a temporary dam at the entrance, fill the shower floor to just under the top of the dam, and mark the level. → Tape el desagüe, ponga una barrera provisional en la entrada, llene el piso de la ducha hasta justo debajo de la parte de arriba de la barrera, y marque el nivel.
How far does the waterproofing go on past the entrance into the room? → ¿Hasta dónde sigue la impermeabilización más allá de la entrada, dentro del cuarto?
Schluter wants it on every floor that gets wet, the drying area too, and ideally on the whole floor (handbook of #, pages # and #). → Schluter la quiere en todo piso que se moje, también en la zona de secado, e idealmente en todo el piso (manual de #, páginas # y #).
It names no distance. → No da ninguna distancia.
LATICRETE’s manual for barrier free showers (~) names no distance. → El manual de LATICRETE para duchas sin barreras (~) no da ninguna distancia.
What its maker wants was not read. → No se leyó lo que pide su fabricante.
Shower base: drain, floor and curb → Base de la ducha: desagüe, piso y bordillo
falls → cae
Open → Abierto
Curb, with the glass in blue → Bordillo, con el vidrio en azul
Outlet: see the drain → Salida: vea el desagüe
From above, to the boards, before tile. → Desde arriba, hasta los tableros, antes del azulejo.
Red ring: the hole through the subfloor. → Círculo rojo: el agujero en el contrapiso.
Floor between the boards and the curb → Piso entre los tableros y el bordillo
Tray as it is bought → Bandeja como se compra
Cut off one end, across the slope → Cortar en un extremo, a lo ancho de la pendiente
Cut off the thicker end → Cortar en el extremo más grueso
Cut off beside: * → Cortar junto a: *
Fill up beside the tray with dry-pack mortar → Rellenar junto a la bandeja con mortero seco
Fill up at the high end with dry-pack mortar → Rellenar en el extremo alto con mortero seco
Fill up with dry-pack mortar beside: * → Rellenar con mortero seco junto a: *
Middle of the hole for the drain, from the left → Centro del agujero para el desagüe, desde la izquierda
Middle of the hole, from the back → Centro del agujero, desde el fondo
@ (@ from the studs) → @ (@ desde los montantes)
Hole, at most → Agujero, como máximo
Top of the tray at the drain, over the subfloor → Parte de arriba de la bandeja en el desagüe, sobre el contrapiso
Top of the tray at its high end → Parte de arriba de la bandeja en su extremo alto
Edge of the tray before it is cut, over the subfloor → Borde de la bandeja antes de cortarla, sobre el contrapiso
Top of the mortar bed at the drain, over the subfloor → Parte de arriba de la cama de mortero en el desagüe, sobre el contrapiso
Top of the mortar bed at its highest edge → Parte de arriba de la cama de mortero en su borde más alto
Curb that is bought, without tile → Bordillo que se compra, sin azulejo
Step over the finished curb, from the tile of the floor outside → Paso sobre el bordillo terminado, desde el azulejo del piso de afuera
@ wide, @ high → @ de ancho, @ de alto
*: its middle, from the shower’s edge of the curb → *: su centro, desde el borde del bordillo del lado de la ducha
Heights are without the thin-set under it. → Las alturas son sin el mortero de abajo.
Worked out from the height in the maker’s list and a fall of 2%: measure the tray itself. → Calculado con la altura de la lista del fabricante y una caída de 2%: mida la bandeja real.
@ of mortar at the drain is our own starting value. → @ de mortero en el desagüe es un valor inicial nuestro.
Look at this first → Vea esto primero
Neither a tray nor a mortar bed is chosen. → No se eligió ni bandeja ni cama de mortero.
No drain is chosen. → No se eligió ningún desagüe.
Its hole and flange decide the rest. → Su agujero y su brida deciden lo demás.
Where the outlet of this drain sits was not read. → No se leyó dónde está la salida de este desagüe.
Take it from the drain itself before the hole is cut. → Mídala en el desagüe mismo antes de cortar el agujero.
The curb that is bought is @ wide, and the drawing has @. → El bordillo que se compra mide @ de ancho, y el dibujo tiene @.
On the shower’s side the curb stands about @ over the base, and the drawing has @. → Del lado de la ducha el bordillo queda unas @ sobre la base, y el dibujo tiene @.
The curb is drawn as it is bought. The thin-set under curb, base and mats is not counted, so measure the curb when it is set, before you cut the tile that meets it. → El bordillo está dibujado como se compra. No se cuenta el thin-set debajo del bordillo, la base y las membranas; mida el bordillo ya colocado antes de cortar los azulejos que lo tocan.
No floor is drawn outside the curb. That side goes down to the bare subfloor here, so take off what will lie on it before you cut its tile. → No hay piso dibujado por fuera del bordillo. Aquí ese lado baja hasta el contrapiso desnudo; descuente lo que lleve encima antes de cortar sus azulejos.
On the outside the curb stands @ over the bare subfloor, less what lies on the floor there, and the drawing has @. → Por fuera el bordillo queda @ sobre el contrapiso desnudo, menos lo que lleve el piso allí, y el dibujo tiene @.
Cut that tile when the curb stands. → Corte ese azulejo cuando el bordillo esté puesto.
Cut that tile, and the tile of the walls beside and over the curb, when the curb stands. → Corte ese azulejo, y el de las paredes junto al bordillo y encima de él, cuando el bordillo esté puesto.
Cut the tile that meets the curb when the curb stands. → Corte el azulejo que llega al bordillo cuando el bordillo esté puesto.
A hole of the full @ would reach @ under the board that is up already. → Un agujero de @ completas llegaría @ debajo del tablero que ya está puesto.
Keep it smaller on that side. → Hágalo más pequeño de ese lado.
No ready curb is chosen. → No se eligió un bordillo prefabricado.
It is drawn @ wide, with its top @ over the shower floor, both without tile. → Está dibujado de @ de ancho, con la parte de arriba a @ sobre el piso de la ducha, ambos sin azulejo.
Parts → Piezas
In the box of the drain: channel support, coupling, 4 inside and 2 outside corners, 1 pipe seal, 1 valve seal. → En la caja del desagüe: soporte del canal, acople, 4 esquinas interiores y 2 exteriores, 1 sello de tubo, 1 sello de válvula.
In the box of the drain: 4 inside and 2 outside corners, 1 pipe seal, 1 valve seal. → En la caja del desagüe: 4 esquinas interiores y 2 exteriores, 1 sello de tubo, 1 sello de válvula.
They are not on the buying list again. → No están otra vez en la lista de compras.
The handbook that comes with the parts and the local code decide. → Deciden el manual que viene con las piezas y el código local.
The instructions of these makers for tray, drain and curb were not read, so there are no steps here. → No se leyeron las instrucciones de estos fabricantes para bandeja, desagüe y bordillo, así que aquí no hay pasos.
The instructions of these makers for tray and drain were not read, so there are no steps here. → No se leyeron las instrucciones de estos fabricantes para bandeja y desagüe, así que aquí no hay pasos.
Follow the ones that come with the parts. → Siga las que vienen con las piezas.
Check that the subfloor is clean, even and firm. → Revise que el contrapiso esté limpio, parejo y firme.
Level it now: not after the tray is down (pages 7 and 33). → Nivélelo ahora: no después de poner la bandeja (páginas 7 y 33).
Cut the hole for the drain with the template that comes with it: at most 5 in across, so that the tile stays supported (pages 24 and 31). → Corte el agujero para el desagüe con la plantilla que trae: máximo 5 pulg de diámetro, para que el azulejo quede apoyado (páginas 24 y 31).
Fill a box-out in a slab with dry-pack or concrete round the pipe. → En una losa, rellene el hueco alrededor del tubo con mortero seco o concreto.
Dry-fit channel support, channel, pipe and tray before any mortar. → Pruebe en seco el soporte, el canal, el tubo y la bandeja antes de poner mortero.
Dry-fit drain, pipe and base before any mortar. → Pruebe en seco el desagüe, el tubo y la base antes de poner mortero.
At a wall, cut the marked part off the channel support (page 31). → Junto a una pared, corte la parte marcada del soporte del canal (página 31).
Bed the channel support in Schluter thin-set (SET, ALL-SET or FAST-SET) or an unmodified one, comb mortar on top of it and press the channel in, so that its flange is held all along. → Asiente el soporte del canal en mortero Schluter (SET, ALL-SET o FAST-SET) o uno sin modificar, peine mortero encima y presione el canal, para que su brida quede apoyada en todo el largo.
Check that it is level (page 31). → Revise que esté a nivel (página 31).
With no way to the pipe from below, glue and join the pipe in the same step (page 31). → Si no hay acceso al tubo desde abajo, pegue y conecte el tubo en el mismo paso (página 31).
Have the joint tested for leaks before going on, where you can. → Haga probar la unión contra fugas antes de seguir, siempre que se pueda.
Cut the tray as drawn: at the wall cut its thicker end only, so that it meets the drain flush. → Corte la bandeja según el dibujo: junto a la pared se acorta solo en su extremo más grueso, para que siga quedando al ras del desagüe.
Notch its flat end round the channel support (page 33). → Haga una muesca en su extremo plano alrededor del soporte del canal (página 33).
Comb Schluter thin-set (SET, ALL-SET or FAST-SET) or an unmodified one on the floor with a 1/4 x 3/8 in or 3/8 x 3/8 in square- or U-notched trowel. → Peine mortero Schluter (SET, ALL-SET o FAST-SET) o uno sin modificar en el piso con una llana de muescas cuadradas o en U de 1/4 x 3/8 pulg o 3/8 x 3/8 pulg.
Slide the tray under the edge of the channel, flush with the support, and bed it (page 33). → Deslice la bandeja bajo el borde del canal, al ras del soporte, y asiéntela (página 33).
Cut the tray as drawn. → Corte la bandeja según el dibujo.
Schluter would have it cut alike on all sides, so that its edge is level all round (page 24). → Schluter prefiere cortarla igual en todos los lados, para que su borde quede a nivel alrededor (página 24).
Comb Schluter thin-set (SET, ALL-SET or FAST-SET) or an unmodified one on the floor with a 1/4 x 3/8 in or 3/8 x 3/8 in square- or U-notched trowel and bed the tray in it (page 24). → Peine mortero Schluter (SET, ALL-SET o FAST-SET) o uno sin modificar en el piso con una llana de muescas cuadradas o en U de 1/4 x 3/8 pulg o 3/8 x 3/8 pulg y asiente la bandeja en él (página 24).
Lay cardboard over the tray, walk on it, lift an edge to see that its back is covered all over, and bed it again (page 24). → Ponga cartón sobre la bandeja, camine encima, levante un borde para ver que todo el dorso esté cubierto, y asiéntela otra vez (página 24).
Fill what the tray does not reach with dry-pack mortar, and cover that with KERDI (page 33). → Rellene lo que la bandeja no alcanza con mortero seco, y cúbralo con KERDI (página 33).
With a way to the pipe from below: fill the step in the tray with thin-set and press the drain in, its flange held all round. → Con acceso al tubo desde abajo: llene el escalón de la bandeja con mortero y presione el desagüe, con la brida apoyada en todo su contorno.
Without one: set drain and pipe first, on the middle piece of the tray bedded in thin-set (pages 24 and 29). → Sin acceso: ponga primero el desagüe y el tubo, sobre la pieza central de la bandeja asentada en mortero (páginas 24 y 29).
Set a screed opposite the channel, fill up with mortar and draw it off at 1/4 in per foot, by the flange of the channel and the screed (page 33). → Ponga una guía frente al canal, rellene con mortero y enráselo a 1/4 pulg por pie, según la brida del canal y la guía (página 33).
Pack mortar under the drain and press it in level, held all round: at least 1 in thick at the edge of its flange over wood, 3/4 in over concrete (page 26). → Compacte mortero bajo el desagüe y presiónelo a nivel, apoyado en todo su contorno: al menos 1 pulg de grueso en el borde de la brida sobre madera, 3/4 pulg sobre concreto (página 26).
Set a screed flush with the flange and draw the bed off at 1/4 in per foot (page 26). → Ponga una guía al ras de la brida y enrase la cama a 1/4 pulg por pie (página 26).
Cut the curb to length with a knife. → Corte el bordillo a su largo con un cuchillo.
Comb the same mortar on the floor, the edge of the base and the walls, press the curb in and look under it (page 34). → Peine el mismo mortero en el piso, el borde de la base y las paredes, presione el bordillo y revise por debajo (página 34).
Its top is level: give the tile on it a fall into the shower with the mortar. → Su parte de arriba es plana: con el mortero, dé al azulejo de encima caída hacia la ducha.
Pull the film off the channel, block the pipe with tape or a cloth, and bond the KERDI collar of the channel to the base and the walls. → Quite la película del canal, tape el tubo con cinta o un trapo, y pegue el collarín KERDI del canal a la base y a las paredes.
At the walls it is cut and folded (page 34). → Junto a las paredes se corta y se dobla (página 34).
Bond the KERDI collar over the flange and the step with thin-set; on a stainless steel flange with KERDI-FIX, at least 1 in wide (page 30). → Pegue el collarín KERDI sobre la brida y el escalón con mortero; sobre una brida de acero inoxidable con KERDI-FIX, al menos 1 pulg de ancho (página 30).
Cover the bed with KERDI as soon as it can be walked on (page 34). → Cubra la cama con KERDI en cuanto se pueda pisar (página 34).
Seal curb, base and walls to each other with KERDI-BAND and the ready corners, as on the waterproofing sheets (page 34). → Selle entre sí bordillo, base y paredes con KERDI-BAND y las esquinas prefabricadas, como en las hojas de impermeabilización (página 34).
Seal base and walls to each other with KERDI-BAND and the ready corners, as on the waterproofing sheets (page 34). → Selle entre sí base y paredes con KERDI-BAND y las esquinas prefabricadas, como en las hojas de impermeabilización (página 34).
Then the water test, at least 24 hours later (page 7). → Después la prueba de estanqueidad, al menos 24 horas más tarde (página 7).
With the tile, bed the frame of the grate in the channel and set it flush with the tile by its height screws. → Con el azulejo, asiente el marco de la rejilla en el canal y póngalo al ras del azulejo con sus tornillos de altura.
Take the screws and foam out when the mortar has set, usually within 24 hours (page 35). → Quite los tornillos y la espuma cuando el mortero haya fraguado, normalmente en 24 horas (página 35).
With the tile, fill the step of the flange with thin-set, bed the grate in it and press it flush with the tile (page 30). → Con el azulejo, llene el escalón de la brida con mortero, asiente la rejilla y presiónela al ras del azulejo (página 30).
not decided: sealant to the ceiling, or trim where the tile stops below it → sin decidir: sellador contra el techo, o perfil donde el azulejo termina más abajo
not decided: what the tile stands on here, and the joint to it → sin decidir: sobre qué se apoya aquí el azulejo, y la junta con eso
not decided: the tile ends here and its edge shows. → sin decidir: el azulejo termina aquí y su borde queda a la vista.
not decided: how the floor ends here, with a joint, a profile or a threshold → sin decidir: cómo termina aquí el piso, con una junta, un perfil o un umbral
Choose a trim or tile with a finished edge → Elija un perfil o azulejo con borde terminado
KERDI-TROWEL or 1/4 x 3/16 in V-notch, for the band and corners → KERDI-TROWEL o llana en V de 1/4 x 3/16 pulg, para la banda y las esquinas
Of it @ in inside corners and @ on seams, screws and outside edges: the buying list has a line for each. → De eso, @ en rincones y @ en juntas, tornillos y bordes exteriores: la lista de compras tiene una línea para cada uno.
How to cut the rolls → Cómo cortar los rollos
Outside edges → Esquinas exteriores
@ fl oz in all → @ onzas líquidas en total
The board list ends at the top of the base, @ to @ over the subfloor. → La lista de tableros termina en la parte de arriba de la base, de @ a @ sobre el contrapiso.
Settle this before cutting: let the boards run down to the subfloor, or let the base run under them, @ × @. → Decida esto antes de cortar: que los tableros bajen hasta el contrapiso, o que la base pase por debajo de ellos, @ × @.
Cut the tile on it to the real one. → Corte el azulejo de encima a la medida del real.
The board list cuts the side boards round the curb as it is drawn. → La lista corta los tableros laterales alrededor del bordillo como está dibujado.
Cut them to the real one, @ wide and @ over the subfloor, or leave them whole and set the curb between them. → Córtelos a la medida del real, @ de ancho y @ sobre el contrapiso, o déjelos enteros y ponga el bordillo entre ellos.
*: only @ is left between the stud and the left side of *. → *: solo quedan @ entre el montante y el lado izquierdo de *.
*: only @ is left between the stud and the right side of *. → *: solo quedan @ entre el montante y el lado derecho de *.
Pack the stud out to there. → Rellene el montante hasta allí con madera.
The same between bare studs → Lo mismo entre montantes sin tablero
Pages in brackets are those of that handbook. → Las páginas entre paréntesis son las de ese manual.
Where a stud stands there already, fill only the rest. → Donde ya hay un montante, rellene solo el resto.
The boards that line a niche go behind the board of the wall: its two sides stand between sill and top, and its back between the four others. → Los tableros que forran un nicho van detrás del tablero de la pared: sus dos lados van entre la base y la parte de arriba, y su fondo entre los otros cuatro.
Then the sizes of the board list fit. → Así las medidas de la lista de tableros quedan bien.
Drain: The KERDI collar is part of the channel. → Desagüe: El collarín KERDI es parte del canal.
It is bonded to the shower floor and the walls with thin-set, cut and folded where the channel stands at a wall (page 34). → Se pega al piso de la ducha y a las paredes con mortero, cortado y doblado donde el canal queda junto a una pared (página 34).
For the pipes in the wall go by the framing sheet: it counts from the subfloor. → Para los tubos en la pared, guíese por la hoja de estructura: cuenta desde el contrapiso.
The curb that is bought differs from this drawing: see the sheet of the shower base. → El bordillo que se compra es distinto de este dibujo: vea la hoja de la base de la ducha.
Cut this tile when the curb stands. → Corte este azulejo cuando el bordillo esté puesto.
The channel that is bought sits a little beside where it is drawn: see the sheet of the shower base. → El canal que se compra queda un poco al lado de donde está dibujado: vea la hoja de la base de la ducha.
Cut the tile that meets the grate when the grate lies in the channel. → Corte el azulejo que topa con la rejilla cuando la rejilla esté puesta en el canal.
Leave the cuts beside the grate of the shower floor too, until it lies in the channel. → Deje también los cortes junto a la rejilla del piso de la ducha, hasta que esté puesta en el canal.
The curb that is bought differs from the drawing: cut its tile when it stands. → El bordillo que se compra es distinto del dibujo: corte su azulejo cuando esté puesto.

These boards go up before the base of the shower and run down to the subfloor. → Estos tableros se ponen antes que la base de la ducha y bajan hasta el contrapiso.
The curb stands between them, so nothing is cut out for it. → El bordillo queda entre ellos, así que no se recorta nada para él.
Blue dashes: where the drawn wall ends at the base and the curb. → Rayas azules: donde la pared dibujada termina en la base y el bordillo.
First *: its boards run into the corners as far as the studs, and that is in their sizes. → Primero *: sus tableros entran en los rincones hasta los montantes, y sus medidas ya lo incluyen.
Then *: the boards stop at those that are up. → Después *: los tableros terminan contra los que ya están puestos.
The maker does not say which wall goes first: this is our choice. → El fabricante no dice qué pared va primero: es decisión nuestra.
Studs are drawn @ apart, the first one that far from the left end of the bare framing. → Los montantes están dibujados cada @, el primero a esa distancia del extremo izquierdo de la estructura sin tablero.
Seen from the shower, measured between the bare studs and from the subfloor; the studs are those of the board sheets. → Visto desde la ducha, medido entre los montantes sin tablero y desde el contrapiso; los montantes son los de las hojas de tableros.
Numbers at the edges: middles of the studs from the left, and heights from the subfloor. → Números en los bordes: centros de los montantes desde la izquierda, y alturas desde el contrapiso.
The black line inside is the wall as it is tiled. → La línea negra de adentro es la pared como lleva azulejo.
From the subfloor → Desde el contrapiso
Curb ~, goes through at the corner, cut to length → Bordillo ~, pasa de largo en la esquina, cortado a su largo
Curb ~, butts against ~, cut to length → Bordillo ~, topa contra ~, cortado a su largo
Ready curbs to cut them from → Bordillos prefabricados de donde se cortan
Cut the runs of the curb to length with a knife, as on the plan. → Corte los tramos del bordillo a su largo con un cuchillo, como en el plano.
Where curb ~ butts against curb ~, comb the same mortar on its end too and press the two together. → Donde el bordillo ~ topa contra el bordillo ~, peine el mismo mortero también en su extremo y presione uno contra otro.
Which one goes through is our own choice: we have read no maker’s drawing of a curb that turns a corner. → Cuál pasa de largo es decisión nuestra: no hemos leído ningún dibujo de un fabricante de un bordillo que dé vuelta a una esquina.
Seal the joint over the top and down the outside with KERDI-BAND, and put a ready outside corner on the corner. → Selle la junta por arriba y por fuera con KERDI-BAND, y ponga una esquina exterior prefabricada en la esquina.
The tile on top is mitered there. → Ahí el azulejo de arriba va cortado a inglete.
The glass turns a corner here, and no ready one is in the catalog: a glass shop makes it to measure. → Aquí el vidrio da vuelta a una esquina y en el catálogo no hay ninguno prefabricado: un taller de vidrio lo hace a la medida.
Corner of the floor cut off by the slanted entrance, along the front → Esquina del piso que corta la entrada en diagonal, por el frente
The same along the side → Lo mismo por el lado
Slanted entrance, along the floor → Entrada en diagonal, por el piso
Curb ~, both ends cut ~ from square, length of its long edge → Bordillo ~, los dos extremos cortados a ~ de la escuadra, largo de su borde más largo
Curb ~, one end cut ~ from square, length of its long edge → Bordillo ~, un extremo cortado a ~ de la escuadra, largo de su borde más largo
Middle of the hole for the drain, from the right → Centro del agujero para el desagüe, desde la derecha
The entrance is slanted: cut the corner off the tray from a point @ from it along the front to one @ from it along the side. → La entrada va en diagonal: corte la esquina de la bandeja desde un punto a @ de ella por el frente hasta otro a @ de ella por el lado.
A tray that falls to its middle is lower halfway along that cut than at its ends, so level its edge under the curb with mortar, and ask the maker whether this tray may be cut that way. → Una bandeja que cae hacia el centro queda más baja a la mitad de ese corte que en sus extremos: nivele su borde bajo el bordillo con mortero y pregunte al fabricante si esta bandeja se puede cortar así.
Where two runs meet at the slanted entrance, cut both ends ~ from square, comb the same mortar on them and press them together. → Donde se unen dos tramos en la entrada en diagonal, corte los dos extremos a ~ de la escuadra, peine el mismo mortero en ellos y presione uno contra otro.
This is our own choice: we have read no maker’s drawing of it. → Es decisión nuestra: no hemos leído ningún dibujo del fabricante sobre esto.
Seal the joint over the top and down the outside with KERDI-BAND, and put the ready corners for a slanted curb on it. → Selle la junta por arriba y hacia abajo por fuera con KERDI-BAND, y ponga encima las esquinas prefabricadas para bordillo en diagonal.
Ready corners for the slanted curb → Esquinas prefabricadas para el bordillo en diagonal
Where the runs of the curb meet → Donde se unen los tramos del bordillo
Along the middle of the curb, from the finished wall to the corner of the glass, it is about @ on curb ~ and @ on curb ~ in the drawing. → Por el centro del bordillo, desde la pared terminada hasta la esquina del vidrio, mide unas @ en el bordillo ~ y @ en el bordillo ~ en el dibujo.
Along the middle of the curb, from the finished wall to the corner of the glass, it is about @ on curb ~ and @ on curb ~ and @ on curb ~ in the drawing. → Por el centro del bordillo, desde la pared terminada hasta la esquina del vidrio, mide unas @ en el bordillo ~, @ en el bordillo ~ y @ en el bordillo ~ en el dibujo.
The shop measures again when the tile is on. → El taller vuelve a medir cuando el azulejo está puesto.
The glass round the corner is not in the drawing. → El vidrio de la esquina no está en el dibujo.
It ends at * and *, over the middle of the curb: put its wood in there now. → Termina en * y *, sobre el centro del bordillo: ponga ahí su madera ahora.
It ends at *, over the middle of the curb: put its wood in there now. → Termina en *, sobre el centro del bordillo: ponga ahí su madera ahora.
Entrance and open side → Entrada y lado abierto
It turns the corner: @ and @ on the shower’s side. → Da vuelta a la esquina: @ y @ del lado de la ducha.
It turns the corner: @ and @ and @ on the shower’s side. → Da vuelta a la esquina: @, @ y @ del lado de la ducha.
A foam curb that is waterproof by itself. → Un bordillo de espuma impermeable por sí mismo.
Curb, cut to length between the boards → Bordillo, cortado a su largo entre los tableros
Framing, pipes and solid wood first, then the boards of the walls, down to the subfloor: the walls may be finished before the base is built (page #), and the hole for the drain is measured from the face of the board (page #). → Primero la estructura, los tubos y la madera maciza, después los tableros de las paredes, hasta el contrapiso: las paredes se pueden terminar antes de hacer la base (página #), y el agujero del desagüe se mide desde la cara del tablero (página #).
The board sheet says which wall goes first. → La hoja de tableros dice qué pared va primero.
Cut the curb to length with a knife, to stand between the boards of the walls. → Corte el bordillo a su largo con un cuchillo, para que quede entre los tableros de las paredes.
It takes the place of the band along the channel. → Reemplaza a la banda a lo largo del canal.
There the band stops at both ends of the channel and laps onto the collar. → Ahí la banda termina en los dos extremos del canal y traslapa sobre el collarín.
The middle of the grate is drawn @ from the board, and the handbook puts the outlet @ from it. → El centro de la rejilla está dibujado a @ del tablero, y el manual pone la salida a @ de él.
Cut the hole by the handbook. → Corte el agujero según el manual.
Then lay the grate in the channel and measure from the board to its edges before any tile beside it is cut. → Después ponga la rejilla en el canal y mida del tablero a sus bordes antes de cortar el azulejo de al lado.
The size of the waste pipe and the way the joists run are not in this job. → La medida del tubo de desagüe y la dirección de las vigas no están en este trabajo.
Find both before the hole is cut: the coupling has to fit the pipe, and a joist under the hole is for a carpenter to move or frame round. → Averigüe las dos antes de cortar el agujero: el acople tiene que servir para el tubo, y si hay una viga debajo del agujero, un carpintero tiene que moverla o rodearla.
@ to @; tile and mortar take @ of it and the board @, which leaves @ to @ behind the face of the studs → de @ a @; el azulejo y el mortero ocupan @ de eso y el tablero @, lo que deja de @ a @ detrás de la cara de los montantes
# x # in trowel, tile over KERDI or KERDI-BOARD → llana de # x # pulg, azulejo sobre KERDI o KERDI-BOARD
# in trowel, tile over KERDI or KERDI-BOARD → llana de # pulg, azulejo sobre KERDI o KERDI-BOARD
# x # in trowel, to the subfloor. → llana de # x # pulg, al contrapiso.
Its sheet has no line for trays, so it is counted like tile over a mat → Su hoja no tiene renglón para bandejas, así que se cuenta como azulejo sobre una membrana
No trim or sealant chosen yet for edges of *. → Todavía no se ha elegido perfil ni sellador para bordes de *.
Nothing is drawn past these outer edges, so nothing is counted for them: *. → No hay nada dibujado más allá de estos bordes exteriores, así que no se cuenta nada para ellos: *.
Not counted, unless added by the piece: * and tools. → No se cuentan, salvo que se agreguen por pieza: * y herramientas.
backer rod → cordón de respaldo
primer → imprimador
wall board and what holds it → tablero de pared y su sujeción
drains → desagües
corners → esquinas
spacers → espaciadores
leveling clips → clips niveladores
sealer for the stone → sellador para la piedra natural
*, in side # to # → *, en el lado # a #
cut it @ long → córtelo a @ de largo
starts @ from corner # → empieza a @ de la esquina #
the tile goes on, no transition → el azulejo sigue, sin perfil de transición
no transition needed → no hace falta perfil de transición
transition not decided → perfil de transición sin decidir
next floor: tile, which goes on → piso siguiente: azulejo, que sigue
next floor: tile, which goes on, @ lower → piso siguiente: azulejo, @ más bajo
next floor: tile, which goes on, @ higher → piso siguiente: azulejo, @ más alto
next floor: wood → piso siguiente: madera
next floor: wood, level with the tile → piso siguiente: madera, a nivel del azulejo
next floor: wood, @ lower → piso siguiente: madera, @ más bajo
next floor: wood, @ higher → piso siguiente: madera, @ más alto
next floor: vinyl → piso siguiente: vinilo
next floor: vinyl, level with the tile → piso siguiente: vinilo, a nivel del azulejo
next floor: vinyl, @ lower → piso siguiente: vinilo, @ más bajo
next floor: vinyl, @ higher → piso siguiente: vinilo, @ más alto
next floor: carpet → piso siguiente: alfombra
next floor: carpet, level with the tile → piso siguiente: alfombra, a nivel del azulejo
next floor: carpet, @ lower → piso siguiente: alfombra, @ más bajo
next floor: carpet, @ higher → piso siguiente: alfombra, @ más alto
next floor: bare concrete → piso siguiente: concreto sin cubrir
next floor: bare concrete, level with the tile → piso siguiente: concreto sin cubrir, a nivel del azulejo
next floor: bare concrete, @ lower → piso siguiente: concreto sin cubrir, @ más bajo
next floor: bare concrete, @ higher → piso siguiente: concreto sin cubrir, @ más alto
next floor: another floor → piso siguiente: otro piso
next floor: another floor, level with the tile → piso siguiente: otro piso, a nivel del azulejo
next floor: another floor, @ lower → piso siguiente: otro piso, @ más bajo
next floor: another floor, @ higher → piso siguiente: otro piso, @ más alto
*: no transition chosen where the tile meets wood, level with the tile. → *: no se ha elegido perfil donde el azulejo se encuentra con madera, a nivel del azulejo.
*: no transition chosen where the tile meets wood, @ lower. → *: no se ha elegido perfil donde el azulejo se encuentra con madera, @ más abajo.
*: no transition chosen where the tile meets wood, @ higher. → *: no se ha elegido perfil donde el azulejo se encuentra con madera, @ más arriba.
*: no transition chosen where the tile meets vinyl, level with the tile. → *: no se ha elegido perfil donde el azulejo se encuentra con vinilo, a nivel del azulejo.
*: no transition chosen where the tile meets vinyl, @ lower. → *: no se ha elegido perfil donde el azulejo se encuentra con vinilo, @ más abajo.
*: no transition chosen where the tile meets vinyl, @ higher. → *: no se ha elegido perfil donde el azulejo se encuentra con vinilo, @ más arriba.
*: no transition chosen where the tile meets carpet, level with the tile. → *: no se ha elegido perfil donde el azulejo se encuentra con alfombra, a nivel del azulejo.
*: no transition chosen where the tile meets carpet, @ lower. → *: no se ha elegido perfil donde el azulejo se encuentra con alfombra, @ más abajo.
*: no transition chosen where the tile meets carpet, @ higher. → *: no se ha elegido perfil donde el azulejo se encuentra con alfombra, @ más arriba.
*: no transition chosen where the tile meets bare concrete, level with the tile. → *: no se ha elegido perfil donde el azulejo se encuentra con concreto sin cubrir, a nivel del azulejo.
*: no transition chosen where the tile meets bare concrete, @ lower. → *: no se ha elegido perfil donde el azulejo se encuentra con concreto sin cubrir, @ más abajo.
*: no transition chosen where the tile meets bare concrete, @ higher. → *: no se ha elegido perfil donde el azulejo se encuentra con concreto sin cubrir, @ más arriba.
*: no transition chosen where the tile meets another floor, level with the tile. → *: no se ha elegido perfil donde el azulejo se encuentra con otro piso, a nivel del azulejo.
*: no transition chosen where the tile meets another floor, @ lower. → *: no se ha elegido perfil donde el azulejo se encuentra con otro piso, @ más abajo.
*: no transition chosen where the tile meets another floor, @ higher. → *: no se ha elegido perfil donde el azulejo se encuentra con otro piso, @ más arriba.
*: no transition chosen where the tile meets tile, which goes on, level with the tile. → *: no se ha elegido perfil donde el azulejo se encuentra con azulejo, a nivel del azulejo.
*: no transition chosen where the tile meets tile, which goes on, @ lower. → *: no se ha elegido perfil donde el azulejo se encuentra con azulejo, @ más abajo.
*: no transition chosen where the tile meets tile, which goes on, @ higher. → *: no se ha elegido perfil donde el azulejo se encuentra con azulejo, @ más arriba.
Choose one under Setting, or say that none is needed. → Elija uno en Setting, o diga que no hace falta.
*: the next floor is @ higher than the tile, and no profile of the catalog is made to go up from tile. → *: el piso siguiente está @ más alto que el azulejo, y ningún perfil del catálogo está hecho para subir desde el azulejo.
Plan a threshold or a reducer on that floor, or a thicker build-up under this one. → Prevea un umbral o un reductor en ese piso, o una base más gruesa debajo de este.
*: the next floor is @ lower, more than the @ that tile and mortar take up, so it is a step down and no profile covers it. → *: el piso siguiente está @ más bajo, más que los @ que ocupan el azulejo y el mortero, así que es un escalón y ningún perfil lo cubre.
*: no profile of the catalog for it comes in a height for tile @ thick. → *: ningún perfil del catálogo para esto viene en una altura para azulejo de @ de grueso.
Once that is settled, mark it as needing no profile. → Cuando esté resuelto, márquelo como que no necesita perfil.
This floor is not marked as wet, but the floor of a bathroom is walked on wet at times: check its data sheet. → Este piso no está marcado como mojado, pero el piso de un baño a veces se pisa mojado: consulte su hoja de datos.
This floor is not marked as wet, but the floor of a bathroom is walked on wet at times: check their data sheets. → Este piso no está marcado como mojado, pero el piso de un baño a veces se pisa mojado: consulte sus hojas de datos.
This floor is not marked as wet, but the floor of a kitchen is walked on wet at times: check its data sheet. → Este piso no está marcado como mojado, pero el piso de una cocina a veces se pisa mojado: consulte su hoja de datos.
This floor is not marked as wet, but the floor of a kitchen is walked on wet at times: check their data sheets. → Este piso no está marcado como mojado, pero el piso de una cocina a veces se pisa mojado: consulte sus hojas de datos.
This floor is not marked as wet, but the floor of a laundry is walked on wet at times: check its data sheet. → Este piso no está marcado como mojado, pero el piso de una lavandería a veces se pisa mojado: consulte su hoja de datos.
This floor is not marked as wet, but the floor of a laundry is walked on wet at times: check their data sheets. → Este piso no está marcado como mojado, pero el piso de una lavandería a veces se pisa mojado: consulte sus hojas de datos.
This floor is not marked as wet, but the floor of an entry is walked on wet at times: check its data sheet. → Este piso no está marcado como mojado, pero el piso de una entrada a veces se pisa mojado: consulte su hoja de datos.
This floor is not marked as wet, but the floor of an entry is walked on wet at times: check their data sheets. → Este piso no está marcado como mojado, pero el piso de una entrada a veces se pisa mojado: consulte sus hojas de datos.
Wet slip resistance (DCOF) of * is #, under your limit of # for wet floors. → La resistencia al deslizamiento en mojado (DCOF) de * es #, por debajo de su límite de # para pisos mojados.
This floor is not marked as wet, but the floor of a bathroom is walked on wet at times: choose with care. → Este piso no está marcado como mojado, pero el piso de un baño a veces se pisa mojado: elija con cuidado.
This floor is not marked as wet, but the floor of a kitchen is walked on wet at times: choose with care. → Este piso no está marcado como mojado, pero el piso de una cocina a veces se pisa mojado: elija con cuidado.
This floor is not marked as wet, but the floor of a laundry is walked on wet at times: choose with care. → Este piso no está marcado como mojado, pero el piso de una lavandería a veces se pisa mojado: elija con cuidado.
This floor is not marked as wet, but the floor of an entry is walked on wet at times: choose with care. → Este piso no está marcado como mojado, pero el piso de una entrada a veces se pisa mojado: elija con cuidado.
Door # → Puerta #
Door #, @ → Puerta #, @
* (side # to #) → * (lado # a #)
Door # (side # to #) runs past the end of its side, which is @ long. → La puerta # (lado # a #) pasa del final de su lado, que mide @.
Door # (side # to #) lies over another doorway of the same side. → La puerta # (lado # a #) queda encima de otra puerta del mismo lado.
*: nobody has said what floor is on the other side, and how much higher or lower than the tile it is. → *: nadie ha dicho qué piso hay al otro lado ni cuánto más alto o más bajo que el azulejo está.
*: nobody has said how much higher or lower than the tile the other floor is. → *: nadie ha dicho cuánto más alto o más bajo que el azulejo está el otro piso.
Until then no transition is on the buying list. → Hasta entonces no hay perfil de transición en la lista de compras.
No transition chosen for *. → No se ha elegido perfil de transición para *.
next floor: another tile, already there → piso siguiente: otro azulejo que ya está
next floor: another tile, already there, level with the tile → piso siguiente: otro azulejo que ya está, a nivel del azulejo
next floor: another tile, already there, @ lower → piso siguiente: otro azulejo que ya está, @ más bajo
next floor: another tile, already there, @ higher → piso siguiente: otro azulejo que ya está, @ más alto
*: no transition chosen where the tile meets another tile, already there, level with the tile. → *: no se ha elegido perfil donde el azulejo se encuentra con otro azulejo que ya está, a nivel del azulejo.
*: no transition chosen where the tile meets another tile, already there, @ lower. → *: no se ha elegido perfil donde el azulejo se encuentra con otro azulejo que ya está, @ más abajo.
*: no transition chosen where the tile meets another tile, already there, @ higher. → *: no se ha elegido perfil donde el azulejo se encuentra con otro azulejo que ya está, @ más arriba.
leads outside → da al exterior
an opening without a door → una abertura sin puerta
the tile stops at the sill of the outside door → el azulejo termina en el umbral de la puerta exterior
sill of the outside door not settled → umbral de la puerta exterior sin decidir
*: the tile stops at the outside door, and which sill or threshold it meets there is not settled. → *: el azulejo termina en la puerta exterior, y no está decidido con qué umbral se encuentra allí.
Find out which sill the door has or gets, how high it stands over the tile, and leave a joint for sealant along it. → Averigüe qué umbral tiene o tendrá la puerta y cuánto sobresale del azulejo, y deje una junta para sellador a lo largo.
Shower ceiling → Techo de la ducha
Tub surround ceiling → Techo de la tina
not decided: how the ceiling tile ends here, with a joint or a profile → sin decidir: cómo termina aquí el azulejo del techo, con una junta o un perfil
Seen from below, looking up. → Visto desde abajo, mirando hacia arriba.
Seen from below, looking up, with * at the bottom. → Visto desde abajo, mirando hacia arriba, con * en la parte de abajo.
Brown dashes: studs, and joists of a ceiling. → Rayas cafés: montantes, y viguetas del techo.
Brown dashes: joists. → Rayas cafés: viguetas.
*: a seam has no joist above it. → *: una junta no tiene vigueta encima.
Put in blocking there, or change where the first joist is. → Ponga refuerzo de madera ahí, o cambie dónde está la primera vigueta.
*: ask the maker how far apart the screws may be on a ceiling, and what weight the board may carry there. → *: pregunte al fabricante a qué distancia pueden ir los tornillos en un techo, y qué peso puede cargar ahí el tablero.
On a ceiling the long side of a sheet lies across the joists, and its ends meet on one. → En un techo el lado largo de la hoja va atravesado a las viguetas, y sus extremos se juntan sobre una.
The joists are drawn the short way over the room, as far apart as the studs: find the real ones first, and enter which way they run and where the first one is. → Las viguetas están dibujadas por el lado corto del cuarto, a la misma distancia que los montantes: busque primero las reales, y anote en qué sentido corren y dónde está la primera.
Put wood along the walls too, so that the edges of the ceiling boards hold in something. → Ponga madera también a lo largo de las paredes, para que las orillas de los tableros del techo tengan de dónde agarrarse.
The joists have to carry board, mortar and tile: ask a carpenter or engineer. → Las viguetas tienen que cargar tablero, mortero y azulejo: pregunte a un carpintero o ingeniero.
Screws on the ceiling, *: every # in. → Tornillos en el techo, *: cada # pulg.
Schluter’s Shower System Installation Handbook (page #) allows at most # in on ceilings, and the screws must carry the board, mortar and tile. → El manual de instalación Shower System de Schluter (página #) permite como máximo # pulg en techos, y los tornillos tienen que cargar el tablero, el mortero y el azulejo.
LATICRETE data sheet DS-40-0926 (pages 2 and 4): # in on ceilings, here always with its tab washers; framing at most # in apart, all edges of the board held up, and the finished ceiling at most # lb per sq ft. → Hoja técnica DS-40-0926 de LATICRETE (páginas 2 y 4): # pulg en techos, aquí siempre con sus arandelas; estructura a # pulg como máximo, todas las orillas del tablero apoyadas, y el techo terminado con # lb por pie cuadrado como máximo.
USG Durock system guide SA321624 (06/2023, pages 2 and 11): # in on ceilings, joists at most # in apart, the long side of the board across them, its ends on framing, and the ceiling at most # lb per sq ft. → Guía del sistema Durock de USG SA321624 (06/2023, páginas 2 y 11): # pulg en techos, viguetas a # pulg como máximo, el lado largo del tablero atravesado a ellas, sus extremos sobre la estructura, y el techo con # lb por pie cuadrado como máximo.
Johns Manville sheet GB-107 (2/18) has one rule for walls and ceilings, at most # in. → La hoja GB-107 (2/18) de Johns Manville tiene una sola regla para paredes y techos, como máximo # pulg.
Drawn at the # in of its step-by-step guide. → Dibujado a las # pulg de su guía paso a paso.
How far apart its screws may be on a ceiling is not known: ask the maker. → No se sabe a qué distancia pueden ir sus tornillos en un techo: pregunte al fabricante.
They are drawn as on walls, our own starting value. → Están dibujados como en paredes, un valor inicial nuestro.
The ceiling comes before the walls, so that the top row of the wall tile closes under it. → El techo va antes que las paredes, para que la hilera de arriba de la pared cierre debajo de él.
Many setters do it this way round; it is our own choice, not a rule. → Muchos instaladores lo hacen en este orden; es decisión nuestra, no una regla.
Large tile over the head can slide or come down until the mortar holds. → El azulejo grande sobre la cabeza puede resbalar o caerse mientras el mortero no agarra.
Ask the maker of the mortar whether it may be used on a ceiling and with a tile of this weight, spread it on the ceiling and on the back of the tile, hold up each large tile with a prop until the mortar has set, and keep people out from under it. → Pregunte al fabricante del mortero si se puede usar en un techo y con un azulejo de este peso, póngalo en el techo y en el reverso del azulejo, sostenga cada azulejo grande con un puntal hasta que el mortero fragüe, y no deje que nadie pase por debajo.
This is our own advice. → Es consejo nuestro.
Bring the floors level at the shower entrance → Nivelar los pisos en la entrada de la ducha
bring the floors level at the shower entrance → nivelar los pisos en la entrada de la ducha
Tile benches and sills → Poner azulejo en bancos y repisas
tile benches and sills → poner azulejo en bancos y repisas
First: the entrance without a curb → Primero: la entrada sin bordillo
This comes before tray, boards and tile. → Esto va antes de la base, los tableros y el azulejo.
Check the heights again when it is done, with the real parts on the floor. → Al terminar, revise otra vez las alturas con las piezas reales sobre el piso.
subfloor set between the joists → contrapiso puesto entre las viguetas
joists lowered or cut down → viguetas bajadas o rebajadas
floor of the room raised → piso del cuarto levantado
solved another way → resuelto de otra manera
the whole floor of the room → todo el piso del cuarto
@ into the room → @ hacia el cuarto
entrance → entrada
The sheet of *, as we read it, names no time before steam is first used: ask its maker. → La hoja de *, según la leímos, no indica cuánto esperar antes de usar el vapor por primera vez: pregunte a su fabricante.
* is not a real product yet, so nobody can say how long to wait before steam is first used: ask its maker. → * todavía no es un producto real, así que nadie puede decir cuánto esperar antes de usar el vapor por primera vez: pregunte a su fabricante.
* is ruled out for steam by its maker: choose another. → * no se permite con vapor según su fabricante: elija otro.
Steam in the shower → Vapor en la ducha
Steam from * → Vapor desde *
Steam from * at the earliest → Vapor desde * como muy pronto
Fill pool or use steam room after * → Llenar la piscina o usar el cuarto de vapor después de *
Steam shower use after * → Uso de la ducha de vapor después de *
Nothing was read about steam on: *. → No se leyó nada sobre vapor de: *.
Ask the maker before you order. → Pregunte al fabricante antes de pedir.
Steam shower: the app plans no steam generator, nor its pipe, power, drain or controls. → Ducha de vapor: el programa no planea el generador de vapor, ni su tubo, corriente, desagüe o controles.
Who designs the wall decides about a vapor retarder and insulation behind it, and about the walls around the shower. → Quien diseña la pared decide sobre la barrera de vapor y el aislamiento detrás de ella, y sobre las paredes alrededor de la ducha.
~ is ruled out for a steam shower by its maker: ~ (~). → ~ no se permite en una ducha de vapor según su fabricante: ~ (~).
~ does not hold steam back by itself: ~ (~). → ~ no detiene el vapor por sí solo: ~ (~).
Put a sheet for steam rooms there. → Ponga ahí una membrana para cuartos de vapor.
Choose another. → Elija otro.
No ceiling is drawn over the steam shower. → No hay techo dibujado sobre la ducha de vapor.
Is it tiled, and built like the walls? → ¿Lleva azulejo y se construye como las paredes?
Steam reaches it too, so settle it before the board goes up, and draw it to have it counted. → El vapor también llega ahí; decídalo antes de poner el tablero, y dibújelo para que se cuente.
Is * the ceiling of the steam shower? → ¿Es * el techo de la ducha de vapor?
It is not marked as part of it. → No está marcado como parte de ella.
Mark it as wet, see that it hangs over the shower floor, and choose the steam shower again. → Márquelo como mojado, revise que quede sobre el piso de la ducha y elija otra vez la ducha de vapor.
* is in the steam shower and has no tile. → * está en la ducha de vapor y no tiene azulejo.
What finishes it? → ¿Qué acabado lleva?
This is a steam shower. → Esta es una ducha de vapor.
Steam reaches every wall, the ceiling, niches and benches up to the top, so no seam, corner, screw or pipe may stay open anywhere. → El vapor llega a todas las paredes, al techo, a los nichos y a los bancos hasta arriba; ninguna junta, esquina, tornillo o tubo puede quedar abierto en ningún lado.
HYDRO BAN Board: in a steam room only the tape in fortified thin-set is allowed on seams and corners, not the sealant and not the liquid membrane (its data sheet, page #). → HYDRO BAN Board: en un cuarto de vapor solo se permite la cinta con mortero de capa delgada fortificado en juntas y esquinas, no el sellador ni la membrana líquida (su hoja técnica, página #).
Leave HYDRO BAN Adhesive & Sealant off: its own sheet rules it out for steam (page #). → No use HYDRO BAN Adhesive & Sealant: su propia hoja no lo permite con vapor (página #).
At the edge of a ready shower pan the same page still asks for a bead of that sealant under the board. → En la orilla de una base de ducha prefabricada, la misma página todavía pide un cordón de ese sellador debajo del tablero.
The two sheets do not agree there: ask LATICRETE before the boards go up. → Las dos hojas no coinciden en eso: pregunte a LATICRETE antes de poner los tableros.
The HYDRO BAN Drain Collar is not for steam showers (its data sheet, page #). → El HYDRO BAN Drain Collar no es para duchas de vapor (su hoja técnica, página #).
*: sealed like the walls, and its corners to them too. → *: se sella como las paredes, y también sus rincones con ellas.
Here the board needs tab washers with its screws every @ and framing at most @ apart, and the finish weighs at most # lb per sq ft (its data sheet, pages # and #). → Aquí el tablero lleva arandelas con sus tornillos cada @ y estructura a @ de separación como máximo, y el acabado pesa como máximo # lb por pie² (su hoja técnica, páginas # y #).
Cover washers and screws with the tape as well. → Cubra también las arandelas y los tornillos con la cinta.
What the maker asks for overhead was not read: ask before it goes up. → No se leyó qué pide el fabricante para el techo: pregunte antes de ponerlo.
For steam: * → Para vapor: *
That figure is for a film # mils thick when dry. → Esa cifra es para una capa de # mils de espesor ya seca.
RedGard: That figure is for a film # mils thick when dry. → RedGard: Esa cifra es para una capa de # mils de espesor ya seca.
The pails here are counted for ordinary waterproofing, which is about # mils while still wet, so it takes more: ask Custom for the coats and the coverage. → Las cubetas aquí se cuentan para impermeabilización normal, de unos # mils todavía húmeda, así que hace falta más: pregunte a Custom por las capas y el rendimiento.
KERDI has # perms, and Schluter’s price list names KERDI-DS, with #, for steam rooms (page #). → KERDI tiene # perms, y la lista de precios de Schluter indica KERDI-DS, con #, para cuartos de vapor (página #).
Work the build-up out again, or ask Schluter. → Calcule otra vez las capas, o pregunte a Schluter.
Seal the boards with ~, centered: ~, on every seam and every row of screws. → Selle los tableros con ~, centrada: ~, en cada junta y cada fila de tornillos.
Set ~ in the inside corners ~, folded in the middle, at least @ on each side. → Ponga ~ en los rincones ~, doblada a la mitad, por lo menos @ a cada lado.
Fold ~ over the outside edges ~. → Doble ~ sobre las esquinas exteriores ~.
Set strips ~ of ~: * → Ponga las tiras ~ de ~: *
1/4 x 3/16 in V-notch, for the tape and corners → llana en V de 1/4 x 3/16 pulg, para la cinta y las esquinas
Set the ready corners first, in fortified thin-set combed with a # x # in V-notch. → Ponga primero las esquinas prefabricadas, en mortero de capa delgada fortificado, peinado con una llana en V de # x # pulg.
Then the tape along the floor, and the upright corners last. → Luego la cinta a lo largo del piso, y al final los rincones verticales.
It laps @ onto each corner piece and @ where two lengths meet, but not onto the tape beside it (pages # and #). → Se traslapa @ sobre cada esquina prefabricada y @ donde se unen dos tramos, pero no sobre la cinta de al lado (páginas # y #).
Comb fortified thin-set with a # x # in V-notch, in one direction. → Peine mortero de capa delgada fortificado con una llana en V de # x # pulg, en una sola dirección.
Bed the sheet and smooth it from the middle out, without air pockets, at least @ clear of the floor. → Asiente la membrana y alísela del centro hacia afuera, sin bolsas de aire, separada del piso por lo menos @.
The floor goes in last (pages # and #). → El piso se pone al final (páginas # y #).
*: Comb thin-set round it, slide the HYDRO BAN collar over the pipe or valve and press it in without air pockets (pages # and #). → *: Peine mortero de capa delgada alrededor, deslice el collarín HYDRO BAN sobre el tubo o la válvula y presiónelo sin bolsas de aire (páginas # y #).
Drain: Bring the sheet over the bonding flange in fortified thin-set, up to the first bend of the drain (page #). → Desagüe: Lleve la membrana sobre la brida de unión con mortero de capa delgada fortificado, hasta la primera curva del desagüe (página #).
A ready shower pan has its own instructions. → Una base de ducha prefabricada tiene sus propias instrucciones.
At least # hours after the final cure at # °F and #% humidity; longer when it is cold or wet (page #). → Por lo menos # horas después del curado final a # °F y #% de humedad; más si hace frío o hay humedad (página #).
Tile: At once where no flood test is asked for, otherwise after it (page #). → Azulejo: De inmediato si no se pide prueba de estanqueidad; si se pide, después de ella (página #).
Steam reaches the whole wall and the ceiling, so all of it is sealed. → El vapor llega a toda la pared y al techo, así que todo se sella.
At least # hours after the tape is set (HYDRO BAN Sealing Tape data sheet ~, page #). → Por lo menos # horas después de poner la cinta (hoja técnica de HYDRO BAN Sealing Tape ~, página #).
After the water test. → Después de la prueba de estanqueidad.
HYDRO BAN Board data sheet ~ → hoja técnica de HYDRO BAN Board ~
HYDRO BAN Sheet Membrane data sheet ~ → hoja técnica de HYDRO BAN Sheet Membrane ~
RedGard Fabric Membrane data sheet ~ → hoja técnica de RedGard Fabric Membrane ~
Seams are lapped at least @, or butted with the seam tape over the joint. → Las juntas se traslapan por lo menos @, o van a tope con la cinta sobre la unión.
Ready RedGard corners go in at changes of plane, joined with the seam tape, lapped and in mortar (page #). → En los cambios de plano van las esquinas prefabricadas RedGard, unidas con la cinta, traslapadas y con mortero (página #).
Comb thin-set with at least a # x # in V-notch, only as much as is covered in about # minutes. → Peine mortero de capa delgada con una llana en V de # x # pulg por lo menos, solo lo que se cubra en unos # minutos.
Bed the fabric with a flat trowel or taping knife and work the air out from the middle (page #). → Asiente la malla con una llana lisa o espátula y saque el aire desde el centro (página #).
*: Slide the RedGard mixing valve or pipe seal over it, lapped in mortar, and fill gaps with CUSTOM Commercial 100% Silicone Sealant (page #). → *: Deslice encima el sello RedGard para válvula o tubo, traslapado con mortero, y rellene los huecos con CUSTOM Commercial 100% Silicone Sealant (página #).
Drain: Bed the fabric in thin-set up to the edge of the flange, and in a bead of CUSTOM Commercial 100% Silicone Sealant on the flange. → Desagüe: Asiente la malla en mortero de capa delgada hasta la orilla de la brida, y sobre la brida en un cordón de CUSTOM Commercial 100% Silicone Sealant.
A clamping ring is tightened at once (page #). → Un anillo de presión se aprieta de inmediato (página #).
Not sooner than # hours after the membrane is set, at moderate temperature (page #). → No antes de # horas después de poner la membrana, a temperatura moderada (página #).
Tile: As soon as it is set, or after the water test (page #). → Azulejo: En cuanto esté puesta, o después de la prueba de estanqueidad (página #).
RedGard Seam Tape: @. → RedGard Seam Tape: @.
HYDRO BAN Sealing Tape: @. → HYDRO BAN Sealing Tape: @.
RedGard Seam Tape, ready corners and seals for pipes and valve are not in the catalog, so they are not on the buying list: the lengths here are before waste. → RedGard Seam Tape, las esquinas prefabricadas y los sellos para tubos y válvula no están en el catálogo, así que no están en la lista de compras: los largos de aquí son sin desperdicio.
Where the shower meets the floor of the room, ~: ~ centered over the joint, @ on each floor. → Donde la ducha se une al piso del cuarto, ~: ~ centrada sobre la junta, @ en cada piso.
Concrete or masonry, then ~ → Concreto o mampostería, luego ~
Waterproofing Reinforcing Tape → Waterproofing Reinforcing Tape
Tile with a raised face → Azulejo con relieve
~: @ thick at its high points and @ at its low ones → ~: @ de grueso en los puntos altos y @ en los bajos
Its ribs run level, from side to side. → Sus canales van a nivel, de lado a lado.
Its ribs run straight up and down. → Sus canales van a plomo, de arriba abajo.
Its ribs run both ways, as the pattern lies. → Sus canales van en los dos sentidos, según el patrón.
Its ribs run on the slant, as drawn. → Sus canales van inclinados, como en el dibujo.
Its waves run level, from side to side. → Sus ondas van a nivel, de lado a lado.
Its waves run straight up and down. → Sus ondas van a plomo, de arriba abajo.
Its waves run both ways, as the pattern lies. → Sus ondas van en los dos sentidos, según el patrón.
Its waves run on the slant, as drawn. → Sus ondas van inclinadas, como en el dibujo.
Its stones run level, from side to side. → Sus piedras van a nivel, de lado a lado.
Its stones run straight up and down. → Sus piedras van a plomo, de arriba abajo.
Its stones run both ways, as the pattern lies. → Sus piedras van en los dos sentidos, según el patrón.
Its stones run on the slant, as drawn. → Sus piedras van inclinadas, como en el dibujo.
Lay a few tiles out dry first and line the relief up from tile to tile. → Primero presente unos azulejos en seco y haga coincidir el relieve de uno a otro.
Turn every tile the same way. → Ponga todos los azulejos en el mismo sentido.
Outside corners: start each row with the maker’s corner piece, and turn every other one round so that no seam runs up the corner. → Esquinas exteriores: empiece cada hilada con la pieza de esquina del fabricante y gire una sí y una no, para que ninguna unión suba por la esquina.
Mitered corners: the two faces meet only where high points meet high points. → Esquinas a inglete: las dos caras solo coinciden donde un punto alto se junta con otro punto alto.
Cut one pair and hold it up before you cut the rest. → Corte un par y preséntelo antes de cortar los demás.
Inside corners: set the wall with the raised face first where you can choose, and scribe the tile that stops against it, or the low points stay open. → Esquinas interiores: si puede elegir, coloque primero la pared con relieve y recorte a la forma el azulejo que topa con ella; si no, los puntos bajos quedan abiertos.
Trim: ~ is @ high, and ~ is @ thick at its high points and @ at its low ones: * → Perfil: ~ tiene @ de alto, y ~ tiene @ de grueso en los puntos altos y @ en los bajos: *
the profile stands @ above the low points → el perfil sobresale @ de los puntos bajos
the profile is level with the low points → el perfil queda al ras de los puntos bajos
the profile stands @ above the low points, and the high points stand @ above the profile → el perfil sobresale @ de los puntos bajos, y los puntos altos sobresalen @ del perfil
the profile is level with the low points, and the high points stand @ above the profile → el perfil queda al ras de los puntos bajos, y los puntos altos sobresalen @ del perfil
Hold a cut piece in the profile before you order it. → Presente una pieza cortada en el perfil antes de pedirlo.
The shower glass lands on the raised face. → El vidrio de la ducha cae sobre el relieve.
The cover plate of * lands on the raised face. → La placa de * cae sobre el relieve.
The cover plates of * land on the raised face. → Las placas de * caen sobre el relieve.
The shower glass and the cover plate of * land on the raised face. → El vidrio de la ducha y la placa de * caen sobre el relieve.
The shower glass and the cover plates of * land on the raised face. → El vidrio de la ducha y las placas de * caen sobre el relieve.
Settle before setting whether flat tile goes there or the relief is ground down. → Antes de colocar, decida si ahí va azulejo liso o si se rebaja el relieve.
The stones stand out by different amounts, so a straight edge over the face tells nothing: keep the rows level and the ends tight. → Las piedras sobresalen unas más que otras, así que una regla sobre la cara no dice nada: mantenga las hiladas a nivel y los extremos bien juntos.
Judge how even the tile lies at the edges, and high point against high point, not across the relief. → Revise si el azulejo está parejo en las orillas y de punto alto a punto alto, no a través del relieve.
Set tight together, without grout. → Colocar a hueso, sin lechada.
Take off mortar that comes through the joints before it dries. → Quite el mortero que salga por las uniones antes de que seque.
Grout stays in the relief: try it on a spare tile, grout small areas and wash at once with a brush. → La lechada se queda en el relieve: pruébela en un azulejo de sobra, aplíquela por áreas pequeñas y lave enseguida con cepillo.
A grout release goes on before; that of Custom has to cover the whole face and dry at least 30 minutes, and can discolor some light tile and stone. → Antes se aplica un protector contra la lechada (grout release); el de Custom tiene que cubrir toda la cara y secar al menos 30 minutos, y puede manchar algunos azulejos y piedras claros.
Allow more time and more spare tile than for flat tile. → Cuente con más tiempo y más azulejo de sobra que con azulejo liso.
The buying list counts #% waste. → La lista de compras cuenta #% de desperdicio.
Our own judgment, except where a source is named. → Es criterio nuestro, salvo donde se nombra una fuente.
The instructions of the tile’s maker come first. → Las instrucciones del fabricante del azulejo van primero.
none, set tight → ninguna, a hueso
~ has a face that is @ deep. → La cara de ~ tiene un relieve de @.
Underfoot it is rough to stand on, and holds water: choose a flat tile here, unless its maker lists this one for it. → En el piso es áspero al pisar y retiene agua: elija aquí un azulejo liso, salvo que su fabricante indique este para ese uso.
Underfoot it is rough to stand on and to clean: choose a flat tile here, unless its maker lists this one for it. → En el piso es áspero al pisar y difícil de limpiar: elija aquí un azulejo liso, salvo que su fabricante indique este para ese uso.
Lying flat it holds water: choose a flat tile here, unless its maker lists this one for it. → Acostado retiene agua: elija aquí un azulejo liso, salvo que su fabricante indique este para ese uso.
~ is set to be mitered at *, and its face is not flat: the two faces meet only where high points meet high points. → ~ está puesto para cortarse a inglete en *, y su cara no es lisa: las dos caras solo coinciden donde un punto alto se junta con otro punto alto.
Use its maker’s corner pieces, or let one tile run past the other. → Use las piezas de esquina de su fabricante, o deje que un azulejo pase por delante del otro.
Use its maker’s corner pieces or an edge profile, or let one tile run past the other. → Use las piezas de esquina de su fabricante o un perfil, o deje que un azulejo pase por delante del otro.
Decorated tile, made beforehand → Azulejo decorado, hecho de antemano
Begin the decorated tile by *. → Empiece el azulejo decorado a más tardar el *.
Begin the decorated tile at least # days before Day 1. → Empiece el azulejo decorado al menos # días antes del Día 1.
Begin the decorated tile at least 1 day before Day 1. → Empiece el azulejo decorado al menos 1 día antes del Día 1.
By * → A más tardar el *
At least # days before Day 1 → Al menos # días antes del Día 1
At least 1 day before Day 1 → Al menos 1 día antes del Día 1
Before work on * → Antes del trabajo del *
Begin → Empezar
It takes → Tarda
To be ready → Debe estar listo
Not known yet → Aún no se sabe
~, # tiles → ~, # azulejos
# days by hand, then # days in the kiln, day and night → # días a mano, luego # días en el horno, de día y de noche
1 day by hand, then # days in the kiln, day and night → 1 día a mano, luego # días en el horno, de día y de noche
# days by hand, then 1 day in the kiln, day and night → # días a mano, luego 1 día en el horno, de día y de noche
1 day by hand, then 1 day in the kiln, day and night → 1 día a mano, luego 1 día en el horno, de día y de noche
# days by hand, then # days at the shop → # días a mano, luego # días en el taller
1 day by hand, then # days at the shop → 1 día a mano, luego # días en el taller
# days by hand → # días a mano
1 day by hand → 1 día a mano
# days in the kiln, day and night → # días en el horno, de día y de noche
# days at the shop → # días en el taller
1 day at the shop → 1 día en el taller
Made before the tile on site is set. → Se hace antes de colocar el azulejo en la obra.
Whoever paints is taken to have time for it beside the work on site. → Se cuenta con que quien pinta tiene tiempo para ello además del trabajo en la obra.
Have the blanks and the colors there when it begins. → Tenga ahí las piezas en blanco y los colores cuando empiece.
# finished tiles → # azulejos terminados
1 finished tile → 1 azulejo terminado
# tiles, # of them finished → # azulejos, # de ellos terminados
Leave more time: a test that fails is made again. → Deje más tiempo: una prueba que sale mal se repite.
~, before the tile can be made in time: *. → ~, antes de poder hacer el azulejo a tiempo: *.
`;
