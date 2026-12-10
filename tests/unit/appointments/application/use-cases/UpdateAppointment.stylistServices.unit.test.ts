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
import { BusinessRuleError } from '../../../../../src/shared/exceptions/BusinessRuleError';
import { generateUuid } from '../../../../../src/shared/utils/uuid';

describe('UpdateAppointment - stylist change and offered services', () => {
  let useCase: UpdateAppointment;
  let mockAppointmentRepository: jest.Mocked<IAppointmentRepository>;
  let mockAppointmentStatusRepository: jest.Mocked<IAppointmentStatusRepository>;
  let mockServiceRepository: jest.Mocked<IServiceRepository>;
  let mockUserRoleValidationService: jest.Mocked<UserRoleValidationService>;
  let mockScheduleAvailabilityService: jest.Mocked<ScheduleAvailabilityService>;
  let mockStylistServiceRepository: jest.Mocked<IStylistServiceRepository>;

  const appointmentId = generateUuid();
  const adminId = generateUuid();
  const userId = generateUuid();
  const clientId = generateUuid();
  const scheduleId = generateUuid();
  const pendingStatusId = generateUuid();
  const currentStylistId = generateUuid();
  const newStylistId = generateUuid();
  const categoryId = generateUuid();

  const haircut = new Service(generateUuid(), categoryId, 'Corte', 'Corte de pelo', 30, 0, 2500);
  const coloring = new Service(generateUuid(), categoryId, 'Color', 'Coloración', 30, 0, 6000);

  /**
   * Cita pendiente dentro de 4 días, con estilista y los dos servicios de los tests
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
      [haircut.id, coloring.id],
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
   * Estilistas consultados al validar la oferta de servicios
   */
  const lookedUpStylistIds = (): string[] =>
    mockStylistServiceRepository.findByStylistAndService.mock.calls.map(
      ([lookedUpStylistId]) => lookedUpStylistId,
    );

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

    const services = [haircut, coloring];
    mockServiceRepository.findById.mockImplementation(
      async (id: string) => services.find((service) => service.id === id) ?? null,
    );
    givenStylistAssignments([
      new StylistService(currentStylistId, haircut.id),
      new StylistService(currentStylistId, coloring.id),
      new StylistService(newStylistId, haircut.id),
      new StylistService(newStylistId, coloring.id),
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

  // Debería validar que el nuevo estilista ofrezca cada servicio que la cita mantiene
  it('should validate that the new stylist offers every service the appointment keeps', async () => {
    const result = await useCase.execute(
      appointmentId,
      { stylistId: newStylistId },
      adminId,
      'ADMIN',
    );

    expect(result.stylistId).toBe(newStylistId);
    expect(mockStylistServiceRepository.findByStylistAndService).toHaveBeenCalledTimes(2);
    expect(mockStylistServiceRepository.findByStylistAndService).toHaveBeenCalledWith(
      newStylistId,
      haircut.id,
    );
    expect(mockStylistServiceRepository.findByStylistAndService).toHaveBeenCalledWith(
      newStylistId,
      coloring.id,
    );
  });

  // Debería lanzar BusinessRuleError sin guardar si el nuevo estilista no tiene asignado un servicio de la cita
  it('should throw BusinessRuleError without saving when the new stylist is not assigned a service of the appointment', async () => {
    givenStylistAssignments([new StylistService(newStylistId, haircut.id)]);

    await expect(
      useCase.execute(appointmentId, { stylistId: newStylistId }, adminId, 'ADMIN'),
    ).rejects.toThrow(new BusinessRuleError('Stylist does not offer one of the selected services'));

    expect(mockAppointmentRepository.update).not.toHaveBeenCalled();
  });

  // Debería lanzar BusinessRuleError sin guardar si el nuevo estilista dejó de ofrecer un servicio de la cita
  it('should throw BusinessRuleError without saving when the new stylist stopped offering a service of the appointment', async () => {
    givenStylistAssignments([
      new StylistService(newStylistId, haircut.id),
      new StylistService(newStylistId, coloring.id, null, false),
    ]);

    await expect(
      useCase.execute(appointmentId, { stylistId: newStylistId }, adminId, 'ADMIN'),
    ).rejects.toThrow(
      new BusinessRuleError('Stylist is not currently offering one of the selected services'),
    );

    expect(mockAppointmentRepository.update).not.toHaveBeenCalled();
  });

  // No debería consultar las asignaciones si el estilista recibido es el mismo que el actual
  it('should not look up assignments when the received stylist is the current one', async () => {
    givenStylistAssignments([]);

    const result = await useCase.execute(
      appointmentId,
      { stylistId: currentStylistId },
      adminId,
      'ADMIN',
    );

    expect(result.stylistId).toBe(currentStylistId);
    expect(mockStylistServiceRepository.findByStylistAndService).not.toHaveBeenCalled();
  });

  // No debería consultar las asignaciones al quitar el estilista
  it('should not look up assignments when the stylist is removed', async () => {
    givenStylistAssignments([]);

    const result = await useCase.execute(appointmentId, { stylistId: '' }, adminId, 'ADMIN');

    expect(result.stylistId).toBeUndefined();
    expect(mockStylistServiceRepository.findByStylistAndService).not.toHaveBeenCalled();
  });

  // Debería validar solo los servicios nuevos contra el nuevo estilista cuando cambian los dos
  it('should validate only the new services against the new stylist when both change', async () => {
    givenStylistAssignments([new StylistService(newStylistId, haircut.id)]);

    const result = await useCase.execute(
      appointmentId,
      { stylistId: newStylistId, serviceIds: [haircut.id] },
      adminId,
      'ADMIN',
    );

    expect(result.serviceIds).toEqual([haircut.id]);
    expect(mockStylistServiceRepository.findByStylistAndService).toHaveBeenCalledTimes(1);
    expect(lookedUpStylistIds()).toEqual([newStylistId]);
  });
});
