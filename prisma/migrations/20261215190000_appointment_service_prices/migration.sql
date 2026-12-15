-- La tabla implicita de la relacion entre citas y servicios pasa a ser explicita,
-- con el precio de cada servicio guardado al reservar. Se renombra en el lugar
-- para conservar las filas: la PK, las FK (ya en cascada) y el indice de
-- serviceId toman los nombres que Prisma espera para el modelo AppointmentService.
ALTER TABLE "_AppointmentToService" RENAME TO "AppointmentService";
ALTER TABLE "AppointmentService" RENAME COLUMN "A" TO "appointmentId";
ALTER TABLE "AppointmentService" RENAME COLUMN "B" TO "serviceId";
ALTER TABLE "AppointmentService" RENAME CONSTRAINT "_AppointmentToService_AB_pkey" TO "AppointmentService_pkey";
ALTER TABLE "AppointmentService" RENAME CONSTRAINT "_AppointmentToService_A_fkey" TO "AppointmentService_appointmentId_fkey";
ALTER TABLE "AppointmentService" RENAME CONSTRAINT "_AppointmentToService_B_fkey" TO "AppointmentService_serviceId_fkey";
ALTER INDEX "_AppointmentToService_B_index" RENAME TO "AppointmentService_serviceId_idx";

-- Backfill: el precio propio del estilista de la cita, aunque haya dejado de
-- ofrecer el servicio, y si no tiene, el precio base del servicio. Es el mismo
-- precio que se cobraba hasta ahora en el checkout.
ALTER TABLE "AppointmentService" ADD COLUMN "price" INTEGER;

UPDATE "AppointmentService" AS line
SET "price" = COALESCE(
  (SELECT ss."customPrice"
     FROM "StylistService" ss
     JOIN "Appointment" a ON a."stylistId" = ss."stylistId"
    WHERE a."id" = line."appointmentId" AND ss."serviceId" = line."serviceId"),
  (SELECT s."price" FROM "Service" s WHERE s."id" = line."serviceId")
);

ALTER TABLE "AppointmentService" ALTER COLUMN "price" SET NOT NULL;
