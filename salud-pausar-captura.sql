-- Aplicar después de salud-guardado-reservado.sql.
-- Detiene solo la captura/edición de las dos respuestas de salud reservadas.
-- No cambia la conservación, no borra respuestas y no toca carnés ni otros datos.
-- El retiro puntual autorizado por Coordinación sigue usando retirar_salud_registro.
begin;
set local lock_timeout = '4s';
set local statement_timeout = '25s';

update biorural_privado.config_salud_v2
   set habilitada = false
 where id and habilitada;

commit;
