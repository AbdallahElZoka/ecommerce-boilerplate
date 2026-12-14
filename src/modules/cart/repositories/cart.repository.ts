import { prisma } from '../../../shared/database/prisma.js';
import type { Cart, CartItem } from '@prisma/client';

export type CartWithItems = Cart & { items: CartItem[] };

export class CartRepository {
  async findByUserId(userId: string): Promise<CartWithItems | null> {
    return prisma.cart.findUnique({
      where: { userId },
      include: { items: { orderBy: { createdAt: 'asc' } } },
    });
  }

  async createForUser(userId: string): Promise<CartWithItems> {
    return prisma.cart.create({
      data: { userId },
      include: { items: true },
    });
  }

  async upsertItem(cartId: string, productId: string, quantity: number): Promise<CartItem> {
    return prisma.cartItem.upsert({
      where: { cartId_productId: { cartId, productId } },
      create: { cartId, productId, quantity },
      update: { quantity },
    });
  }

  async removeItem(cartId: string, productId: string): Promise<boolean> {
    const result = await prisma.cartItem.deleteMany({
      where: { cartId, productId },
    });
    return result.count === 1;
  }

  async clearItems(cartId: string): Promise<void> {
    await prisma.cartItem.deleteMany({ where: { cartId } });
  }
}

export const cartRepository = new CartRepository();
