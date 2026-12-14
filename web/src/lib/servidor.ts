// Datos para las páginas estáticas: se leen al compilar desde la versión compacta del modelo.
import aserraderosJSON from "../../public/datos/aserraderos.json";
import resumenJSON from "../../public/datos/resumen.json";
import type { Aserradero, Resumen } from "./datos";

export const aserraderos = aserraderosJSON as Aserradero[];
export const resumen = resumenJSON as Resumen;
