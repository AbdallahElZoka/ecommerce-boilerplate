import { prisma } from '../../../shared/database/prisma.js';
import type { Payment, PaymentStatus, Prisma } from '@prisma/client';

export class PaymentRepository {
  async create(data: {
    orderId: string;
    userId: string;
    amount: number;
    currency: string;
    stripeCheckoutSessionId: string;
  }): Promise<Payment> {
    return prisma.payment.create({
      data: {
        orderId: data.orderId,
        userId: data.userId,
        amount: data.amount,
        currency: data.currency,
        stripeCheckoutSessionId: data.stripeCheckoutSessionId,
        status: 'PENDING',
      },
    });
  }

  async findByOrderId(orderId: string): Promise<Payment | null> {
    return prisma.payment.findUnique({ where: { orderId } });
  }

  async findByOrderIdForUser(orderId: string, userId: string): Promise<Payment | null> {
    return prisma.payment.findFirst({ where: { orderId, userId } });
  }

  async findByStripeSessionId(sessionId: string): Promise<Payment | null> {
    return prisma.payment.findUnique({
      where: { stripeCheckoutSessionId: sessionId },
    });
  }

  async update(
    id: string,
    data: {
      status?: PaymentStatus;
      stripeCheckoutSessionId?: string;
      stripePaymentIntentId?: string | null;
    }
  ): Promise<Payment> {
    const updateData: Prisma.PaymentUpdateInput = {};
    if (data.status !== undefined) updateData.status = data.status;
    if (data.stripeCheckoutSessionId !== undefined) {
      updateData.stripeCheckoutSessionId = data.stripeCheckoutSessionId;
    }
    if (data.stripePaymentIntentId !== undefined) {
      updateData.stripePaymentIntentId = data.stripePaymentIntentId;
    }
    return prisma.payment.update({ where: { id }, data: updateData });
  }
}

export const paymentRepository = new PaymentRepository();
