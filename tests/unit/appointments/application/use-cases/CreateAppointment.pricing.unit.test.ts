import { CreateAppointment } from '../../../../../src/modules/appointments/application/use-cases/CreateAppointment';
import { IAppointmentRepository } from '../../../../../src/modules/appointments/domain/repositories/IAppointmentRepository';
import { IAppointmentStatusRepository } from '../../../../../src/modules/appointments/domain/repositories/IAppointmentStatusRepository';
import { IScheduleRepository } from '../../../../../src/modules/appointments/domain/repositories/IScheduleRepository';
import { IServiceRepository } from '../../../../../src/modules/services/domain/repositories/IServiceRepository';
import { IStylistServiceRepository } from '../../../../../src/modules/services/domain/repositories/IStylistServiceRepository';
import { UserRoleValidationService } from '../../../../../src/modules/auth/domain/services/UserRoleValidationService';
import { ScheduleAvailabilityService } from '../../../../../src/modules/appointments/domain/services/ScheduleAvailabilityService';
import { Appointment } from '../../../../../src/modules/appointments/domain/entities/Appointment';
import { AppointmentStatus } from '../../../../../src/modules/appointments/domain/entities/AppointmentStatus';
import { Schedule } from '../../../../../src/modules/appointments/domain/entities/Schedule';
import { Service } from '../../../../../src/modules/services/domain/entities/Service';
import { StylistService } from '../../../../../src/modules/services/domain/entities/StylistService';
import { CreateAppointmentDto } from '../../../../../src/modules/appointments/application/dto/request/CreateAppointmentDto';
import { ValidationError } from '../../../../../src/shared/exceptions/ValidationError';
import { generateUuid } from '../../../../../src/shared/utils/uuid';

describe('CreateAppointment - service prices', () => {
  let useCase: CreateAppointment;
  let mockAppointmentRepository: jest.Mocked<IAppointmentRepository>;
  let mockAppointmentStatusRepository: jest.Mocked<IAppointmentStatusRepository>;
  let mockScheduleRepository: jest.Mocked<IScheduleRepository>;
  let mockServiceRepository: jest.Mocked<IServiceRepository>;
  let mockStylistServiceRepository: jest.Mocked<IStylistServiceRepository>;
  let mockScheduleAvailabilityService: jest.Mocked<ScheduleAvailabilityService>;
  let mockUserRoleValidationService: jest.Mocked<UserRoleValidationService>;

  const userId = generateUuid();
  const clientId = generateUuid();
  const stylistId = generateUuid();
  const categoryId = generateUuid();

  const haircut = new Service(generateUuid(), categoryId, 'Corte', 'Corte de pelo', 30, 0, 2500);
  const coloring = new Service(generateUuid(), categoryId, 'Color', 'Coloración', 30, 0, 6000);

  /**
   * Próximo lunes a las 10:00, dentro del horario del schedule de los mocks
   */
  const getNextMondayISOString = (): string => {
    const date = new Date();
    date.setHours(date.getHours() + 48);
    while (date.getDay() !== 1) {
      date.setDate(date.getDate() + 1);
    }
    date.setHours(10, 0, 0, 0);
    return date.toISOString();
  };

  const buildDto = (overrides: Partial<CreateAppointmentDto> = {}): CreateAppointmentDto => ({
    dateTime: getNextMondayISOString(),
    clientId,
    stylistId,
    serviceIds: [haircut.id, coloring.id],
    ...overrides,
  });

  /**
   * Cita que recibió el repositorio al guardar
   */
  const savedAppointment = (): Appointment => mockAppointmentRepository.save.mock.calls[0][0];

  /**
   * Configura las asignaciones del estilista de los tests
   */
  const givenStylistAssignments = (assignments: StylistService[]): void => {
    mockStylistServiceRepository.findByStylistAndService.mockImplementation(
      async (assignedStylistId: string, serviceId: string) =>
        assignments.find(
          (item) => item.stylistId === assignedStylistId && item.serviceId === serviceId,
        ) ?? null,
    );
  };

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

    mockScheduleRepository = {
      findById: jest.fn(),
      findByDayOfWeek: jest.fn(),
      findAll: jest.fn(),
      findActive: jest.fn(),
      save: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      existsById: jest.fn(),
    } as unknown as jest.Mocked<IScheduleRepository>;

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
        startTime: '09:00',
        endTime: '18:00',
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
      new StylistService(stylistId, haircut.id),
      new StylistService(stylistId, coloring.id),
    ]);
    mockAppointmentStatusRepository.findByName.mockImplementation(async (name: string) =>
      name === 'PENDING' ? new AppointmentStatus(generateUuid(), 'PENDING', 'Pending') : null,
    );
    mockScheduleRepository.findAll.mockResolvedValue([
      { id: generateUuid(), dayOfWeek: 'MONDAY' } as unknown as Schedule,
    ]);
    mockAppointmentRepository.findConflictingAppointments.mockResolvedValue([]);
    mockAppointmentRepository.findByClientAndDateRange.mockResolvedValue([]);
    mockAppointmentRepository.save.mockImplementation(async (appointment) => appointment);

    useCase = new CreateAppointment(
      mockAppointmentRepository,
      mockAppointmentStatusRepository,
      mockScheduleRepository,
      mockServiceRepository,
      mockStylistServiceRepository,
      mockScheduleAvailabilityService,
      mockUserRoleValidationService,
    );
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  // Debería guardar el precio base de cada servicio cuando la cita no tiene estilista
  it('should store the base price of each service when the appointment has no stylist', async () => {
    await useCase.execute(buildDto({ stylistId: undefined }), userId);

    expect(savedAppointment().getServicePrice(haircut.id)).toBe(2500);
    expect(savedAppointment().getServicePrice(coloring.id)).toBe(6000);
    expect(mockStylistServiceRepository.findByStylistAndService).not.toHaveBeenCalled();
  });

  // Debería guardar el precio base cuando la asignación del estilista no tiene precio propio
  it('should store the base price when the stylist assignment has no custom price', async () => {
    await useCase.execute(buildDto(), userId);

    expect(savedAppointment().getServicePrice(haircut.id)).toBe(2500);
    expect(savedAppointment().getServicePrice(coloring.id)).toBe(6000);
  });

  // Debería guardar el precio propio del estilista cuando la asignación lo tiene
  it('should store the custom price of the stylist when the assignment has one', async () => {
    givenStylistAssignments([
      new StylistService(stylistId, haircut.id),
      new StylistService(stylistId, coloring.id, 7000),
    ]);

    await useCase.execute(buildDto(), userId);

    expect(savedAppointment().getServicePrice(haircut.id)).toBe(2500);
    expect(savedAppointment().getServicePrice(coloring.id)).toBe(7000);
    expect(savedAppointment().getBookedTotalInCents()).toBe(9500);
  });

  // Debería guardar un precio por cada servicio de la cita
  it('should store one price for each service of the appointment', async () => {
    await useCase.execute(buildDto(), userId);

    expect(savedAppointment().getServiceLines()).toEqual([
      { serviceId: haircut.id, price: 2500 },
      { serviceId: coloring.id, price: 6000 },
    ]);
  });

  // Debería lanzar ValidationError sin consultar los servicios si hay IDs de servicio repetidos
  it('should throw ValidationError without looking up services when service IDs are repeated', async () => {
    await expect(
      useCase.execute(buildDto({ serviceIds: [haircut.id, haircut.id] }), userId),
    ).rejects.toThrow(new ValidationError('Service IDs must not contain duplicates'));

    expect(mockServiceRepository.findById).not.toHaveBeenCalled();
    expect(mockAppointmentRepository.save).not.toHaveBeenCalled();
  });
});
