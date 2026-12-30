import { AppointmentPriceCalculator } from '../../../../../src/modules/appointments/domain/services/AppointmentPriceCalculator';
import { Service } from '../../../../../src/modules/services/domain/entities/Service';
import { StylistService } from '../../../../../src/modules/services/domain/entities/StylistService';

describe('AppointmentPriceCalculator', () => {
  const categoryId = '123e4567-e89b-12d3-a456-426614174010';
  const stylistId = '123e4567-e89b-12d3-a456-426614174020';

  const haircut = new Service(
    '123e4567-e89b-12d3-a456-426614174001',
    categoryId,
    'Corte',
    'Corte de pelo',
    30,
    0,
    2500,
  );

  // Debería usar el precio base cuando no hay asignación del estilista
  it('should use the base price when there is no stylist assignment', () => {
    expect(AppointmentPriceCalculator.priceInCents(haircut)).toBe(2500);
  });

  // Debería usar el precio propio del estilista cuando lo tiene
  it('should use the stylist custom price when there is one', () => {
    const assignment = new StylistService(stylistId, haircut.id, 3000);

    expect(AppointmentPriceCalculator.priceInCents(haircut, assignment)).toBe(3000);
  });

  // Debería usar el precio base cuando la asignación no tiene precio propio
  it('should use the base price when the assignment has no custom price', () => {
    const assignment = new StylistService(stylistId, haircut.id, null);

    expect(AppointmentPriceCalculator.priceInCents(haircut, assignment)).toBe(2500);
  });

  // Debería usar el precio propio aunque el estilista haya dejado de ofrecer el servicio
  it('should use the custom price even if the stylist no longer offers the service', () => {
    const assignment = new StylistService(stylistId, haircut.id, 3000, false);

    expect(AppointmentPriceCalculator.priceInCents(haircut, assignment)).toBe(3000);
  });
});
