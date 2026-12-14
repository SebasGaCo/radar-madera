# Tablas de referencia

Datos pequeños que el modelo necesita y que no se descargan de un servicio. Van versionados en el repositorio.

## `infor_ima_cuadro21.csv`

Incremento medio anual en volumen (m³/ha/año) por esquema de manejo, zona de crecimiento y clase de sitio, en el escenario climático actual.

- **Fuente:** INFOR (2022), *Disponibilidad de madera en plantaciones de pino radiata y eucaliptos, regiones de Valparaíso a Los Lagos, período 2021–2051*. Informe Técnico N° 261, Cuadro N° 21. <https://doi.org/10.52904/20.500.12220/32647>
- **Cómo se obtuvo:** el texto del PDF se extrajo con `pypdf` y los 252 valores se reordenaron en 9 esquemas × 7 zonas × 4 sitios. Se verificó que la zona 5 (arenales) tenga siempre los menores valores de pino, como describe el informe.
- **Esquemas:**
  - 1 y 2: pino pulpable (20 y 22 años).
  - 3 y 4: pino aserrable (22 y 24 años).
  - 5 y 6: pino podado (24 años).
  - 9: *E. globulus* (12 años).
  - 10: *E. nitens* (14 años).
  - 11: aparece sin etiqueta en el PDF.
- **Volumen a la cosecha:** IMA × edad de referencia del esquema. No incluye raleos.

## `zonas_crecimiento_maule.csv`

Asignación de cada comuna del Maule a una zona de crecimiento de pino del Modelo Nacional de Simulación, según la descripción de la Figura N° 11 del mismo informe:

- **Zona 1:** secano costero de O'Higgins y secano interior del Maule.
- **Zona 2:** secano costero del Maule.
- **Zona 4:** precordillera del Maule, Biobío y La Araucanía.

Es una **aproximación por comuna** de la versión 0. El informe publica las zonas solo como figura, no como capa. Las comunas de valle, con pocas plantaciones, se asignan a la zona 1.
