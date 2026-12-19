import { describe, it, expect } from 'vitest';
import {
  addCartItemSchema,
  updateCartItemSchema,
  checkoutCartSchema,
  cartItemParamsSchema,
} from '../src/modules/cart/models/schemas.js';

const productId = 'cjld2cjxh0000qzrmn831i7rn';

describe('Cart Zod schemas', () => {
  it('accepts a valid add-item body', () => {
    const result = addCartItemSchema.safeParse({ productId, quantity: '2' });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.quantity).toBe(2);
    }
  });

  it('rejects a non-cuid product id and quantity outside 1-100', () => {
    expect(addCartItemSchema.safeParse({ productId: 'nope', quantity: 1 }).success).toBe(false);
    expect(addCartItemSchema.safeParse({ productId, quantity: 0 }).success).toBe(false);
    expect(addCartItemSchema.safeParse({ productId, quantity: 101 }).success).toBe(false);
  });

  it('update quantity is an integer from 1 to 100', () => {
    expect(updateCartItemSchema.safeParse({ quantity: 1 }).success).toBe(true);
    expect(updateCartItemSchema.safeParse({ quantity: 100 }).success).toBe(true);
    expect(updateCartItemSchema.safeParse({ quantity: 0 }).success).toBe(false);
    expect(updateCartItemSchema.safeParse({}).success).toBe(false);
  });

  it('item params require a cuid product id', () => {
    expect(cartItemParamsSchema.safeParse({ productId }).success).toBe(true);
    expect(cartItemParamsSchema.safeParse({ productId: 'abc' }).success).toBe(false);
  });

  it('checkout allows an empty body', () => {
    expect(checkoutCartSchema.safeParse({}).success).toBe(true);
  });

  it('checkout accepts a shipping address and rejects a bad country code', () => {
    const address = {
      line1: '1 Main St',
      city: 'Cairo',
      postalCode: '11511',
      country: 'EG',
    };
    expect(checkoutCartSchema.safeParse({ shippingAddress: address }).success).toBe(true);
    expect(
      checkoutCartSchema.safeParse({ shippingAddress: { ...address, country: 'EGY' } }).success
    ).toBe(false);
  });
});
