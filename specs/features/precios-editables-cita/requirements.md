# Precios editables al crear citas

## Requisitos aprobados

| ID | Criterio de aceptación | Reglas |
|---|---|---|
| PEC-01 | En «Servicios incluidos», todo servicio nuevo salvo Corte de uñas muestra un campo para el precio final, incluso cuando su tarifa cotizada es fija. | RN-12, RN-44 |
| PEC-02 | Las tarifas con rango siguen aceptando solo importes dentro del rango cotizado. Las tarifas fijas distintas de Corte de uñas aceptan otro importe no negativo con hasta dos decimales. | RN-12, RN-44 |
| PEC-03 | Corte de uñas conserva el precio fijo cotizado y no muestra campo editable. El servidor rechaza un precio distinto. | RN-12, RN-44 |
| PEC-04 | El importe elegido se guarda en el item y en el total de la cita; no cambia la tarifa del catálogo ni el precio de citas existentes. | RN-12, RN-19, RN-44 |

## Alcance y contexto

Aplica a la creación de citas internas. La aclaración del usuario pidió habilitar únicamente el campo de precio que faltaba en algunos servicios, manteniendo los rangos existentes. `Pandas11.sql` ya permite un precio no negativo de dos decimales en `appointment_items`; no requiere cambio de esquema. El esquema remoto no se verificó y no se modificó.
