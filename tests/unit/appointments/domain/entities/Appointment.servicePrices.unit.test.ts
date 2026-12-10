import { Appointment } from '../../../../../src/modules/appointments/domain/entities/Appointment';
import { ValidationError } from '../../../../../src/shared/exceptions/ValidationError';
import { generateUuid } from '../../../../../src/shared/utils/uuid';

describe('Appointment service prices', () => {
  const haircutId = generateUuid();
  const coloringId = generateUuid();
  const manicureId = generateUuid();

  const getFutureDate = (daysFromNow: number = 30): Date => {
    const future = new Date();
    future.setDate(future.getDate() + daysFromNow);
    return future;
  };

  const buildAppointment = (
    serviceIds: string[] = [haircutId, coloringId],
    servicePrices: Record<string, number> = { [haircutId]: 2500, [coloringId]: 6000 },
  ): Appointment =>
    new Appointment(
      generateUuid(),
      getFutureDate(),
      60,
      generateUuid(),
      generateUuid(),
      generateUuid(),
      generateUuid(),
      generateUuid(),
      undefined,
      serviceIds,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      servicePrices,
    );

  describe('Construction', () => {
    // Debería conservar los precios recibidos por el constructor
    it('should keep the prices passed to the constructor', () => {
      const appointment = buildAppointment();

      expect(appointment.getServicePrice(haircutId)).toBe(2500);
      expect(appointment.getServicePrice(coloringId)).toBe(6000);
    });

    // Debería conservar los precios recibidos por el método estático create
    it('should keep the prices passed to the static create method', () => {
      const appointment = Appointment.create(
        getFutureDate(),
        60,
        generateUuid(),
        generateUuid(),
        generateUuid(),
        generateUuid(),
        generateUuid(),
        [haircutId],
        { [haircutId]: 2500 },
      );

      expect(appointment.getServicePrice(haircutId)).toBe(2500);
    });

    // Debería conservar los precios recibidos desde persistencia
    it('should keep the prices passed from persistence', () => {
      const appointment = Appointment.fromPersistence(
        generateUuid(),
        getFutureDate(),
        60,
        generateUuid(),
        generateUuid(),
        generateUuid(),
        generateUuid(),
        undefined,
        undefined,
        [haircutId],
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        { [haircutId]: 2500 },
      );

      expect(appointment.getServicePrice(haircutId)).toBe(2500);
    });

    // Debería empezar sin precios guardados si no se pasan
    it('should start without stored prices when none are passed', () => {
      const appointment = new Appointment(
        generateUuid(),
        getFutureDate(),
        60,
        generateUuid(),
        generateUuid(),
        generateUuid(),
        generateUuid(),
        undefined,
        undefined,
        [haircutId],
      );

      expect(appointment.getServicePrice(haircutId)).toBeUndefined();
    });

    // Debería aceptar un precio de cero
    it('should accept a price of zero', () => {
      const appointment = buildAppointment([haircutId], { [haircutId]: 0 });

      expect(appointment.getServicePrice(haircutId)).toBe(0);
    });

    // Debería lanzar ValidationError si un precio no corresponde a un servicio de la cita
    it('should throw ValidationError when a price belongs to a service outside the appointment', () => {
      expect(() =>
        buildAppointment([haircutId], { [haircutId]: 2500, [coloringId]: 6000 }),
      ).toThrow(
        new ValidationError('Service price does not belong to a service of this appointment'),
      );
    });

    // Debería lanzar ValidationError si un precio es negativo
    it('should throw ValidationError when a price is negative', () => {
      expect(() => buildAppointment([haircutId], { [haircutId]: -1 })).toThrow(
        new ValidationError('Service price must be a non-negative integer amount of cents'),
      );
    });

    // Debería lanzar ValidationError si un precio no es un entero de centavos
    it('should throw ValidationError when a price is not an integer', () => {
      expect(() => buildAppointment([haircutId], { [haircutId]: 25.5 })).toThrow(
        new ValidationError('Service price must be a non-negative integer amount of cents'),
      );
    });

    // No debería marcar los servicios como cambiados al crear la instancia
    it('should not mark the services as changed when the instance is created', () => {
      expect(buildAppointment().haveServicesChanged()).toBe(false);
    });
  });

  describe('setServices', () => {
    // Debería reemplazar los servicios y sus precios
    it('should replace the services and their prices', () => {
      const appointment = buildAppointment();

      appointment.setServices([
        { serviceId: coloringId, price: 7000 },
        { serviceId: manicureId, price: 2000 },
      ]);

      expect(appointment.serviceIds).toEqual([coloringId, manicureId]);
      expect(appointment.getServicePrice(coloringId)).toBe(7000);
      expect(appointment.getServicePrice(manicureId)).toBe(2000);
      expect(appointment.getServicePrice(haircutId)).toBeUndefined();
    });

    // Debería marcar los servicios como cambiados
    it('should mark the services as changed', () => {
      const appointment = buildAppointment();

      appointment.setServices([{ serviceId: haircutId, price: 2500 }]);

      expect(appointment.haveServicesChanged()).toBe(true);
    });

    // Debería lanzar ValidationError si un servicio está repetido
    it('should throw ValidationError when a service is repeated', () => {
      const appointment = buildAppointment();

      expect(() =>
        appointment.setServices([
          { serviceId: haircutId, price: 2500 },
          { serviceId: haircutId, price: 2500 },
        ]),
      ).toThrow(new ValidationError('Service is already added to this appointment'));
    });

    // Debería lanzar ValidationError si falta el ID de un servicio
    it('should throw ValidationError when a service ID is empty', () => {
      const appointment = buildAppointment();

      expect(() => appointment.setServices([{ serviceId: ' ', price: 2500 }])).toThrow(
        new ValidationError('Service ID is required'),
      );
    });

    // Debería lanzar ValidationError si un precio es inválido
    it('should throw ValidationError when a price is invalid', () => {
      const appointment = buildAppointment();

      expect(() => appointment.setServices([{ serviceId: haircutId, price: -100 }])).toThrow(
        new ValidationError('Service price must be a non-negative integer amount of cents'),
      );
    });

    // No debería cambiar la cita si la validación falla
    it('should leave the appointment unchanged when validation fails', () => {
      const appointment = buildAppointment();

      expect(() =>
        appointment.setServices([
          { serviceId: manicureId, price: 2000 },
          { serviceId: coloringId, price: -1 },
        ]),
      ).toThrow(ValidationError);

      expect(appointment.serviceIds).toEqual([haircutId, coloringId]);
      expect(appointment.getServicePrice(haircutId)).toBe(2500);
      expect(appointment.getServicePrice(manicureId)).toBeUndefined();
      expect(appointment.haveServicesChanged()).toBe(false);
    });
  });

  describe('addService and removeService', () => {
    // Debería quitar el precio guardado al remover un servicio
    it('should remove the stored price when removing a service', () => {
      const appointment = buildAppointment();

      appointment.removeService(haircutId);

      expect(appointment.getServicePrice(haircutId)).toBeUndefined();
      expect(appointment.haveServicesChanged()).toBe(true);
    });

    // Debería marcar los servicios como cambiados al agregar uno, sin precio guardado
    it('should mark the services as changed when adding one without a stored price', () => {
      const appointment = buildAppointment();

      appointment.addService(manicureId);

      expect(appointment.getServicePrice(manicureId)).toBeUndefined();
      expect(appointment.haveServicesChanged()).toBe(true);
    });
  });

  describe('getServiceLines and getBookedTotalInCents', () => {
    // Debería devolver cada servicio con su precio, en el orden de serviceIds
    it('should return each service with its price in the order of serviceIds', () => {
      const appointment = buildAppointment();

      expect(appointment.getServiceLines()).toEqual([
        { serviceId: haircutId, price: 2500 },
        { serviceId: coloringId, price: 6000 },
      ]);
    });

    // Debería sumar los precios guardados
    it('should add up the stored prices', () => {
      expect(buildAppointment().getBookedTotalInCents()).toBe(8500);
    });

    // Debería devolver cero para una cita sin servicios
    it('should return zero for an appointment without services', () => {
      expect(buildAppointment([], {}).getBookedTotalInCents()).toBe(0);
    });

    // Debería lanzar un error si a un servicio le falta el precio
    it('should throw when a service has no stored price', () => {
      const appointment = buildAppointment();
      appointment.addService(manicureId);

      expect(() => appointment.getServiceLines()).toThrow(
        `Appointment ${appointment.id} has no stored price for service ${manicureId}`,
      );
      expect(() => appointment.getBookedTotalInCents()).toThrow(Error);
    });
  });
});
