import Stripe from 'stripe';
import { env } from '../../../config/env.js';
import { AppError } from '../../../shared/errors/AppError.js';
import { orderService } from '../../orders/index.js';
import { paymentRepository } from '../repositories/payment.repository.js';
import type { CreateCheckoutInput } from '../models/schemas.js';

function getStripe(): Stripe {
  return new Stripe(env.STRIPE_SECRET_KEY);
}

function toCents(amount: number): number {
  return Math.round(amount * 100);
}

function serializePayment(payment: {
  id: string;
  orderId: string;
  amount: { toString(): string } | number;
  currency: string;
  status: string;
  stripeCheckoutSessionId: string;
  stripePaymentIntentId: string | null;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: payment.id,
    orderId: payment.orderId,
    amount: Number(payment.amount),
    currency: payment.currency,
    status: payment.status,
    stripeCheckoutSessionId: payment.stripeCheckoutSessionId,
    stripePaymentIntentId: payment.stripePaymentIntentId,
    createdAt: payment.createdAt,
    updatedAt: payment.updatedAt,
  };
}

export class PaymentService {
  async createCheckout(userId: string, input: CreateCheckoutInput) {
    const order = await orderService.getForUser(input.orderId, userId);

    if (order.status !== 'PENDING') {
      throw AppError.badRequest('Order is not payable');
    }

    const amount = Number(order.totalAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw AppError.badRequest('Order total must be greater than zero');
    }

    const existing = await paymentRepository.findByOrderId(order.id);

    if (existing?.status === 'SUCCEEDED') {
      throw AppError.conflict('Payment already completed');
    }

    const stripe = getStripe();

    if (existing && existing.status === 'PENDING') {
      try {
        const session = await stripe.checkout.sessions.retrieve(
          existing.stripeCheckoutSessionId
        );
        if (session.status === 'open' && session.url) {
          return {
            paymentId: existing.id,
            checkoutUrl: session.url,
            sessionId: session.id,
            status: existing.status,
          };
        }
      } catch {
        // Session missing or unusable — create a fresh one below.
      }
    }

    let session: Stripe.Checkout.Session;
    try {
      session = await stripe.checkout.sessions.create({
        mode: 'payment',
        success_url: env.STRIPE_SUCCESS_URL,
        cancel_url: env.STRIPE_CANCEL_URL,
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: env.STRIPE_CURRENCY,
              unit_amount: toCents(amount),
              product_data: {
                name: `Order ${order.id}`,
              },
            },
          },
        ],
        metadata: {
          orderId: order.id,
          userId,
          ...(existing ? { paymentId: existing.id } : {}),
        },
        client_reference_id: order.id,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Payment provider error';
      throw new AppError(message, 502, 'INTERNAL_ERROR');
    }

    if (!session.url) {
      throw new AppError('Stripe did not return a checkout URL', 502, 'INTERNAL_ERROR');
    }

    let payment;
    if (existing) {
      payment = await paymentRepository.update(existing.id, {
        status: 'PENDING',
        stripeCheckoutSessionId: session.id,
        stripePaymentIntentId:
          typeof session.payment_intent === 'string' ? session.payment_intent : null,
      });
    } else {
      payment = await paymentRepository.create({
        orderId: order.id,
        userId,
        amount,
        currency: env.STRIPE_CURRENCY,
        stripeCheckoutSessionId: session.id,
      });

      try {
        await stripe.checkout.sessions.update(session.id, {
          metadata: {
            orderId: order.id,
            userId,
            paymentId: payment.id,
          },
        });
      } catch {
        // Metadata enrichment is best-effort; webhook can still use client_reference_id / orderId.
      }
    }

    return {
      paymentId: payment.id,
      checkoutUrl: session.url,
      sessionId: session.id,
      status: payment.status,
    };
  }

  async getForUserOrder(orderId: string, userId: string) {
    // Ensure the caller owns the order (404 when not found / not owned)
    await orderService.getForUser(orderId, userId);

    const payment = await paymentRepository.findByOrderIdForUser(orderId, userId);
    if (!payment) throw AppError.notFound('Payment not found');
    return serializePayment(payment);
  }

  async handleWebhook(rawBody: Buffer, signature: string | undefined) {
    if (!signature) {
      throw AppError.badRequest('Missing Stripe signature');
    }

    const stripe = getStripe();
    let event: Stripe.Event;

    try {
      event = stripe.webhooks.constructEvent(
        rawBody,
        signature,
        env.STRIPE_WEBHOOK_SECRET
      );
    } catch {
      throw AppError.badRequest('Invalid webhook signature');
    }

    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object as Stripe.Checkout.Session;
        await this.onCheckoutCompleted(session);
        break;
      }
      case 'checkout.session.expired': {
        const session = event.data.object as Stripe.Checkout.Session;
        await this.onCheckoutExpired(session);
        break;
      }
      case 'checkout.session.async_payment_failed': {
        const session = event.data.object as Stripe.Checkout.Session;
        await this.onCheckoutFailed(session);
        break;
      }
      default:
        break;
    }

    return { received: true };
  }

  private async onCheckoutCompleted(session: Stripe.Checkout.Session) {
    const payment = await this.resolvePayment(session);
    if (!payment) return;
    if (payment.status === 'SUCCEEDED') return;

    const paymentIntentId =
      typeof session.payment_intent === 'string'
        ? session.payment_intent
        : session.payment_intent?.id ?? null;

    await paymentRepository.update(payment.id, {
      status: 'SUCCEEDED',
      stripePaymentIntentId: paymentIntentId,
    });

    await orderService.markConfirmed(payment.orderId);
  }

  private async onCheckoutExpired(session: Stripe.Checkout.Session) {
    const payment = await this.resolvePayment(session);
    if (!payment || payment.status === 'SUCCEEDED') return;
    await paymentRepository.update(payment.id, { status: 'EXPIRED' });
  }

  private async onCheckoutFailed(session: Stripe.Checkout.Session) {
    const payment = await this.resolvePayment(session);
    if (!payment || payment.status === 'SUCCEEDED') return;
    await paymentRepository.update(payment.id, { status: 'FAILED' });
  }

  private async resolvePayment(session: Stripe.Checkout.Session) {
    const bySession = await paymentRepository.findByStripeSessionId(session.id);
    if (bySession) return bySession;

    const orderId = session.metadata?.orderId ?? session.client_reference_id;
    if (!orderId) return null;
    return paymentRepository.findByOrderId(orderId);
  }
}

export const paymentService = new PaymentService();
