import request from 'supertest';
import app from '../../../src/app';
import { loginAsAdmin } from '../../setup/helpers';
import { createPricedTestService, deletePricedTestServices } from '../../setup/payments-helpers';
import { testPrisma } from '../../setup/database';

/**
 * Precios guardados en las citas, por HTTP y contra la base
 * @description La respuesta de la API no incluye los precios, así que se verifican
 * en la tabla AppointmentService. Usa el cliente y los estilistas del seed: otros
 * archivos que corren en paralelo borran los usuarios con "test" en el email, y con
 * ellos sus citas.
 */
describe('Appointments Integration Tests - Precios guardados en la cita', () => {
  let adminToken: string;
  let clientId: string;
  let luciaId: string;
  let carlosId: string;
  let haircutId: string;
  let coloringId: string;
  let manicureId: string;

  /**
   * Primer jueves a partir de 60 días, a las 14:00 UTC
   * @description Sin estilista, el chequeo de conflictos mira las citas de todo el salón,
   * y los demás tests crean las suyas dentro de las próximas semanas. Se usa el jueves
   * porque ningún otro test crea ni borra horarios de ese día.
   */
  const bookingDateTime = (): string => {
    const date = new Date();
    date.setUTCDate(date.getUTCDate() + 60);
    while (date.getUTCDay() !== 4) {
      date.setUTCDate(date.getUTCDate() + 1);
    }
    date.setUTCHours(14, 0, 0, 0);
    return date.toISOString();
  };

  const findSeedUserId = async (email: string): Promise<string> => {
    const user = await testPrisma.user.findUnique({ where: { email } });
    if (!user) {
      throw new Error(`User ${email} not found in seed data`);
    }
    return user.id;
  };

  const postAppointment = (serviceIds: string[], stylistId?: string) =>
    request(app)
      .post('/api/v1/appointments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ dateTime: bookingDateTime(), duration: 60, clientId, stylistId, serviceIds });

  const putAppointment = (appointmentId: string, body: Record<string, unknown>) =>
    request(app)
      .put(`/api/v1/appointments/${appointmentId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send(body);

  /**
   * Reserva una cita que el test necesita como punto de partida
   */
  const bookAppointment = async (serviceIds: string[], stylistId?: string): Promise<string> => {
    const response = await postAppointment(serviceIds, stylistId);
    if (response.status !== 201) {
      throw new Error(`Booking failed: ${response.status} - ${response.body?.message}`);
    }
    return response.body.data.id;
  };

  /**
   * Precios guardados de una cita, en centavos y por ID de servicio
   */
  const storedPrices = async (appointmentId: string): Promise<Record<string, number>> => {
    const lines = await testPrisma.appointmentService.findMany({ where: { appointmentId } });
    return Object.fromEntries(lines.map((line) => [line.serviceId, line.price]));
  };

  beforeAll(async () => {
    adminToken = await loginAsAdmin();
    clientId = await findSeedUserId('maria@example.com');
    luciaId = await findSeedUserId('lucia@turnity.com');
    carlosId = await findSeedUserId('carlos@turnity.com');
  });

  // Los servicios se crean en cada test porque algunos les cambian el precio
  beforeEach(async () => {
    haircutId = await createPricedTestService(2500);
    coloringId = await createPricedTestService(6000);
    manicureId = await createPricedTestService(2000);

    // Lucia ofrece los tres servicios; Carlos no ofrece manicura
    await testPrisma.stylistService.createMany({
      data: [
        { stylistId: luciaId, serviceId: haircutId, customPrice: 3000 },
        { stylistId: luciaId, serviceId: coloringId },
        { stylistId: luciaId, serviceId: manicureId },
        { stylistId: carlosId, serviceId: haircutId, customPrice: 2800 },
        { stylistId: carlosId, serviceId: coloringId, customPrice: 5000 },
      ],
    });
  });

  afterEach(async () => {
    const serviceIds = [haircutId, coloringId, manicureId];
    await testPrisma.appointment.deleteMany({
      where: { services: { some: { serviceId: { in: serviceIds } } } },
    });
    await deletePricedTestServices(serviceIds);
  });

  // Debería guardar el precio propio del estilista, o el precio base si no tiene uno
  it('should store the stylist custom price, or the base price when there is none', async () => {
    const response = await postAppointment([haircutId, coloringId], luciaId);

    expect(response.status).toBe(201);
    expect(await storedPrices(response.body.data.id)).toEqual({
      [haircutId]: 3000,
      [coloringId]: 6000,
    });
  });

  // Debería conservar el precio de los servicios que se mantienen y tomar el vigente para los nuevos
  it('should keep the price of the services that stay and use the current one for the new ones', async () => {
    const appointmentId = await bookAppointment([haircutId], luciaId);
    await testPrisma.stylistService.update({
      where: { stylistId_serviceId: { stylistId: luciaId, serviceId: haircutId } },
      data: { customPrice: 3500 },
    });
    await testPrisma.service.update({ where: { id: coloringId }, data: { price: 6500 } });

    const response = await putAppointment(appointmentId, { serviceIds: [haircutId, coloringId] });

    expect(response.status).toBe(200);
    expect(await storedPrices(appointmentId)).toEqual({
      [haircutId]: 3000,
      [coloringId]: 6500,
    });
  });

  // Debería recalcular todos los precios al cambiar a otro estilista
  it('should recalculate every price when the stylist changes', async () => {
    const appointmentId = await bookAppointment([haircutId, coloringId], luciaId);

    const response = await putAppointment(appointmentId, { stylistId: carlosId });

    expect(response.status).toBe(200);
    expect(response.body.data.stylistId).toBe(carlosId);
    expect(await storedPrices(appointmentId)).toEqual({
      [haircutId]: 2800,
      [coloringId]: 5000,
    });
  });

  // Debería responder 422 sin modificar la cita si el nuevo estilista no ofrece uno de los servicios
  it('should return 422 without changing the appointment when the new stylist does not offer a service', async () => {
    const appointmentId = await bookAppointment([haircutId, manicureId], luciaId);

    const response = await putAppointment(appointmentId, { stylistId: carlosId });

    expect(response.status).toBe(422);
    expect(response.body.message).toBe('Stylist does not offer one of the selected services');
    const stored = await testPrisma.appointment.findUnique({ where: { id: appointmentId } });
    expect(stored!.stylistId).toBe(luciaId);
    expect(await storedPrices(appointmentId)).toEqual({
      [haircutId]: 3000,
      [manicureId]: 2000,
    });
  });

  // Debería quitar el estilista y pasar todos los servicios al precio base
  it('should remove the stylist and move every service to its base price', async () => {
    const appointmentId = await bookAppointment([haircutId, coloringId], luciaId);

    const response = await putAppointment(appointmentId, { stylistId: null });

    expect(response.status).toBe(200);
    expect(await storedPrices(appointmentId)).toEqual({
      [haircutId]: 2500,
      [coloringId]: 6000,
    });
    const stored = await testPrisma.appointment.findUnique({ where: { id: appointmentId } });
    expect(stored!.stylistId).toBeNull();
  });

  // Debería responder 400 sin crear la cita si se repite un servicio al reservar
  it('should return 400 without creating the appointment when booking with a repeated service', async () => {
    const response = await postAppointment([haircutId, haircutId], luciaId);

    expect(response.status).toBe(400);
    expect(response.body.message).toBe(
      'Validation failed: serviceIds: Service IDs must not contain duplicates',
    );
    const count = await testPrisma.appointmentService.count({ where: { serviceId: haircutId } });
    expect(count).toBe(0);
  });

  // Debería responder 400 sin modificar los servicios si se repite uno al actualizar
  it('should return 400 without changing the services when updating with a repeated service', async () => {
    const appointmentId = await bookAppointment([haircutId], luciaId);

    const response = await putAppointment(appointmentId, { serviceIds: [coloringId, coloringId] });

    expect(response.status).toBe(400);
    expect(response.body.message).toBe(
      'Validation failed: serviceIds: Service IDs must not contain duplicates',
    );
    expect(await storedPrices(appointmentId)).toEqual({ [haircutId]: 3000 });
  });

  // Debería devolver los servicios de la cita al buscarla por id
  it('should return the services of the appointment when getting it by id', async () => {
    const appointmentId = await bookAppointment([haircutId, coloringId], luciaId);

    const response = await request(app)
      .get(`/api/v1/appointments/${appointmentId}`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(response.status).toBe(200);
    expect([...response.body.data.serviceIds].sort()).toEqual([haircutId, coloringId].sort());
  });
});
