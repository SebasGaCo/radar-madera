# Metodología — versión 0

## 1. Qué madera se cuenta

**Plantaciones de pequeños y medianos propietarios (PYMP) del Maule, INFOR 2022.**

- 32.020 polígonos y 220.341 ha.
- 173.901 ha son de *Pinus radiata* y 43.557 ha de *Eucalyptus globulus*.
- Cada polígono trae la especie y un **tramo de 4 años de plantación**, por ejemplo "2003 - 2006".

Es la oferta que una pyme aserradera puede comprar. Las plantaciones de las grandes empresas, con unas 207 mil ha de pino en el Maule según INFOR, abastecen sobre todo a sus propias plantas y **no se incluyen**.

## 2. Cuándo se cosecha cada plantación

- El año de plantación se supone uniforme dentro del tramo de 4 años.
- La edad de cosecha se supone uniforme dentro del rango de INFOR (Informe Técnico 261, Cuadro 27):

  | Especie | Edad de cosecha |
  |---|---|
  | Pino (manejo aserrable) | 20 a 24 años |
  | *E. globulus* | 12 a 18 años |
  | *E. nitens* | 13 a 18 años |

- La combinación de ambos da la **probabilidad de cosecha de cada polígono en cada año**.
- Lo que ya debió cosecharse antes de 2027 y sigue en pie se reparte en los primeros 5 años del horizonte.

## 3. Cuánto volumen

- Volumen a la cosecha = IMA × edad de referencia del esquema (INFOR, Cuadro 21, escenario actual). El IMA es el incremento medio anual, en m³/ha/año.
- Se usa el promedio de los **sitios 2 y 3**, un supuesto intermedio para terceros.
- Cada comuna se asigna a una **zona de crecimiento** de INFOR (`data/reference/zonas_crecimiento_maule.csv`).
- Las plantaciones anteriores a 1996 reciben el castigo de 10% que aplica INFOR.
- Valores para pino de 22 años:

  | Zona | m³/ha |
  |---|---|
  | 1, secano interior | 330 |
  | 2, secano costero | 396 |
  | 4, precordillera | 407 |

- **Fracción aserrable del pino: 60%.** A nivel nacional, INFOR proyecta 68% entre podado y aserrable. Se usa un valor menor porque los terceros manejan menos. El eucalipto se considera pulpable.

## 4. Qué se descuenta

La capa PYMP es de 2022 y no siempre se actualiza cuando un rodal se cosecha. Se descuentan dos cosas:

- **Hansen Global Forest Change v1.12**, año de pérdida de cobertura a 30 m. Una pérdida cuenta si ocurre:
  - después de 2022, o
  - en cualquier año en que el rodal ya tenía 8 o más años, lo que indica que fue cosechado o quemado sin que la capa lo reflejara.

  Los primeros 3 años después de plantar se ignoran, porque corresponden a la preparación del sitio. Se descuentan unas 23 mil ha.
- **Incendios de magnitud de CONAF**, temporadas 2022-23 a 2024-25: unas 3.100 ha.

## 5. Aserraderos y demanda

- Se usa el mapa industrial de INFOR 2025, con los aserraderos de O'Higgins, Maule y Ñuble dentro de una caja que cubre el Maule con margen. Son 141 aserraderos, de los cuales 106 están en el Maule.
- **Capacidad:** punto medio del rango de producción publicado por INFOR (`rango_pro`), en m³ de madera aserrada al año.
- **Demanda de trozas:** capacidad × 2,0. Ese coeficiente se obtiene del consumo de trozas del aserrío frente a su producción, según INFOR.

## 6. Tiempos de viaje y competencia

- Se usan los caminos de OpenStreetMap dentro de la caja del Maule.
- Velocidades de camión cargado por tipo de camino, todas supuestas: 80 km/h en autopista, 60 en ruta primaria, 40 en terciaria, 15 en camino forestal (`track`).
- Para llegar desde la plantación al camino más cercano se supone una línea recta a 10 km/h.
- La oferta se agrega en celdas de 1 km². Para cada aserradero se calcula el tiempo hasta cada celda con Dijkstra.
- **Accesible:** toda la oferta aserrable dentro del umbral de 60, 90, 120 o 150 minutos. El modelo supone que todos los aserraderos compran dentro del mismo umbral: al ampliarlo aparece más madera, pero también más competencia, y a 150 minutos casi todo el Maule compite por la misma oferta. La red vial está recortada al recuadro del Maule, así que a 150 minutos se subestima la madera de regiones vecinas para los aserraderos cercanos al borde.
- **Le corresponde:** cada celda se reparte entre los aserraderos que la alcanzan, en proporción a su demanda. Es una medida de presión competitiva, no una predicción de compras.

## 7. Validación

| Control | Radar v0 | Referencia |
|---|---|---|
| Pino PYMP en la capa | 173.901 ha | INFOR 261: 126.104 ha de pino de medianos y pequeños propietarios en el Maule (dic. 2020, otra definición de propietario) |
| Estructura de edades del pino | Máximo en edades 2 a 5 (plantaciones 2015-2018) | INFOR 261: máximo regional en edades 2 a 4 |
| Oferta total de terceros, régimen | 2,4 a 3,0 M m³/año | Macrozona Maule + Ñuble ≈ 27% de unos 24,5 M m³ de pino nacional ≈ 6,6 M m³. Las PYMP son cerca de la mitad de la superficie del Maule |

Los números de la oferta se actualizan con cada corrida en `web/public/datos/resumen.json`.

### Primeros resultados (corrida del 14-12-2026)

**Oferta de terceros en la región:**

- **Total:** unos 4,5 M m³/año en 2027–2031 y 2,4 a 3,0 M m³/año en 2032–2036.
- **Aserrable:** unos 2,3 M m³/año y luego 1,3 a 1,7 M m³/año.
- **Por qué baja:** el primer período incluye las plantaciones de 2003–2010, el último gran pulso antes del bache de plantación de 2011–2014.

**Cobertura de la demanda a 90 minutos** (aserraderos del Maule):

- La mediana es **94%**.
- Los más ajustados están en **Constitución**, con alrededor de 23%. Allí se concentran decenas de plantas y la madera de terceros cercana se reparte entre todas.
- Los más holgados están en el secano costero norte: Curepto, Licantén y Hualañé.

**Red vial:** 1,6 millones de nodos de OpenStreetMap. Solo 7 de 6.579 celdas con plantaciones quedan a más de 2 horas de todo aserradero.

## 8. Limitaciones conocidas y próximos pasos

1. **Edad por tramos de 4 años.** La versión 1 refinará el año de plantación con series de Landsat (LandTrendr), MapBiomas Chile y el mapa de Du et al. 2022.
   - MapBiomas por píxel requiere una cuenta de Google Earth Engine.
2. **La zona de crecimiento se asigna por comuna**, no con la capa real de INFOR, que solo está publicada como figura.
3. **No hay raleos ni distinción podado / aserrable** por rodal.
4. **Las plantaciones de empresas no se incluyen.** Una versión posterior puede agregarlas con el catastro CONAF menos PYMP como "oferta no disponible pero competidora".
5. **La capacidad de los aserraderos es un rango**, no su consumo real.
6. **Las velocidades de camión son supuestos.** Conviene calibrarlas con tiempos reales de transportistas del Maule.
