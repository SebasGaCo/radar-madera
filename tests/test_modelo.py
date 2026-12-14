import numpy as np
import pytest

from radar_madera import supuestos as S
from radar_madera.oferta import probabilidad_cosecha
from radar_madera.pipeline import asignar_oferta


def test_probabilidad_suma_uno_dentro_del_horizonte():
    anos = np.arange(2027, 2060)
    p = probabilidad_cosecha(2007, 2010, 20, 24, anos, reparto_atrasado=3)
    assert p.sum() == pytest.approx(1.0)
    # Plantado 2007-2010 y cosechado a 20-24 años: entre 2027 y 2034.
    assert anos[p > 0].min() == 2027 and anos[p > 0].max() == 2034


def test_atrasado_se_reparte_en_primeros_anos():
    anos = np.arange(2027, 2037)
    p = probabilidad_cosecha(1995, 1998, 20, 24, anos, reparto_atrasado=3)
    assert p[:3] == pytest.approx([1 / 3] * 3)
    assert p[3:].sum() == 0


def test_masa_futura_fuera_del_horizonte_se_descarta():
    anos = np.arange(2027, 2037)
    p = probabilidad_cosecha(2019, 2022, 20, 24, anos, reparto_atrasado=3)
    assert p.sum() == 0


def test_capacidad_desde_rango():
    assert S.capacidad_m3("1.001 - 3.000") == pytest.approx(2000.5)
    assert S.capacidad_m3("<= 1.000") == 500
    assert S.capacidad_m3("> 300.000") == pytest.approx(350000)
    assert np.isnan(S.capacidad_m3(None))


def test_rango_ano_plantacion():
    assert S.rango_ano_plantacion("2003 - 2006") == (2003, 2006)
    assert S.rango_ano_plantacion("") is None


def test_volumen_pino_zona_costera_mayor_que_interior():
    # INFOR: el secano costero (zona 2) rinde más que el secano interior (zona 1).
    assert S.volumen_cosecha_ha("Pinus radiata", 2, 2005) > S.volumen_cosecha_ha("Pinus radiata", 1, 2005)


def test_castigo_plantaciones_antiguas():
    nuevo = S.volumen_cosecha_ha("Pinus radiata", 2, 2000)
    viejo = S.volumen_cosecha_ha("Pinus radiata", 2, 1990)
    assert viejo == pytest.approx(nuevo * S.FACTOR_CASTIGO)


def test_asignacion_conserva_volumen_y_reparte_por_demanda():
    alcance = np.array([[True, True], [False, True]])
    demanda = np.array([1.0, 3.0])
    oferta = np.array([[100.0], [200.0]])
    accesible, asignada = asignar_oferta(alcance, demanda, oferta)
    assert accesible[:, 0].tolist() == [300.0, 200.0]
    # Celda 0 solo la alcanza el aserradero 0; la celda 1 se reparte 1:3.
    assert asignada[:, 0].tolist() == pytest.approx([150.0, 150.0])
    assert asignada.sum() == pytest.approx(oferta.sum())
