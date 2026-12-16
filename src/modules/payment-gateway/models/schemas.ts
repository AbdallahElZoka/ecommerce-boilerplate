import { z } from 'zod';

export const createCheckoutSchema = z.object({
  orderId: z.string().cuid(),
});

export type CreateCheckoutInput = z.infer<typeof createCheckoutSchema>;

export const paymentOrderIdParamsSchema = z.object({
  orderId: z.string().cuid(),
});

export type PaymentOrderIdParams = z.infer<typeof paymentOrderIdParamsSchema>;
