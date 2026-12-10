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
   * Calcula el total de la cita
   * @param services - Servicios incluidos en la cita
   * @param stylistAssignments - Asignaciones del estilista de la cita a esos
   * servicios. Vacío si la cita no tiene estilista o si no hay asignaciones.
   * @returns El total en centavos, la misma unidad en que se guardan los precios
   */
  static totalInCents(services: Service[], stylistAssignments: StylistService[]): number {
    return services.reduce((total, service) => {
      const assignment = stylistAssignments.find((item) => item.serviceId === service.id);
      const price = assignment ? assignment.getEffectivePrice(service.price) : service.price;
      return total + price;
    }, 0);
  }
}
