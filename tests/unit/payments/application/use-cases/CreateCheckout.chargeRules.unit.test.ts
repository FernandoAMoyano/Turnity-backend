import { CreateCheckout } from '../../../../../src/modules/payments/application/use-cases/CreateCheckout';
import { AppointmentChargeGuard } from '../../../../../src/modules/payments/application/services/AppointmentChargeGuard';
import { IGatewayAwarePaymentRepository } from '../../../../../src/modules/payments/domain/repositories/IPaymentGatewayLookup';
import { Appointment } from '../../../../../src/modules/appointments/domain/entities/Appointment';
import { IAppointmentRepository } from '../../../../../src/modules/appointments/domain/repositories/IAppointmentRepository';
import { IAppointmentStatusRepository } from '../../../../../src/modules/appointments/domain/repositories/IAppointmentStatusRepository';
import { PaymentGatewayError } from '../../../../../src/modules/payments/domain/gateways/PaymentGatewayError';
import { FakePaymentGateway } from '../../fakes/FakePaymentGateway';
import {
  Payment,
  PaymentProps,
  PaymentStatusEnum,
  PaymentMethodEnum,
  PaymentProviderEnum,
} from '../../../../../src/modules/payments/domain/entities/Payment';
import { BusinessRuleError } from '../../../../../src/shared/exceptions/BusinessRuleError';
import { ConflictError } from '../../../../../src/shared/exceptions/ConflictError';

describe('CreateCheckout Use Case - Reglas de cobro', () => {
  let createCheckout: CreateCheckout;
  let mockPaymentRepository: jest.Mocked<IGatewayAwarePaymentRepository>;
  let mockAppointmentRepository: jest.Mocked<IAppointmentRepository>;
  let mockAppointmentStatusRepository: jest.Mocked<IAppointmentStatusRepository>;
  let fakeGateway: FakePaymentGateway;

  const appointmentId = '123e4567-e89b-12d3-a456-426614174001';
  const statusId = '123e4567-e89b-12d3-a456-426614174002';
  const stylistId = '123e4567-e89b-12d3-a456-426614174010';
  const clientId = '123e4567-e89b-12d3-a456-426614174011';
  const scheduleId = '123e4567-e89b-12d3-a456-426614174020';
  const adminId = '123e4567-e89b-12d3-a456-426614174099';

  const haircutId = '123e4567-e89b-12d3-a456-426614174031';
  const coloringId = '123e4567-e89b-12d3-a456-426614174032';

  /**
   * Cita con corte y color, con los precios guardados en centavos
   */
  const bookedAppointment = (
    overrides: {
      stylistId?: string;
      serviceIds?: string[];
      servicePrices?: Record<string, number>;
    } = {},
  ): Appointment => {
    const booking = {
      stylistId,
      serviceIds: [haircutId, coloringId],
      servicePrices: { [haircutId]: 2500, [coloringId]: 6000 },
      ...overrides,
    };

    return Appointment.fromPersistence(
      appointmentId,
      new Date('2026-01-15T10:00:00.000Z'),
      120,
      clientId,
      clientId,
      scheduleId,
      statusId,
      booking.stylistId,
      undefined,
      booking.serviceIds,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      booking.servicePrices,
    );
  };

  const dto = { appointmentId };

  const minutesAgo = (minutes: number): Date => new Date(Date.now() - minutes * 60_000);

  /**
   * Pago de pasarela PENDING cuyo checkout venció hace una hora
   */
  const expiredCheckout = (overrides: Partial<PaymentProps> = {}): Payment =>
    new Payment({
      id: 'expired-payment-id',
      amount: 85,
      status: PaymentStatusEnum.PENDING,
      method: null,
      paymentDate: null,
      appointmentId,
      provider: PaymentProviderEnum.MERCADO_PAGO,
      idempotencyKey: 'expired-key',
      checkoutUrl: 'https://checkout.example/expired',
      gatewayPreferenceId: 'expired-preference-id',
      checkoutExpiresAt: minutesAgo(60),
      createdAt: minutesAgo(90),
      updatedAt: minutesAgo(90),
      ...overrides,
    });

  beforeEach(() => {
    mockPaymentRepository = {
      save: jest.fn(),
      findById: jest.fn(),
      findByAppointmentId: jest.fn(),
      findAll: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      getStatistics: jest.fn(),
      getTotalByAppointment: jest.fn(),
      findByGatewayPaymentId: jest.fn(),
      findByIdempotencyKey: jest.fn(),
    };

    mockAppointmentRepository = {
      findById: jest.fn(),
    } as unknown as jest.Mocked<IAppointmentRepository>;

    mockAppointmentStatusRepository = {
      findById: jest.fn(),
    } as unknown as jest.Mocked<IAppointmentStatusRepository>;

    fakeGateway = new FakePaymentGateway();

    mockAppointmentRepository.findById.mockResolvedValue(bookedAppointment());
    mockAppointmentStatusRepository.findById.mockResolvedValue({
      id: statusId,
      name: 'CONFIRMED',
      description: '',
    } as any);
    mockPaymentRepository.findByAppointmentId.mockResolvedValue([]);
    mockPaymentRepository.findByIdempotencyKey.mockResolvedValue(null);
    mockPaymentRepository.save.mockImplementation(async (payment: Payment) => payment);
    mockPaymentRepository.update.mockImplementation(async (payment: Payment) => payment);

    createCheckout = new CreateCheckout(
      mockPaymentRepository,
      mockAppointmentRepository,
      mockAppointmentStatusRepository,
      fakeGateway,
      new AppointmentChargeGuard(mockPaymentRepository, fakeGateway),
    );
  });

  describe('Monto calculado por el servidor', () => {
    // Debería cobrar la suma de los precios guardados convertida a la unidad monetaria base
    it('should charge the sum of the stored prices in the base currency unit', async () => {
      const result = await createCheckout.execute(dto, adminId, 'ADMIN');

      expect(fakeGateway.createCheckoutCalls[0].amount).toBe(85);
      expect(mockPaymentRepository.save.mock.calls[0][0].amount).toBe(85);
      expect(result.dto.amount).toBe(85);
    });

    // Debería cobrar el precio propio del estilista que se guardó al reservar
    it('should charge the stylist custom price stored when booking', async () => {
      mockAppointmentRepository.findById.mockResolvedValue(
        bookedAppointment({ servicePrices: { [haircutId]: 2500, [coloringId]: 7000 } }),
      );

      const result = await createCheckout.execute(dto, adminId, 'ADMIN');

      expect(fakeGateway.createCheckoutCalls[0].amount).toBe(95);
      expect(result.dto.amount).toBe(95);
    });

    // Debería cobrar los precios guardados aunque la cita no tenga estilista
    it('should charge the stored prices when the appointment has no stylist', async () => {
      mockAppointmentRepository.findById.mockResolvedValue(
        bookedAppointment({ stylistId: undefined }),
      );

      const result = await createCheckout.execute(dto, adminId, 'ADMIN');

      expect(result.dto.amount).toBe(85);
    });

    // Debería lanzar BusinessRuleError si la cita no tiene servicios que cobrar
    it('should throw BusinessRuleError when the appointment has no services to charge', async () => {
      mockAppointmentRepository.findById.mockResolvedValue(
        bookedAppointment({ serviceIds: [], servicePrices: {} }),
      );

      await expect(createCheckout.execute(dto, adminId, 'ADMIN')).rejects.toThrow(
        BusinessRuleError,
      );
      expect(mockPaymentRepository.save).not.toHaveBeenCalled();
      expect(fakeGateway.createCheckoutCalls).toHaveLength(0);
    });

    // Debería fallar sin guardar el pago si a un servicio de la cita le falta el precio guardado
    it('should fail without saving a payment when a service has no stored price', async () => {
      mockAppointmentRepository.findById.mockResolvedValue(
        bookedAppointment({ servicePrices: { [haircutId]: 2500 } }),
      );

      await expect(createCheckout.execute(dto, adminId, 'ADMIN')).rejects.toThrow(
        `Appointment ${appointmentId} has no stored price for service ${coloringId}`,
      );
      expect(mockPaymentRepository.save).not.toHaveBeenCalled();
      expect(fakeGateway.createCheckoutCalls).toHaveLength(0);
    });

    // Debería guardar y devolver el vencimiento informado por la pasarela
    it('should store and return the expiration reported by the gateway', async () => {
      const result = await createCheckout.execute(dto, adminId, 'ADMIN');

      const [updatedPayment] = mockPaymentRepository.update.mock.calls[0];
      expect(updatedPayment.checkoutExpiresAt).toEqual(fakeGateway.checkoutResult.expiresAt);
      expect(result.dto.expiresAt).toEqual(fakeGateway.checkoutResult.expiresAt);
    });
  });

  describe('Cobro único por cita', () => {
    // Debería lanzar ConflictError si la cita ya tiene un pago manual completado
    it('should throw ConflictError when the appointment already has a completed manual payment', async () => {
      const manualPayment = Payment.create('manual-payment-id', 85, appointmentId);
      manualPayment.markAsCompleted(PaymentMethodEnum.CASH);
      mockPaymentRepository.findByAppointmentId.mockResolvedValue([manualPayment]);

      await expect(createCheckout.execute(dto, adminId, 'ADMIN')).rejects.toThrow(
        'This appointment already has a completed payment',
      );
      expect(mockPaymentRepository.save).not.toHaveBeenCalled();
      expect(fakeGateway.createCheckoutCalls).toHaveLength(0);
    });

    // Debería permitir el checkout si el pago anterior fue reembolsado
    it('should allow a checkout when the previous payment was refunded', async () => {
      const refundedPayment = Payment.create('refunded-payment-id', 85, appointmentId);
      refundedPayment.markAsCompleted(PaymentMethodEnum.CASH);
      refundedPayment.refund('Turno reprogramado');
      mockPaymentRepository.findByAppointmentId.mockResolvedValue([refundedPayment]);

      const result = await createCheckout.execute(dto, adminId, 'ADMIN');

      expect(result.created).toBe(true);
    });

    // Debería permitir el checkout si el checkout anterior de pasarela falló
    it('should allow a checkout when the previous gateway checkout failed', async () => {
      mockPaymentRepository.findByAppointmentId.mockResolvedValue([
        expiredCheckout({ status: PaymentStatusEnum.FAILED }),
      ]);

      const result = await createCheckout.execute(dto, adminId, 'ADMIN');

      expect(result.created).toBe(true);
      expect(fakeGateway.findByExternalReferenceCalls).toHaveLength(0);
    });
  });

  describe('Checkouts vencidos', () => {
    // Debería marcar FAILED un checkout vencido sin pago en la pasarela y abrir uno nuevo
    it('should mark an expired checkout without a gateway payment as FAILED and open a new one', async () => {
      const expired = expiredCheckout();
      mockPaymentRepository.findByAppointmentId.mockResolvedValue([expired]);

      const result = await createCheckout.execute(dto, adminId, 'ADMIN');

      expect(fakeGateway.findByExternalReferenceCalls).toEqual(['expired-payment-id']);
      expect(expired.status).toBe(PaymentStatusEnum.FAILED);
      expect(expired.failureReason).toBe(
        'Checkout expired without a payment at the payment gateway',
      );
      expect(mockPaymentRepository.update).toHaveBeenCalledWith(expired);
      expect(result.created).toBe(true);
      expect(result.dto.paymentId).not.toBe('expired-payment-id');
    });

    // Debería completar el pago y lanzar ConflictError si la pasarela tiene un pago aprobado
    it('should complete the payment and throw ConflictError when the gateway has an approved payment', async () => {
      const expired = expiredCheckout();
      mockPaymentRepository.findByAppointmentId.mockResolvedValue([expired]);
      fakeGateway.paymentsByExternalReference.set('expired-payment-id', {
        gatewayPaymentId: '181041671799',
        status: 'approved',
        externalReference: 'expired-payment-id',
      });

      await expect(createCheckout.execute(dto, adminId, 'ADMIN')).rejects.toThrow(
        'This appointment already has a completed payment',
      );
      expect(expired.status).toBe(PaymentStatusEnum.COMPLETED);
      expect(expired.gatewayPaymentId).toBe('181041671799');
      expect(mockPaymentRepository.update).toHaveBeenCalledWith(expired);
      expect(mockPaymentRepository.save).not.toHaveBeenCalled();
    });

    // Debería mantener el bloqueo si la pasarela tiene un pago todavía en proceso
    it('should keep blocking when the gateway has a payment still in process', async () => {
      const expired = expiredCheckout();
      mockPaymentRepository.findByAppointmentId.mockResolvedValue([expired]);
      fakeGateway.paymentsByExternalReference.set('expired-payment-id', {
        gatewayPaymentId: '181041671799',
        status: 'in_process',
      });

      await expect(createCheckout.execute(dto, adminId, 'ADMIN')).rejects.toThrow(
        'There is already a pending checkout for this appointment',
      );
      expect(expired.status).toBe(PaymentStatusEnum.PENDING);
      expect(expired.gatewayStatus).toBe('in_process');
      expect(mockPaymentRepository.update).toHaveBeenCalledWith(expired);
      expect(mockPaymentRepository.save).not.toHaveBeenCalled();
    });

    // Debería consultar por identificador cuando el pago local ya lo tiene
    it('should look up by gateway payment id when the local payment already has one', async () => {
      const expired = expiredCheckout({ gatewayPaymentId: '181041671799' });
      mockPaymentRepository.findByAppointmentId.mockResolvedValue([expired]);
      fakeGateway.paymentSnapshots.set('181041671799', {
        gatewayPaymentId: '181041671799',
        status: 'rejected',
        statusDetail: 'cc_rejected_insufficient_amount',
      });

      const result = await createCheckout.execute(dto, adminId, 'ADMIN');

      expect(fakeGateway.getPaymentCalls).toEqual(['181041671799']);
      expect(fakeGateway.findByExternalReferenceCalls).toHaveLength(0);
      expect(expired.status).toBe(PaymentStatusEnum.FAILED);
      expect(result.created).toBe(true);
    });

    // No debería liberar el checkout si la pasarela falla al revisarlo
    it('should not release the checkout when the gateway fails while checking it', async () => {
      const expired = expiredCheckout();
      mockPaymentRepository.findByAppointmentId.mockResolvedValue([expired]);
      fakeGateway.findByExternalReferenceError = new PaymentGatewayError('HTTP 503', 503);

      await expect(createCheckout.execute(dto, adminId, 'ADMIN')).rejects.toMatchObject({
        statusCode: 502,
        message:
          'The payment gateway did not respond while checking an expired checkout for this appointment. Please try again later.',
      });
      expect(expired.status).toBe(PaymentStatusEnum.PENDING);
      expect(mockPaymentRepository.update).not.toHaveBeenCalled();
      expect(mockPaymentRepository.save).not.toHaveBeenCalled();
    });

    // No debería consultar a la pasarela mientras no pase el margen de espera
    it('should not check with the gateway before the grace period is over', async () => {
      mockPaymentRepository.findByAppointmentId.mockResolvedValue([
        expiredCheckout({ checkoutExpiresAt: minutesAgo(2) }),
      ]);

      await expect(createCheckout.execute(dto, adminId, 'ADMIN')).rejects.toThrow(ConflictError);
      expect(fakeGateway.findByExternalReferenceCalls).toHaveLength(0);
      expect(fakeGateway.getPaymentCalls).toHaveLength(0);
    });
  });

  describe('Fallo de la pasarela al crear el checkout', () => {
    // Debería responder 502 con el mensaje de credenciales ante un 401 del proveedor
    it('should respond 502 with the credentials message on a provider 401', async () => {
      fakeGateway.createCheckoutError = new PaymentGatewayError('HTTP 401', 401);

      await expect(createCheckout.execute(dto, adminId, 'ADMIN')).rejects.toMatchObject({
        statusCode: 502,
        message:
          'The payment gateway rejected the credentials configured on this server. Check the payment gateway configuration.',
      });
    });

    // Debería responder 502 sin invitar a reintentar ante otro 4xx del proveedor
    it('should respond 502 without suggesting a retry on another provider 4xx', async () => {
      fakeGateway.createCheckoutError = new PaymentGatewayError('HTTP 400', 400);

      await expect(createCheckout.execute(dto, adminId, 'ADMIN')).rejects.toMatchObject({
        statusCode: 502,
        message: 'The payment gateway rejected the checkout creation.',
      });
    });

    // Debería responder 502 invitando a reintentar ante un 5xx del proveedor
    it('should respond 502 suggesting a retry on a provider 5xx', async () => {
      fakeGateway.createCheckoutError = new PaymentGatewayError('HTTP 503', 503);

      await expect(createCheckout.execute(dto, adminId, 'ADMIN')).rejects.toMatchObject({
        statusCode: 502,
        message: 'The payment gateway rejected the checkout creation. Please try again later.',
      });
    });
  });
});
