"""Descarga y descompresión reproducible de las fuentes del catálogo.

Uso:
    uv run radar-descargar            # paquete base
    uv run radar-descargar --todo     # todo el catálogo
    uv run radar-descargar pymp_07_2021 industria_2024
    uv run radar-descargar --lista
"""

from __future__ import annotations

import argparse
import os
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path

import requests

from .config import CRUDOS, asegurar_carpetas
from .fuentes import FUENTES, Fuente, fuentes_base

AGENTE = "radar-madera/0.1 (proyecto de datos abiertos)"


def carpeta_de(fuente_id: str) -> Path:
    return CRUDOS / fuente_id


def _nombre_archivo(fuente: Fuente) -> str:
    return fuente.url.rstrip("/").split("/")[-1]


def descargar(fuente: Fuente, forzar: bool = False) -> Path:
    """Descarga el archivo de una fuente a data/raw/<id>/ y lo descomprime."""
    destino = carpeta_de(fuente.id)
    destino.mkdir(parents=True, exist_ok=True)
    archivo = destino / _nombre_archivo(fuente)
    if archivo.exists() and not forzar:
        print(f"  ya existe: {archivo.relative_to(CRUDOS.parent.parent)}")
    else:
        parcial = archivo.with_suffix(archivo.suffix + ".parcial")
        with requests.get(fuente.url, stream=True, timeout=120, headers={"User-Agent": AGENTE}) as r:
            r.raise_for_status()
            total = int(r.headers.get("content-length") or 0)
            leido = 0
            with open(parcial, "wb") as f:
                for trozo in r.iter_content(chunk_size=1 << 20):
                    f.write(trozo)
                    leido += len(trozo)
                    if total:
                        print(f"\r  {fuente.id}: {leido / 1e6:6.1f} / {total / 1e6:6.1f} MB", end="")
            print()
        parcial.replace(archivo)
    _descomprimir(archivo)
    return destino


def _descomprimir(archivo: Path) -> None:
    sufijo = archivo.suffix.lower()
    marca = archivo.with_suffix(archivo.suffix + ".extraido")
    if sufijo not in {".zip", ".rar"} or marca.exists():
        return
    if sufijo == ".zip":
        with zipfile.ZipFile(archivo) as z:
            z.extractall(archivo.parent)
    else:
        # bsdtar (incluido en Windows 10+ y en la mayoría de Linux/macOS) lee .rar.
        # En Windows se prefiere el tar.exe del sistema: el GNU tar de Git Bash no lee .rar.
        sistema = Path(os.environ.get("SystemRoot", r"C:\Windows")) / "System32" / "tar.exe"
        tar = str(sistema) if sistema.exists() else shutil.which("bsdtar") or shutil.which("tar")
        if tar is None:
            raise RuntimeError("Se necesita 'tar' (bsdtar) para extraer archivos .rar")
        subprocess.run([tar, "-xf", archivo.name], cwd=archivo.parent, check=True)
    marca.touch()


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description="Descarga las fuentes de datos del Radar")
    p.add_argument("ids", nargs="*", help="ids del catálogo (por defecto, el paquete base)")
    p.add_argument("--todo", action="store_true", help="descargar todo el catálogo")
    p.add_argument("--lista", action="store_true", help="mostrar el catálogo y salir")
    p.add_argument("--forzar", action="store_true", help="volver a descargar aunque exista")
    a = p.parse_args(argv)
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")

    if a.lista:
        for f in FUENTES.values():
            marca = "base" if f.base else "    "
            tam = f"{f.tamano_mb:>5.0f} MB" if f.tamano_mb else "        "
            print(f"{marca}  {tam}  {f.id:<38} {f.descripcion}")
        return 0

    asegurar_carpetas()
    if a.todo:
        elegidas = list(FUENTES.values())
    elif a.ids:
        faltan = [i for i in a.ids if i not in FUENTES]
        if faltan:
            print(f"ids desconocidos: {', '.join(faltan)}", file=sys.stderr)
            return 2
        elegidas = [FUENTES[i] for i in a.ids]
    else:
        elegidas = fuentes_base()

    errores = 0
    for f in elegidas:
        print(f"- {f.id} ({f.proveedor})")
        try:
            descargar(f, forzar=a.forzar)
        except Exception as e:  # noqa: BLE001 - una fuente caída no debe detener las demás
            errores += 1
            print(f"  ERROR: {e}", file=sys.stderr)
    return 1 if errores else 0


if __name__ == "__main__":
    raise SystemExit(main())
