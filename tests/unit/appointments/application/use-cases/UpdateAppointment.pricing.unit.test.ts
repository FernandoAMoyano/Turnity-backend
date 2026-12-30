import { UpdateAppointment } from '../../../../../src/modules/appointments/application/use-cases/UpdateAppointment';
import { IAppointmentRepository } from '../../../../../src/modules/appointments/domain/repositories/IAppointmentRepository';
import { IAppointmentStatusRepository } from '../../../../../src/modules/appointments/domain/repositories/IAppointmentStatusRepository';
import { IServiceRepository } from '../../../../../src/modules/services/domain/repositories/IServiceRepository';
import { IStylistServiceRepository } from '../../../../../src/modules/services/domain/repositories/IStylistServiceRepository';
import { UserRoleValidationService } from '../../../../../src/modules/auth/domain/services/UserRoleValidationService';
import { ScheduleAvailabilityService } from '../../../../../src/modules/appointments/domain/services/ScheduleAvailabilityService';
import { Appointment } from '../../../../../src/modules/appointments/domain/entities/Appointment';
import {
  AppointmentStatus,
  AppointmentStatusEnum,
} from '../../../../../src/modules/appointments/domain/entities/AppointmentStatus';
import { Service } from '../../../../../src/modules/services/domain/entities/Service';
import { StylistService } from '../../../../../src/modules/services/domain/entities/StylistService';
import { UpdateAppointmentDto } from '../../../../../src/modules/appointments/application/dto/request/UpdateAppointmentDto';
import { NotFoundError } from '../../../../../src/shared/exceptions/NotFoundError';
import { ValidationError } from '../../../../../src/shared/exceptions/ValidationError';
import { generateUuid } from '../../../../../src/shared/utils/uuid';

describe('UpdateAppointment - service prices', () => {
  let useCase: UpdateAppointment;
  let mockAppointmentRepository: jest.Mocked<IAppointmentRepository>;
  let mockAppointmentStatusRepository: jest.Mocked<IAppointmentStatusRepository>;
  let mockServiceRepository: jest.Mocked<IServiceRepository>;
  let mockUserRoleValidationService: jest.Mocked<UserRoleValidationService>;
  let mockScheduleAvailabilityService: jest.Mocked<ScheduleAvailabilityService>;
  let mockStylistServiceRepository: jest.Mocked<IStylistServiceRepository>;
  let services: Service[];

  const appointmentId = generateUuid();
  const adminId = generateUuid();
  const userId = generateUuid();
  const clientId = generateUuid();
  const scheduleId = generateUuid();
  const pendingStatusId = generateUuid();
  const currentStylistId = generateUuid();
  const newStylistId = generateUuid();
  const categoryId = generateUuid();

  const haircutId = generateUuid();
  const coloringId = generateUuid();
  const manicureId = generateUuid();

  /**
   * Servicios con su precio vigente. La cita guardó precios distintos al reservar.
   */
  const buildServices = (): Service[] => [
    new Service(haircutId, categoryId, 'Corte', 'Corte de pelo', 30, 0, 2500),
    new Service(coloringId, categoryId, 'Color', 'Coloración', 30, 0, 6000),
    new Service(manicureId, categoryId, 'Manicura', 'Manicura completa', 30, 0, 2000),
  ];

  /**
   * Cita pendiente dentro de 4 días, con Corte a 2000 y Color a 5500 guardados al reservar
   */
  const buildAppointment = (): Appointment => {
    const dateTime = new Date();
    dateTime.setHours(dateTime.getHours() + 96);
    dateTime.setUTCHours(10, 0, 0, 0);

    return new Appointment(
      appointmentId,
      dateTime,
      60,
      userId,
      clientId,
      scheduleId,
      pendingStatusId,
      currentStylistId,
      undefined,
      [haircutId, coloringId],
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      { [haircutId]: 2000, [coloringId]: 5500 },
    );
  };

  /**
   * Configura las asignaciones de los estilistas de los tests
   */
  const givenStylistAssignments = (assignments: StylistService[]): void => {
    mockStylistServiceRepository.findByStylistAndService.mockImplementation(
      async (assignedStylistId: string, serviceId: string) =>
        assignments.find(
          (item) => item.stylistId === assignedStylistId && item.serviceId === serviceId,
        ) ?? null,
    );
  };

  /**
   * Ejecuta la actualización como ADMIN
   */
  const update = (updateDto: UpdateAppointmentDto) =>
    useCase.execute(appointmentId, updateDto, adminId, 'ADMIN');

  /**
   * Cita que recibió el repositorio al actualizar
   */
  const updatedAppointment = (): Appointment => mockAppointmentRepository.update.mock.calls[0][0];

  beforeEach(() => {
    mockAppointmentRepository = {
      findById: jest.fn(),
      findAll: jest.fn(),
      save: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      existsById: jest.fn(),
      findByClientId: jest.fn(),
      findByStylistId: jest.fn(),
      findByClientIdPaginated: jest.fn(),
      countByClientId: jest.fn(),
      findByStylistIdPaginated: jest.fn(),
      countByStylistId: jest.fn(),
      findByUserId: jest.fn(),
      findByStatusId: jest.fn(),
      findByDateRange: jest.fn(),
      findByClientAndDateRange: jest.fn(),
      findByStylistAndDateRange: jest.fn(),
      findConflictingAppointments: jest.fn(),
      findByScheduleId: jest.fn(),
      findByDate: jest.fn(),
      countByStatus: jest.fn(),
      countByDateRange: jest.fn(),
      findUpcomingAppointments: jest.fn(),
      findPendingConfirmation: jest.fn(),
      existsByServiceId: jest.fn(),
    } as unknown as jest.Mocked<IAppointmentRepository>;

    mockAppointmentStatusRepository = {
      findById: jest.fn(),
      findByName: jest.fn(),
      findAll: jest.fn(),
      save: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      existsById: jest.fn(),
      existsByName: jest.fn(),
      findTerminalStatuses: jest.fn(),
      findActiveStatuses: jest.fn(),
    } as unknown as jest.Mocked<IAppointmentStatusRepository>;

    mockServiceRepository = {
      findById: jest.fn(),
      findByName: jest.fn(),
      findAll: jest.fn(),
      findActive: jest.fn(),
      findByCategory: jest.fn(),
      findActiveByCategoryId: jest.fn(),
      save: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      existsById: jest.fn(),
      existsByName: jest.fn(),
    } as unknown as jest.Mocked<IServiceRepository>;

    mockStylistServiceRepository = {
      findByStylistAndService: jest.fn(),
      findByStylist: jest.fn(),
      findByService: jest.fn(),
      findActiveOfferings: jest.fn(),
      findStylistsOfferingService: jest.fn(),
      save: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      existsAssignment: jest.fn(),
    } as unknown as jest.Mocked<IStylistServiceRepository>;

    mockScheduleAvailabilityService = {
      getEffectiveSchedule: jest.fn().mockResolvedValue({
        startTime: '00:00',
        endTime: '23:59',
        source: 'regular',
      }),
      isDayClosed: jest.fn().mockResolvedValue(false),
    } as unknown as jest.Mocked<ScheduleAvailabilityService>;

    mockUserRoleValidationService = {
      ensureUserHasRole: jest.fn().mockResolvedValue(undefined),
    } as unknown as jest.Mocked<UserRoleValidationService>;

    services = buildServices();
    mockServiceRepository.findById.mockImplementation(
      async (id: string) => services.find((service) => service.id === id) ?? null,
    );
    givenStylistAssignments([
      new StylistService(currentStylistId, haircutId),
      new StylistService(currentStylistId, coloringId),
      new StylistService(currentStylistId, manicureId, 1800),
      new StylistService(newStylistId, haircutId, 3000),
      new StylistService(newStylistId, coloringId),
      new StylistService(newStylistId, manicureId),
    ]);
    mockAppointmentRepository.findById.mockResolvedValue(buildAppointment());
    mockAppointmentStatusRepository.findById.mockResolvedValue(
      new AppointmentStatus(pendingStatusId, AppointmentStatusEnum.PENDING, 'Pending'),
    );
    mockAppointmentRepository.findConflictingAppointments.mockResolvedValue([]);
    mockAppointmentRepository.update.mockImplementation(async (appointment) => appointment);

    useCase = new UpdateAppointment(
      mockAppointmentRepository,
      mockAppointmentStatusRepository,
      mockServiceRepository,
      mockUserRoleValidationService,
      mockScheduleAvailabilityService,
      mockStylistServiceRepository,
    );
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  // Debería conservar el precio guardado del servicio que se mantiene y darle el precio vigente al nuevo
  it('should keep the stored price of a kept service and give the current price to a new one', async () => {
    await update({ serviceIds: [haircutId, manicureId] });

    expect(updatedAppointment().getServiceLines()).toEqual([
      { serviceId: haircutId, price: 2000 },
      { serviceId: manicureId, price: 1800 },
    ]);
  });

  // Debería quitar la línea del servicio que sale de la cita
  it('should drop the line of a removed service', async () => {
    await update({ serviceIds: [coloringId] });

    expect(updatedAppointment().getServiceLines()).toEqual([
      { serviceId: coloringId, price: 5500 },
    ]);
    expect(updatedAppointment().getServicePrice(haircutId)).toBeUndefined();
  });

  // Debería recalcular todos los servicios con los precios del nuevo estilista al cambiar solo el estilista
  it('should recalculate every service with the prices of the new stylist when only the stylist changes', async () => {
    await update({ stylistId: newStylistId });

    expect(updatedAppointment().getServiceLines()).toEqual([
      { serviceId: haircutId, price: 3000 },
      { serviceId: coloringId, price: 6000 },
    ]);
  });

  // Debería recalcular también los servicios que se mantienen cuando cambian el estilista y los servicios
  it('should also recalculate kept services when both the stylist and the services change', async () => {
    await update({ stylistId: newStylistId, serviceIds: [haircutId, manicureId] });

    expect(updatedAppointment().getServiceLines()).toEqual([
      { serviceId: haircutId, price: 3000 },
      { serviceId: manicureId, price: 2000 },
    ]);
  });

  // Debería pasar todos los servicios al precio base al quitar el estilista
  it('should move every service to its base price when the stylist is removed', async () => {
    await update({ stylistId: '' });

    expect(updatedAppointment().getServiceLines()).toEqual([
      { serviceId: haircutId, price: 2500 },
      { serviceId: coloringId, price: 6000 },
    ]);
    expect(mockStylistServiceRepository.findByStylistAndService).not.toHaveBeenCalled();
  });

  // No debería tocar las líneas si llega el mismo estilista que ya tenía la cita
  it('should not touch the lines when the received stylist is the current one', async () => {
    await update({ stylistId: currentStylistId });

    expect(updatedAppointment().haveServicesChanged()).toBe(false);
    expect(updatedAppointment().getServiceLines()).toEqual([
      { serviceId: haircutId, price: 2000 },
      { serviceId: coloringId, price: 5500 },
    ]);
    expect(mockServiceRepository.findById).not.toHaveBeenCalled();
  });

  // No debería tocar las líneas si la actualización no cambia estilista ni servicios
  it('should not touch the lines when the update changes neither the stylist nor the services', async () => {
    await update({ notes: 'Client will arrive a few minutes late' });

    expect(updatedAppointment().haveServicesChanged()).toBe(false);
    expect(updatedAppointment().getServiceLines()).toEqual([
      { serviceId: haircutId, price: 2000 },
      { serviceId: coloringId, price: 5500 },
    ]);
    expect(mockServiceRepository.findById).not.toHaveBeenCalled();
  });

  // Debería permitir cambiar el estilista aunque un servicio que la cita ya tenía esté desactivado
  it('should allow changing the stylist when a service the appointment already had is deactivated', async () => {
    services[1].deactivate();

    await update({ stylistId: newStylistId });

    expect(updatedAppointment().getServicePrice(coloringId)).toBe(6000);
  });

  // Debería lanzar NotFoundError sin guardar si un servicio de la cita ya no existe al cambiar el estilista
  it('should throw NotFoundError without saving when a service of the appointment no longer exists on a stylist change', async () => {
    services = services.filter((service) => service.id !== coloringId);

    await expect(update({ stylistId: newStylistId })).rejects.toThrow(
      new NotFoundError('Service', coloringId),
    );

    expect(mockAppointmentRepository.update).not.toHaveBeenCalled();
  });

  // Debería lanzar ValidationError sin consultar los servicios si hay IDs de servicio repetidos
  it('should throw ValidationError without looking up services when service IDs are repeated', async () => {
    await expect(update({ serviceIds: [haircutId, haircutId] })).rejects.toThrow(
      new ValidationError('Service IDs must not contain duplicates'),
    );

    expect(mockServiceRepository.findById).not.toHaveBeenCalled();
    expect(mockAppointmentRepository.update).not.toHaveBeenCalled();
  });
});
