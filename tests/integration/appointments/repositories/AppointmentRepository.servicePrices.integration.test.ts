import { PrismaAppointmentRepository } from '../../../../src/modules/appointments/infrastructure/persistence/PrismaAppointmentRepository';
import { Appointment } from '../../../../src/modules/appointments/domain/entities/Appointment';
import { testPrisma, cleanupTestUsers } from '../../../setup/database';
import { createTestUser } from '../../../setup/helpers';
import { createPricedTestService, deletePricedTestServices } from '../../../setup/payments-helpers';
import { generateUuid } from '../../../../src/shared/utils/uuid';

describe('AppointmentRepository - service prices', () => {
  let repository: PrismaAppointmentRepository;
  let userId: string;
  let clientId: string;
  let stylistId: string;
  let scheduleId: string;
  let pendingStatusId: string;
  let haircutId: string;
  let coloringId: string;
  let manicureId: string;
  const createdAppointmentIds: string[] = [];

  /**
   * Cita pendiente dentro de 7 días con los servicios y precios recibidos
   */
  const buildAppointment = (
    serviceIds: string[],
    servicePrices: Record<string, number>,
  ): Appointment => {
    const dateTime = new Date();
    dateTime.setDate(dateTime.getDate() + 7);

    const appointment = new Appointment(
      generateUuid(),
      dateTime,
      60,
      userId,
      clientId,
      scheduleId,
      pendingStatusId,
      stylistId,
      undefined,
      serviceIds,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      servicePrices,
    );
    createdAppointmentIds.push(appointment.id);
    return appointment;
  };

  /**
   * Líneas guardadas en la base para una cita, ordenadas por servicio
   */
  const storedLines = (appointmentId: string) =>
    testPrisma.appointmentService.findMany({
      where: { appointmentId },
      select: { serviceId: true, price: true },
      orderBy: { serviceId: 'asc' },
    });

  /**
   * Ordena líneas por servicio, para comparar sin depender del orden de lectura
   */
  const sortedLines = (lines: Array<{ serviceId: string; price: number }>) =>
    [...lines].sort((a, b) => a.serviceId.localeCompare(b.serviceId));

  beforeAll(async () => {
    repository = new PrismaAppointmentRepository(testPrisma);

    const adminUser = await createTestUser('ADMIN');
    userId = adminUser.user?.id || adminUser.id;

    const clientUser = await createTestUser('CLIENT');
    clientId = clientUser.user?.id || clientUser.id;

    const stylistUser = await createTestUser('STYLIST');
    stylistId = stylistUser.user?.id || stylistUser.id;

    const schedule = await testPrisma.schedule.findFirst();
    if (!schedule) {
      throw new Error('No schedule found in seed data');
    }
    scheduleId = schedule.id;

    const pendingStatus = await testPrisma.appointmentStatus.findFirst({
      where: { name: 'PENDING' },
    });
    if (!pendingStatus) {
      throw new Error('Status "PENDING" not found in seed data');
    }
    pendingStatusId = pendingStatus.id;

    haircutId = await createPricedTestService(2500);
    coloringId = await createPricedTestService(6000);
    manicureId = await createPricedTestService(2000);
  });

  afterEach(async () => {
    await testPrisma.appointment.deleteMany({ where: { id: { in: createdAppointmentIds } } });
    createdAppointmentIds.length = 0;
  });

  afterAll(async () => {
    await deletePricedTestServices([haircutId, coloringId, manicureId]);
    await cleanupTestUsers();
  });

  // Debería guardar cada servicio con su precio y devolverlos al buscar la cita por id
  it('should store each service with its price and return them when finding the appointment by id', async () => {
    const appointment = buildAppointment([haircutId, coloringId], {
      [haircutId]: 2000,
      [coloringId]: 5500,
    });

    await repository.save(appointment);
    const found = await repository.findById(appointment.id);

    expect(found).not.toBeNull();
    expect([...found!.serviceIds].sort()).toEqual([haircutId, coloringId].sort());
    expect(found!.getServicePrice(haircutId)).toBe(2000);
    expect(found!.getServicePrice(coloringId)).toBe(5500);
    expect(await storedLines(appointment.id)).toEqual(
      sortedLines([
        { serviceId: haircutId, price: 2000 },
        { serviceId: coloringId, price: 5500 },
      ]),
    );
  });

  // No debería reescribir las líneas guardadas si la actualización no cambia los servicios
  it('should not rewrite the stored lines when the update does not change the services', async () => {
    const appointment = buildAppointment([haircutId, coloringId], {
      [haircutId]: 2000,
      [coloringId]: 5500,
    });
    await repository.save(appointment);
    const loaded = await repository.findById(appointment.id);

    // Un cambio en la base posterior a la lectura: si el update reescribiera las líneas, lo pisaría
    await testPrisma.appointmentService.update({
      where: { appointmentId_serviceId: { appointmentId: appointment.id, serviceId: haircutId } },
      data: { price: 2100 },
    });
    loaded!.confirmationNotes = 'Client confirmed by phone';
    loaded!.updatedAt = new Date();
    await repository.update(loaded!);

    expect(await storedLines(appointment.id)).toEqual(
      sortedLines([
        { serviceId: haircutId, price: 2100 },
        { serviceId: coloringId, price: 5500 },
      ]),
    );
  });

  // Debería reemplazar las líneas guardadas cuando cambian los servicios
  it('should replace the stored lines when the services change', async () => {
    const appointment = buildAppointment([haircutId, coloringId], {
      [haircutId]: 2000,
      [coloringId]: 5500,
    });
    await repository.save(appointment);
    const loaded = await repository.findById(appointment.id);

    loaded!.setServices([
      { serviceId: haircutId, price: 2000 },
      { serviceId: manicureId, price: 1800 },
    ]);
    const updated = await repository.update(loaded!);

    expect(updated.getServicePrice(coloringId)).toBeUndefined();
    expect(updated.getServicePrice(manicureId)).toBe(1800);
    expect(await storedLines(appointment.id)).toEqual(
      sortedLines([
        { serviceId: haircutId, price: 2000 },
        { serviceId: manicureId, price: 1800 },
      ]),
    );
  });

  // Debería negarse a guardar una cita con un servicio sin precio, sin crearla
  it('should refuse to save an appointment with a service without price, without creating it', async () => {
    const appointment = buildAppointment([haircutId, coloringId], { [haircutId]: 2000 });

    await expect(repository.save(appointment)).rejects.toThrow(
      `Appointment ${appointment.id} has no stored price for service ${coloringId}`,
    );

    expect(await testPrisma.appointment.count({ where: { id: appointment.id } })).toBe(0);
  });

  // Debería indicar si un servicio tiene citas asociadas
  it('should tell whether a service has appointments', async () => {
    await repository.save(buildAppointment([haircutId], { [haircutId]: 2500 }));

    expect(await repository.existsByServiceId(haircutId)).toBe(true);
    expect(await repository.existsByServiceId(manicureId)).toBe(false);
  });
});
