# Compras y costos de productos

Plan aprobado en conversación mediante «Si lo apruebo» el 2026-11-26.

- CMP-01 (RN-22, RN-23): registrar fecha y varios productos, cantidad entera positiva y costo unitario positivo en PEN. Un producto aparece una vez por compra. Stock y compra se confirman atómicamente.
- CMP-02 (RN-46): promedio simple de todos los costos unitarios registrados por producto, cada compra cuenta una vez sin ponderar por cantidad ni descontar ventas. Sugerir doble del promedio completo y redondear al final a dos decimales.
- CMP-03 (RN-46): precio vigente solo cambia por confirmación expresa con products.manage, validada en servidor. Conservar precios capturados en ventas.
- CMP-04 (RN-26): historial de compras con fecha, cantidades, costo y total. Sin inventar costos históricos ni contar ajustes, devoluciones o entradas sin costo en el promedio. Historial inmutable.
- CMP-05 (RN-23, RN-26): OWNER/ADMIN autorizados; STAFF/CLIENT/anon excluidos. UUID de solicitud preservado ante resultado incierto y rechazo de reutilización con otro contenido.
- CMP-06: probar 10/15/18 → promedio mostrado14,33 y sugerido28,67, cantidades distintas, transacción multilínea, permisos, reintentos y build.

Decisiones de implementación: fecha de compra de Lima hasta hoy; entre1 y100 productos por compra, cada cantidad entre1 y1000000; costo positivo de hasta dos decimales. Los errores de captura se conservan en el historial y requieren revisión, sin edición de compras confirmadas en esta entrega. Se mantiene la entrada manual existente para stock sin costo. El total representa unidades por costo, sin gastos adicionales. No se atribuye a pagos de caja.
