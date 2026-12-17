# Metodología — versión 0

Cada dato indica de dónde sale. Lo que no viene de una fuente oficial está marcado como **supuesto propio** y reunido en la sección 7.

Fuente principal: INFOR (2022). *Disponibilidad de madera en plantaciones de pino radiata y eucaliptos, regiones de Valparaíso a Los Lagos, período 2021–2051*. Informe Técnico N° 261. <https://doi.org/10.52904/20.500.12220/32647>. En adelante, **IT 261**. Su base es la cobertura de plantaciones a diciembre de 2020.

## 1. Qué madera se cuenta

**Plantaciones de pequeños y medianos propietarios (PYMP) del Maule, actualización 2022.** Capa publicada por INFOR en la IDE del Ministerio de Agricultura (`pymp_07_2022`).

- 32.020 polígonos y 220.341 ha.
- 173.901 ha son de *Pinus radiata* y 43.557 ha de *Eucalyptus globulus*.
- Cada polígono trae la especie y un **tramo de 4 años de plantación**, por ejemplo "2003 - 2006".

Las plantaciones de empresas forestales **no se incluyen**. Según el IT 261 (Cuadro N° 3), en el Maule las grandes empresas tienen 206.835 ha de pino y las empresas medianas 23.298 ha, de un total regional de 356.237 ha.

## 2. Cuándo se cosecha cada plantación

- El año de plantación se reparte en partes iguales dentro del tramo de 4 años de la capa.
- La edad de cosecha se reparte en partes iguales dentro del rango del IT 261 (Cuadro N° 27). INFOR no la distingue por tipo de propietario "debido a la similitud de los valores de cosecha" (sección 4.8).

  | Especie | Edad de cosecha |
  |---|---|
  | Pino (manejo aserrable) | 20 a 24 años |
  | *E. globulus* | 12 a 18 años |
  | *E. nitens* | 13 a 18 años |

- La combinación de ambos da la **probabilidad de cosecha de cada polígono en cada año**.
- Lo que ya debió cosecharse antes de 2027 y sigue en pie se reparte en los primeros 5 años del horizonte. INFOR hace la cosecha de rodales antiguos en los 10 primeros períodos de planificación (IT 261, sección 4.8); el plazo de 5 años es un supuesto propio.

## 3. Cuánto volumen

- Volumen a la cosecha = incremento medio anual (IMA) × edad de referencia del esquema, por zona de crecimiento y clase de sitio (IT 261, Cuadro N° 21, escenario actual).
- Para el pino se usa el esquema aserrable de 22 años (esquema 3).
- **Clase de sitio:** INFOR usa 4 clases por zona, pero no publica cuál tiene cada plantación. Se usa el promedio de las clases 2 y 3 (supuesto propio).
- **Zona de crecimiento:** la del lugar donde está cada rodal, según la capa de zonas de crecimiento de pino del Modelo Nacional de Simulación (MNS, Universidad de Concepción, versión de octubre de 2025, <https://mnssimulacion.cl/sobre-el-mns/>). Es la zonificación que usa el IT 261 (sección 3.1 y Figura N° 11).
  - En el Maule, el pino de terceros queda en la zona 1, secano interior (112.097 ha); la zona 2, secano costero, una franja angosta junto al mar (33.982 ha); y la zona 4, precordillera (27.822 ha).
  - El MNS tiene más zonas que las que el IT 261 proyecta en el Cuadro 21. Según el informe (p. 36-37), las plantaciones de esas zonas "son asimiladas a las zonas vecinas, analizando caso a caso, de acuerdo a su localización específica y proximidad". El radar les asigna la zona con rendimiento más cercana: la zona III del valle de Parral y el sector sin zona de la cordillera y el valle de Curicó, 5.461 ha de pino en total.
- Las plantaciones anteriores a 1996 tienen un rendimiento 10 % menor, igual que en el IT 261 (sección 4.7, "en todos los propietarios").
- Con esos supuestos, un pino de 22 años da:

  | Zona | m³/ha |
  |---|---|
  | 1, secano interior | 330 |
  | 2, secano costero | 396 |
  | 4, precordillera | 407 |

- **Fracción aserrable del pino: 61,7 %.** Es la parte de trozo aserrable y podado en la disponibilidad proyectada para medianos y pequeños propietarios del país (IT 261, Apéndice 5, escenario Base 2022, en m³ssc):
  - medianos: podado 41.160, aserrable 1.303.218, pulpable 854.851;
  - pequeños: podado 22.669, aserrable 2.129.461, pulpable 1.313.899;
  - (41.160 + 1.303.218 + 22.669 + 2.129.461) / 5.665.258 = 61,7 %.

  INFOR no publica esta cifra por región, así que se aplica el valor nacional al Maule. El IT 261 (p. 42) señala que los raleos y podas han disminuido "principalmente en el segmento de pequeños y medianos propietarios".
- **Eucalipto:** se cuenta como pulpable. Según el IT 261 (sección 3.2.2), "el objetivo pulpable sigue siendo el principal destino de estas plantaciones".

## 4. Qué se descuenta

La capa PYMP es de 2022 y no siempre refleja un rodal cosechado o quemado. Se descuentan dos cosas:

- **Hansen Global Forest Change v1.12** (Universidad de Maryland, pérdidas 2001–2024), año de pérdida de cobertura arbórea a 30 m. Una pérdida cuenta si ocurre:
  - después de 2022, o
  - en un año en que el rodal ya tenía 8 o más años.

  Se ignoran los primeros 3 años después de plantar, que corresponden a la preparación del sitio. Estos umbrales son supuestos propios. Se descuentan 22.951 ha.
- **Incendios de magnitud de CONAF**, temporadas 2022-23 a 2024-25: 3.107 ha.

## 5. Aserraderos y demanda

- Mapa industrial de INFOR 2025 (`industria_forestal_2025`, IDE Minagri): aserraderos de O'Higgins, Maule y Ñuble dentro de una caja que cubre el Maule con margen. Son 141 aserraderos, de los cuales 106 están en el Maule.
- **Capacidad:** punto medio del rango de producción anual de cada aserradero, en m³ de madera aserrada al año.
  - El rango sale de Bañados, J. C. y Pardo, E. (2026), *Directorio de la Industria Forestal Chilena 2026*, INFOR, basado en el catastro del primer cuatrimestre de 2026. Se cruzó con la capa 2025 por nombre y ciudad, y en los casos dudosos por dirección y teléfono (`data/reference/infor_directorio_2026_aserraderos.csv`).
  - 123 de los 141 aserraderos aparecen en el directorio. Los 18 restantes conservan el rango de la capa 2025.
  - La ubicación sale de la capa 2025, porque el directorio trae direcciones pero no coordenadas. Los aserraderos nuevos del directorio que no están en la capa 2025 no se incluyen.
  - Los rangos abiertos no tienen punto medio: "<= 1.000" se cuenta como 500 y "> 300.000" como 350.000 (supuestos propios).
- **Demanda de trozos = capacidad × 1,94.** Es la relación entre el consumo de trozas del aserrío (13.638 miles de m³ssc) y la producción de madera aserrada (7.037 miles de m³) en 2024, según INFOR, *Estadísticas del sector forestal, Resumen de indicadores* (<https://wef.infor.cl/index.php/sector-forestal>). Ambas cifras son del mismo año y en m³ sin corteza, la misma unidad que la oferta del IT 261.

## 6. Tiempos de viaje y competencia

- Caminos de OpenStreetMap dentro de la caja del Maule.
- Velocidades de camión cargado por tipo de camino (supuestos propios): 80 km/h en autopista, 60 en ruta primaria, 40 en terciaria y 15 en camino forestal (`track`).
- Desde la plantación hasta el camino más cercano se supone una línea recta a 10 km/h.
- La oferta se agrega en celdas de 1 km². Para cada aserradero se calcula el tiempo hasta cada celda con Dijkstra.
- **Accesible:** toda la oferta aserrable dentro del umbral de 60, 90, 120 o 150 minutos. Todos los aserraderos compran dentro del mismo umbral, así que al ampliarlo aparece más madera y también más competencia. La red vial está recortada al recuadro del Maule, por lo que a 150 minutos se subestima la madera de regiones vecinas para los aserraderos cercanos al borde.
- **Le corresponde:** cada celda se reparte entre los aserraderos que la alcanzan, en proporción a su demanda. Es una medida de presión competitiva, no una predicción de compras.

## 7. Supuestos propios del modelo

Estos valores no vienen de una fuente oficial. Se eligieron para poder calcular y se pueden cambiar en `src/radar_madera/supuestos.py`:

1. Un solo esquema de manejo para todo el pino de terceros (aserrable de 22 años).
2. Clase de sitio: promedio de las clases 2 y 3.
3. Fracción aserrable nacional del segmento aplicada al Maule.
4. Madera atrasada repartida en 5 años.
5. Umbrales para leer la pérdida de bosque de Hansen (8 años y 3 años).
6. Capacidad de los rangos abiertos ("<= 1.000" y "> 300.000").
7. Velocidades de camión y tramo en línea recta a 10 km/h.
8. Todos los aserraderos compran dentro del mismo tiempo y la madera se reparte según su demanda.

## 8. Contraste con INFOR

| Control | Radar | INFOR |
|---|---|---|
| Pino de pequeños y medianos propietarios en el Maule | 173.901 ha (capa PYMP 2022) | 126.104 ha a diciembre de 2020: 49.520 ha de medianos y 76.584 ha de pequeños propietarios (IT 261, Cuadro N° 3) |
| Años con más plantación de pino | Tramo 2015–2018 de la capa PYMP | Edades 2, 3 y 4 años a diciembre de 2020, es decir, plantaciones de 2016 a 2018 (IT 261, Anexo, p. 105, todos los propietarios del Maule) |

Sobre la superficie: la capa 2022 incluye 28.666 ha de pino plantadas entre 2019 y 2022. Parte es posterior a la base del IT 261 (diciembre de 2020), y el propio informe indica que las plantaciones de pino de pequeños y medianos propietarios menores de 5 años no se detectan con imágenes satelitales y se suplen con registros de CONAF (p. 23). El resto de la diferencia, unas 19 mil ha, no está explicado en las fuentes revisadas.

Sobre las edades: las dos fuentes ubican el mayor pulso de plantación reciente en los mismos años, pero no son el mismo universo. El anexo del IT 261 incluye a todos los propietarios.

No se publica una proyección oficial de oferta solo para pequeños y medianos propietarios del Maule, así que la oferta del radar no tiene una cifra oficial directa con qué compararse.

### Resultados (corrida del 18-12-2026)

Los números se actualizan con cada corrida en `web/public/datos/resumen.json`.

**Oferta de terceros en la región:**

- **Total:** unos 4,5 M m³/año en 2027–2031 y 2,3 a 2,9 M m³/año en 2032–2036.
- **Aserrable:** unos 2,4 M m³/año y luego 1,3 a 1,6 M m³/año.
- **Por qué baja:** según la capa PYMP, se plantó más pino en 2003–2010 (56.042 ha) que en 2011–2014 (22.716 ha), y esas plantaciones llegan a la edad de cosecha en cada período.

**Cobertura de la demanda a 90 minutos** (aserraderos del Maule):

- La mediana es cercana al **100 %**: 40 aserraderos en déficit, 15 ajustados y 51 holgados.
- Los más ajustados están en **Constitución**, con alrededor de 24 %. Allí hay 28 aserraderos, incluida la planta Viñales de Maderas Arauco, y la madera de terceros cercana se reparte entre todos.
- Los más holgados están en el secano costero norte: Curepto, Licantén y Hualañé.

**Red vial:** 1,6 millones de nodos de OpenStreetMap. Solo 7 de 6.579 celdas con plantaciones quedan a más de 2 horas de todo aserradero.

## 9. Limitaciones conocidas y próximos pasos

1. **Edad por tramos de 4 años.** Podría afinarse el año de plantación con series de Landsat (LandTrendr), MapBiomas Chile y el mapa de Du et al. 2022.
   - MapBiomas por píxel requiere una cuenta de Google Earth Engine.
2. **La clase de sitio es la misma para todos los rodales.** Entre el mejor y el peor sitio de una zona el volumen cambia más del doble (Cuadro N° 21). Lo ideal es pedir a INFOR la distribución por clase de sitio.
3. **No hay raleos ni distinción podado / aserrable** por rodal.
4. **Las plantaciones de empresas no se incluyen.** INFOR publica su superficie por región (IT 261, Cuadro N° 3), pero no su ubicación ni cuánta madera compran sus aserraderos a terceros.
5. **La capacidad de los aserraderos es un rango**, no su consumo real. Los aserraderos nuevos del Directorio 2026 que no están en la capa 2025 no tienen coordenadas y no se incluyen.
6. **Solo se cuenta la madera del Maule.** Los 35 aserraderos de Ñuble (31) y O'Higgins (4) que alcanzan el Maule entran como competencia, entre ellos la planta Nueva Aldea de Arauco. Pero la capa de plantaciones usada es solo del Maule, así que el modelo no ve la madera que esos aserraderos tienen cerca en su propia región. Les asigna parte de la madera del Maule como si dependieran solo de ella, lo que puede exagerar la competencia en los bordes, sobre todo en el sur: Parral, Retiro, Longaví y Cauquenes. Se corregiría agregando las capas de pequeños y medianos propietarios de Ñuble y O'Higgins, que INFOR publica por región.
7. **Las velocidades de camión son supuestos.** Conviene calibrarlas con tiempos reales de transportistas del Maule.
