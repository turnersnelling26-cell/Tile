// The phrase book of the installer's sheets, for the tile maps of composed walls: see phrases.ts for the signs. The sentences are our own; no native tile setter has read them yet.
const both = ['', 's'], s = (n: string) => n ? 's' : '';
/** How the rows are counted: said of rows and of columns, which run up. */
const COUNTED = [['Row', 'row', 'Fila', 'fila'], ['Column', 'column', 'Columna', 'columna']].map(([R, r, F, f]) => `${R} # → ${F} #
${R} 1 is the one at the red line: it holds the tile outlined in red, which is laid first. → La ${f} 1 es la que está en la línea roja: tiene el azulejo de contorno rojo, que se pone primero.
${R} 1 holds the tile outlined in red, which is laid first. → La ${f} 1 tiene el azulejo de contorno rojo, que se pone primero.
A ${r} here is a leg of the herringbone: tiles side by side that lean the same way. → Aquí una ${f} es un brazo de la espiga: azulejos uno al lado del otro inclinados hacia el mismo lado.
The ${r}s run at a slant, as the pattern does. → Las ${f}s van inclinadas, como el patrón.
Every fifth tile of a ${r} has its number under the letter. → Uno de cada cinco azulejos de una ${f} lleva su número debajo de la letra.
Every tenth tile of a ${r} has a thick edge. → Uno de cada diez azulejos de una ${f} tiene el borde grueso.
Under each letter is the number of the ${r}, then the number of the tile in it. → Debajo de cada letra está el número de la ${f} y después el número del azulejo en ella.
A small number with an arrow beside the number of a ${r} says which tile it begins with there. → Un número pequeño con flecha junto al número de una ${f} dice con qué azulejo empieza ahí.
The smallest slivers have no letter: count them by the ${r}s in words. → Las tiras más pequeñas no llevan letra: cuéntelas en las ${f}s escritas.
#. *: every ${r} in words → #. *: cada ${f} por escrito`).join('\n');
const SHEETS = both.map(a => `On # sheet${a}, 1 chip is cut out and exchanged; do it on the bench, before the sheet goes up. → En # hoja${s(a)} se corta y se cambia 1 pieza; hágalo en el banco, antes de poner la hoja.
On # sheet${a}, # chips are cut out and exchanged; do it on the bench, before the sheet goes up. → En # hoja${s(a)} se cortan y se cambian # piezas; hágalo en el banco, antes de poner la hoja.
Of # sheet${a}, 1 stays as it comes, in one color. → De # hoja${s(a)}, 1 queda como viene, de un solo color.
Of # sheet${a}, # stay as they come, in one color. → De # hoja${s(a)}, # quedan como vienen, de un solo color.
The places of # sheet${a} have too many colors for that: set their # chip${a} one by one, or put them together on mesh first. → En el lugar de # hoja${s(a)} hay demasiados colores para eso: ponga ${a ? 'sus # piezas' : 'su # pieza'} una por una, o ármelas antes sobre malla.
The places of # sheet${a} have too many colors for that: set their # chips one by one, or put them together on mesh first. → En el lugar de # hoja${s(a)} hay demasiados colores para eso: ponga sus # piezas una por una, o ármelas antes sobre malla.`).join('\n');
export const PHRASES_MAP = String.raw`
#. *: tile map → #. *: mapa de azulejos
#. *: tile map, part # → #. *: mapa de azulejos, parte #
*, map part # → *, parte # del mapa
Letter → Letra
Color → Color
Here → Aquí
On all maps → En todos los mapas
Which color goes where, tile by tile, is on the page “#. *: tile map”. → Qué color va en cada lugar, azulejo por azulejo, está en la página “#. *: mapa de azulejos”.
It comes after the sheets of all surfaces. → Viene después de las hojas de todas las superficies.
This map belongs to the sheet “#. *”, which has the sizes, the cuts and the setting out. → Este mapa es de la hoja “#. *”, que tiene las medidas, los cortes y el trazado.
At the right of a row is how far up its bottom edge is, in inches, measured from *, as on its sheet. → A la derecha de una fila está la altura de su borde inferior, en pulgadas, medida desde *, como en su hoja.
At the right of a row is how far up its bottom edge is, in millimetres, measured from *, as on its sheet. → A la derecha de una fila está la altura de su borde inferior, en milímetros, medida desde *, como en su hoja.
the bottom edge of this surface before tile → el borde inferior de esta superficie sin azulejo
corner #, the lowest point of this surface before tile → la esquina #, el punto más bajo de esta superficie sin azulejo
The rows lie close, so only row 1 and every fifth row have it, and their number at the left. → Las filas están muy juntas, así que solo la llevan la fila 1 y una de cada cinco filas, igual que su número a la izquierda.
A row without this measure is cut at the bottom of the surface, or its tiles do not stand on one height. → Una fila sin esta medida está cortada al pie de la superficie, o sus azulejos no están a una misma altura.
The purple line is the level line of the room, @ up from *: mark it first, and check the rows from it. → La línea morada es la línea de nivel del cuarto, a @ de altura desde *: márquela primero y compruebe las filas desde ella.
The red numbers at the top are how far the upright red line is from the left end and from the right end of this surface, in inches. → Los números rojos de arriba dicen a qué distancia está la línea roja vertical del extremo izquierdo y del extremo derecho de esta superficie, en pulgadas.
The red numbers at the top are how far the upright red line is from the left end and from the right end of this surface, in millimetres. → Los números rojos de arriba dicen a qué distancia está la línea roja vertical del extremo izquierdo y del extremo derecho de esta superficie, en milímetros.
# level → # nivel
${COUNTED}
The rows above are 2, 3 and on; those below are −1, −2 and on. → Las filas de arriba son 2, 3 y así sucesivamente; las de abajo son −1, −2 y así sucesivamente.
The columns to the right are 2, 3 and on; those to the left are −1, −2 and on. → Las columnas de la derecha son 2, 3 y así sucesivamente; las de la izquierda son −1, −2 y así sucesivamente.
Count the tiles of a row from its first piece on the left; a cut piece counts too. → Cuente los azulejos de una fila desde la primera pieza de la izquierda; una pieza cortada también cuenta.
Count the tiles of a column from its lowest piece up; a cut piece counts too. → Cuente los azulejos de una columna desde la pieza más baja hacia arriba; una pieza cortada también cuenta.
The arrow points to the side of the tile that is on top when it lies unturned. → La flecha señala el lado del azulejo que queda arriba cuando está sin girar.
The arrow points to the side of the tile that is on top in the small drawing beside its letter. → La flecha señala el lado del azulejo que está arriba en el dibujo pequeño junto a su letra.
Colors are paler than the tile, so that the letters read. → Los colores son más claros que el azulejo, para que se lean las letras.
This mosaic comes on sheets of one color, so the sheets do not make this picture by themselves: chips have to be taken out and others put in by hand. → Este mosaico viene en hojas de un solo color, así que las hojas no forman este dibujo por sí solas: hay que quitar piezas y poner otras a mano.
${SHEETS}
Keep the chips you take out and the ones trimmed off at the edges: the buying list counts on them. → Guarde las piezas que quite y las que recorte en los bordes: la lista de compra cuenta con ellas.
Thick black lines: the sheets. → Líneas negras gruesas: las hojas.
The letters would be too small on one page, so the map is in # parts. → En una sola página las letras serían demasiado pequeñas, así que el mapa está en # partes.
| is where the red line crosses: begin there. → | es donde cruza la línea roja: empiece ahí.
| is where the red line crosses: begin there. … is an opening or other tile. → | es donde cruza la línea roja: empiece ahí. … es una abertura u otro azulejo.
… is an opening or other tile. → … es una abertura u otro azulejo.
From left to right. → De izquierda a derecha.
From the bottom up. → De abajo hacia arriba.
3A is three tiles of A in a row. → 3A son tres azulejos de A seguidos.
`;
