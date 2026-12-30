import { generateUuid } from '../../../../shared/utils/uuid';
import { ValidationError } from '../../../../shared/exceptions/ValidationError';

/**
 * Servicio de una cita con el precio que se guardó para él
 */
export interface AppointmentServiceLine {
  serviceId: string;
  /** Precio en centavos, la misma unidad que el precio de los servicios */
  price: number;
}

export class Appointment {
  /** Precio guardado de cada servicio de la cita, en centavos */
  private servicePrices: Map<string, number>;

  /** Indica si los servicios de la cita cambiaron desde que se creó o cargó la instancia */
  private servicesChanged = false;

  constructor(
    public id: string,
    public dateTime: Date,
    public duration: number, // en minutos
    public userId: string,
    public clientId: string,
    public scheduleId: string,
    public statusId: string,
    public stylistId?: string,
    public confirmedAt?: Date,
    public serviceIds: string[] = [],
    public createdAt: Date = new Date(),
    public updatedAt: Date = new Date(),
    public cancellationReason?: string,
    public cancelledBy?: string,
    public confirmationNotes?: string,
    servicePrices: Record<string, number> = {},
  ) {
    this.servicePrices = new Map(Object.entries(servicePrices));
    this.validate();
  }

  /**
   * Crea una nueva instancia de cita con validaciones automáticas
   * @param dateTime - Fecha y hora de la cita
   * @param duration - Duración en minutos (mínimo 15, múltiplo de 15)
   * @param userId - ID del usuario que crea la cita
   * @param clientId - ID del cliente para la cita
   * @param scheduleId - ID del horario asociado
   * @param statusId - ID del estado inicial de la cita
   * @param stylistId - ID del estilista asignado (opcional)
   * @param serviceIds - Lista de IDs de servicios incluidos
   * @param servicePrices - Precio de cada servicio en centavos, guardado al reservar (opcional)
   * @returns Nueva instancia de Appointment
   * @throws ValidationError si algún dato es inválido
   */
  static create(
    dateTime: Date,
    duration: number,
    userId: string,
    clientId: string,
    scheduleId: string,
    statusId: string,
    stylistId?: string,
    serviceIds: string[] = [],
    servicePrices: Record<string, number> = {},
  ): Appointment {
    const appointment = new Appointment(
      generateUuid(),
      dateTime,
      duration,
      userId,
      clientId,
      scheduleId,
      statusId,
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
    appointment.validateDateNotInPast();
    return appointment;
  }

  /**
   * Reconstruye una instancia de cita desde datos de persistencia
   * @param id - ID único de la cita
   * @param dateTime - Fecha y hora de la cita
   * @param duration - Duración en minutos
   * @param userId - ID del usuario creador
   * @param clientId - ID del cliente
   * @param scheduleId - ID del horario
   * @param statusId - ID del estado actual
   * @param stylistId - ID del estilista (opcional)
   * @param confirmedAt - Fecha de confirmación (opcional)
   * @param serviceIds - Lista de servicios
   * @param createdAt - Fecha de creación (opcional)
   * @param updatedAt - Fecha de última actualización (opcional)
   * @param servicePrices - Precio guardado de cada servicio en centavos (opcional)
   * @returns Instancia de Appointment desde persistencia
   */
  static fromPersistence(
    id: string,
    dateTime: Date,
    duration: number,
    userId: string,
    clientId: string,
    scheduleId: string,
    statusId: string,
    stylistId?: string,
    confirmedAt?: Date,
    serviceIds: string[] = [],
    createdAt?: Date,
    updatedAt?: Date,
    cancellationReason?: string,
    cancelledBy?: string,
    confirmationNotes?: string,
    servicePrices: Record<string, number> = {},
  ): Appointment {
    return new Appointment(
      id,
      dateTime,
      duration,
      userId,
      clientId,
      scheduleId,
      statusId,
      stylistId,
      confirmedAt,
      serviceIds,
      createdAt,
      updatedAt,
      cancellationReason,
      cancelledBy,
      confirmationNotes,
      servicePrices,
    );
  }

  /**
   * Ejecuta todas las validaciones necesarias para la cita
   * @throws ValidationError si alguna validación falla
   */
  private validate(): void {
    this.validateDateTime();
    this.validateDuration();
    this.validateRequiredFields();
    this.validateServicePrices();
  }

  /**
   * Valida que la fecha y hora de la cita estén presentes y sean válidas
   * @throws ValidationError si la fecha es nula o inválida
   */
  private validateDateTime(): void {
    if (!this.dateTime) {
      throw new ValidationError('Appointment date and time is required');
    }
  }

  /**
   * Valida que la fecha de la cita no esté en el pasado
   * Solo se aplica en creación de nuevas citas, no en reconstrucción desde persistencia
   * @throws ValidationError si la fecha es anterior a la fecha actual
   */
  private validateDateNotInPast(): void {
    if (this.dateTime < new Date()) {
      throw new ValidationError('Appointment cannot be scheduled in the past');
    }
  }

  /**
   * Valida que la duración cumpla con las reglas de negocio
   * @throws ValidationError si la duración es inválida
   */
  private validateDuration(): void {
    if (!this.duration || this.duration <= 0) {
      throw new ValidationError('Duration must be greater than 0');
    }

    if (this.duration < 15) {
      throw new ValidationError('Minimum appointment duration is 15 minutes');
    }

    if (this.duration > 480) {
      // 8 horas
      throw new ValidationError('Maximum appointment duration is 8 hours');
    }

    if (this.duration % 15 !== 0) {
      throw new ValidationError('Duration must be in 15-minute increments');
    }
  }

  /**
   * Valida que todos los campos requeridos estén presentes
   * @throws ValidationError si algún campo requerido falta
   */
  private validateRequiredFields(): void {
    const requiredFields = [
      { field: this.userId, name: 'userId' },
      { field: this.clientId, name: 'clientId' },
      { field: this.scheduleId, name: 'scheduleId' },
      { field: this.statusId, name: 'statusId' },
    ];

    for (const { field, name } of requiredFields) {
      if (!field || field.trim().length === 0) {
        throw new ValidationError(`${name} is required`);
      }
    }
  }

  /**
   * Valida que cada precio guardado corresponda a un servicio de la cita
   * @throws ValidationError si un precio no corresponde a un servicio de la cita o es inválido
   */
  private validateServicePrices(): void {
    for (const [serviceId, price] of this.servicePrices) {
      if (!this.serviceIds.includes(serviceId)) {
        throw new ValidationError('Service price does not belong to a service of this appointment');
      }
      this.validateServicePrice(price);
    }
  }

  /**
   * Valida que un precio sea una cantidad entera de centavos, cero o mayor
   * @param price - Precio en centavos
   * @throws ValidationError si el precio es negativo o no es entero
   */
  private validateServicePrice(price: number): void {
    if (!Number.isInteger(price) || price < 0) {
      throw new ValidationError('Service price must be a non-negative integer amount of cents');
    }
  }

  // Métodos lógicos de negocios

  /**
   * Confirma la cita estableciendo la fecha de confirmación
   * @throws ValidationError si la cita ya está confirmada
   */
  confirm(): void {
    if (this.confirmedAt) {
      throw new ValidationError('Appointment is already confirmed');
    }
    this.confirmedAt = new Date();
    this.updatedAt = new Date();
  }

  /**
   * Reprograma la cita a una nueva fecha y hora, opcionalmente cambiando la duración
   * @param newDateTime - Nueva fecha y hora para la cita
   * @param newDuration - Nueva duración en minutos (opcional)
   * @throws ValidationError si la nueva fecha está en el pasado o los datos son inválidos
   */
  reschedule(newDateTime: Date, newDuration?: number): void {
    if (newDateTime < new Date()) {
      throw new ValidationError('Cannot reschedule to a past date');
    }

    this.dateTime = newDateTime;
    if (newDuration) {
      this.duration = newDuration;
    }
    this.updatedAt = new Date();
    this.validate();
  }

  /**
   * Agrega un servicio a la lista de servicios de la cita
   * @param serviceId - ID del servicio a agregar
   * @throws ValidationError si el servicio ya está agregado o el ID es inválido
   */
  addService(serviceId: string): void {
    if (!serviceId || serviceId.trim().length === 0) {
      throw new ValidationError('Service ID is required');
    }

    if (this.serviceIds.includes(serviceId)) {
      throw new ValidationError('Service is already added to this appointment');
    }

    this.serviceIds.push(serviceId);
    this.servicesChanged = true;
    this.updatedAt = new Date();
  }

  /**
   * Remueve un servicio de la lista de servicios de la cita, junto con su precio guardado
   * @param serviceId - ID del servicio a remover
   * @throws ValidationError si el servicio no está en la cita
   */
  removeService(serviceId: string): void {
    const index = this.serviceIds.indexOf(serviceId);
    if (index === -1) {
      throw new ValidationError('Service not found in this appointment');
    }

    this.serviceIds.splice(index, 1);
    this.servicePrices.delete(serviceId);
    this.servicesChanged = true;
    this.updatedAt = new Date();
  }

  /**
   * Reemplaza los servicios de la cita junto con el precio de cada uno
   * @param lines - Servicios con el precio en centavos que se guarda para cada uno
   * @throws ValidationError si falta un ID de servicio, un servicio está repetido o un
   * precio es inválido. En ese caso la cita no cambia.
   */
  setServices(lines: AppointmentServiceLine[]): void {
    const serviceIds: string[] = [];
    const servicePrices = new Map<string, number>();

    for (const { serviceId, price } of lines) {
      if (!serviceId || serviceId.trim().length === 0) {
        throw new ValidationError('Service ID is required');
      }
      if (servicePrices.has(serviceId)) {
        throw new ValidationError('Service is already added to this appointment');
      }
      this.validateServicePrice(price);

      serviceIds.push(serviceId);
      servicePrices.set(serviceId, price);
    }

    this.serviceIds = serviceIds;
    this.servicePrices = servicePrices;
    this.servicesChanged = true;
    this.updatedAt = new Date();
  }

  /**
   * Actualiza el estilista asignado a la cita
   * @param stylistId - ID del nuevo estilista
   * @throws ValidationError si el ID del estilista es inválido
   */
  updateStylist(stylistId: string): void {
    if (!stylistId || stylistId.trim().length === 0) {
      throw new ValidationError('Stylist ID is required');
    }

    this.stylistId = stylistId;
    this.updatedAt = new Date();
  }

  /**
   * Actualiza la duración de la cita
   * @param newDuration - Nueva duración en minutos
   * @throws ValidationError si la nueva duración no cumple las reglas de negocio
   */
  updateDuration(newDuration: number): void {
    this.duration = newDuration;
    this.updatedAt = new Date();
    this.validateDuration();
  }

  // Métodos de consulta

  /**
   * Obtiene el precio guardado de un servicio de la cita
   * @param serviceId - ID del servicio
   * @returns El precio en centavos, o undefined si el servicio no tiene un precio guardado
   */
  getServicePrice(serviceId: string): number | undefined {
    return this.servicePrices.get(serviceId);
  }

  /**
   * Obtiene los servicios de la cita con su precio guardado
   * @returns Un elemento por servicio, en el orden de serviceIds
   * @throws Error si a algún servicio le falta el precio: una cita guardada tiene el
   * precio de cada uno de sus servicios, así que la falta es un error de programación
   */
  getServiceLines(): AppointmentServiceLine[] {
    return this.serviceIds.map((serviceId) => {
      const price = this.servicePrices.get(serviceId);
      if (price === undefined) {
        throw new Error(`Appointment ${this.id} has no stored price for service ${serviceId}`);
      }
      return { serviceId, price };
    });
  }

  /**
   * Calcula el total de la cita con los precios guardados
   * @returns El total en centavos
   * @throws Error si a algún servicio le falta el precio
   */
  getBookedTotalInCents(): number {
    return this.getServiceLines().reduce((total, line) => total + line.price, 0);
  }

  /**
   * Indica si los servicios de la cita o sus precios cambiaron desde que se creó o
   * cargó la instancia
   * @returns true si se agregó, quitó o reemplazó algún servicio
   */
  haveServicesChanged(): boolean {
    return this.servicesChanged;
  }

  /**
   * Verifica si la cita está confirmada
   * @returns true si la cita tiene fecha de confirmación, false en caso contrario
   */
  isConfirmed(): boolean {
    return this.confirmedAt !== undefined;
  }

  /**
   * Calcula la fecha y hora de finalización de la cita
   * @returns Fecha y hora cuando termina la cita
   */
  getEndTime(): Date {
    return new Date(this.dateTime.getTime() + this.duration * 60000);
  }

  /**
   * Verifica si la cita está programada en el pasado
   * @returns true si la fecha de la cita ya pasó, false en caso contrario
   */
  isInPast(): boolean {
    return this.dateTime < new Date();
  }

  /**
   * Verifica si esta cita tiene conflicto de horario con otra cita
   * @param otherAppointment - Otra cita a comparar
   * @returns true si hay conflicto de horario, false en caso contrario
   */
  hasConflictWith(otherAppointment: Appointment): boolean {
    const thisStart = this.dateTime.getTime();
    const thisEnd = this.getEndTime().getTime();
    const otherStart = otherAppointment.dateTime.getTime();
    const otherEnd = otherAppointment.getEndTime().getTime();

    return !(thisEnd <= otherStart || thisStart >= otherEnd);
  }

  /**
   * Verifica si la cita puede ser modificada (debe ser al menos 24 horas en el futuro)
   * @returns true si se puede modificar, false en caso contrario
   */
  canBeModified(): boolean {
    // Se puede modificar si son al menos 24 horas en el futuro
    const twentyFourHoursFromNow = new Date();
    twentyFourHoursFromNow.setHours(twentyFourHoursFromNow.getHours() + 24);

    return this.dateTime > twentyFourHoursFromNow;
  }

  // Métodos de gestión de estado

  /**
   * Cambia el estado de la cita a un nuevo estado específico
   * @param newStatusId - ID del nuevo estado para la cita
   * @throws ValidationError si el ID del estado no es válido
   */
  changeStatus(newStatusId: string): void {
    this.validateStatusId(newStatusId);
    this.statusId = newStatusId;
    this.updatedAt = new Date();
  }

  // Métodos de transición específicos

  /**
   * Marca la cita como confirmada, estableciendo la fecha de confirmación y cambiando el estado
   * @param confirmedStatusId - ID del estado "confirmado"
   * @param notes - Notas de confirmación (opcional)
   * @throws ValidationError si la cita ya está confirmada
   */
  markAsConfirmed(confirmedStatusId: string, notes?: string): void {
    this.confirm();
    this.changeStatus(confirmedStatusId);
    if (notes) this.confirmationNotes = notes;
  }

  /**
   * Marca la cita como cancelada, almacenando razón y tipo de cancelación
   * @param cancelledStatusId - ID del estado "cancelado"
   * @param reason - Razón de la cancelación (opcional)
   * @param cancelledByType - Tipo de cancelación: client, stylist, admin, system (opcional)
   */
  markAsCancelled(cancelledStatusId: string, reason?: string, cancelledByType?: string): void {
    this.changeStatus(cancelledStatusId);
    if (reason) this.cancellationReason = reason;
    if (cancelledByType) this.cancelledBy = cancelledByType;
  }

  /**
   * Marca la cita como completada cambiando su estado
   * @param completedStatusId - ID del estado "completado"
   */
  markAsCompleted(completedStatusId: string): void {
    this.changeStatus(completedStatusId);
  }

  /**
   * Marca la cita como en progreso cambiando su estado
   * @param inProgressStatusId - ID del estado "en progreso"
   */
  markAsInProgress(inProgressStatusId: string): void {
    this.changeStatus(inProgressStatusId);
  }

  /**
   * Marca la cita como no show (cliente no se presentó) cambiando su estado
   * @param noShowStatusId - ID del estado "no show"
   */
  markAsNoShow(noShowStatusId: string): void {
    this.changeStatus(noShowStatusId);
  }

  /**
   * Valida que el ID del estado sea válido y no esté vacío
   * @param statusId - ID del estado a validar
   * @throws ValidationError si el ID del estado es inválido o vacío
   */
  private validateStatusId(statusId: string): void {
    if (!statusId || statusId.trim().length === 0) {
      throw new ValidationError('Status ID is required');
    }
  }

  /**
   * Convierte la entidad a formato de persistencia para guardar en base de datos
   * @returns Objeto plano con todas las propiedades de la cita
   */
  toPersistence() {
    return {
      id: this.id,
      dateTime: this.dateTime,
      duration: this.duration,
      userId: this.userId,
      clientId: this.clientId,
      scheduleId: this.scheduleId,
      statusId: this.statusId,
      stylistId: this.stylistId,
      confirmedAt: this.confirmedAt,
      serviceIds: this.serviceIds,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
      cancellationReason: this.cancellationReason,
      cancelledBy: this.cancelledBy,
      confirmationNotes: this.confirmationNotes,
    };
  }
}
