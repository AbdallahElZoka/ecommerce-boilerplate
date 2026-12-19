import { z } from 'zod';

const MAX_QUANTITY = 100;

export const addCartItemSchema = z.object({
  productId: z.string().cuid(),
  quantity: z.coerce.number().int().min(1).max(MAX_QUANTITY),
});

export const updateCartItemSchema = z.object({
  quantity: z.coerce.number().int().min(1).max(MAX_QUANTITY),
});

export const cartItemParamsSchema = z.object({
  productId: z.string().cuid(),
});

export const checkoutCartSchema = z.object({
  shippingAddress: z
    .object({
      line1: z.string().min(1),
      line2: z.string().optional(),
      city: z.string().min(1),
      state: z.string().optional(),
      postalCode: z.string().min(1),
      country: z.string().min(2).max(2),
    })
    .optional(),
});

export type AddCartItemInput = z.infer<typeof addCartItemSchema>;
export type UpdateCartItemInput = z.infer<typeof updateCartItemSchema>;
export type CartItemParams = z.infer<typeof cartItemParamsSchema>;
export type CheckoutCartInput = z.infer<typeof checkoutCartSchema>;
