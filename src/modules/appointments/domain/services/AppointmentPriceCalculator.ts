import { Service } from '../../../services/domain/entities/Service';
import { StylistService } from '../../../services/domain/entities/StylistService';

/**
 * Servicio de dominio que calcula el precio de los servicios de una cita
 * @description Cada servicio vale el precio que tiene configurado el estilista
 * de la cita, si lo tiene, y si no el precio base del servicio. La regla es solo
 * de precio: usa la asignación del estilista aunque haya dejado de ofrecer el
 * servicio, y si el estilista puede atender la cita lo validan los casos de uso
 * que la crean o la modifican.
 */
export class AppointmentPriceCalculator {
  /**
   * Calcula el precio de un servicio de la cita
   * @param service - Servicio incluido en la cita
   * @param stylistAssignment - Asignación del estilista de la cita a ese servicio. Sin
   * valor si la cita no tiene estilista o si el estilista no tiene asignado el servicio.
   * @returns El precio en centavos, la misma unidad en que se guardan los precios
   */
  static priceInCents(service: Service, stylistAssignment?: StylistService | null): number {
    return stylistAssignment ? stylistAssignment.getEffectivePrice(service.price) : service.price;
  }

  /**
   * Calcula el total de la cita
   * @param services - Servicios incluidos en la cita
   * @param stylistAssignments - Asignaciones del estilista de la cita a esos
   * servicios. Vacío si la cita no tiene estilista o si no hay asignaciones.
   * @returns El total en centavos, la misma unidad en que se guardan los precios
   */
  static totalInCents(services: Service[], stylistAssignments: StylistService[]): number {
    return services.reduce((total, service) => {
      const assignment = stylistAssignments.find((item) => item.serviceId === service.id);
      return total + AppointmentPriceCalculator.priceInCents(service, assignment);
    }, 0);
  }
}
