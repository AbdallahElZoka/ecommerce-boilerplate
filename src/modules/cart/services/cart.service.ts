import { cartRepository, type CartWithItems } from '../repositories/cart.repository.js';
import { productService } from '../../products/index.js';
import { orderService } from '../../orders/index.js';
import { AppError } from '../../../shared/errors/AppError.js';
import type { AddCartItemInput, CheckoutCartInput } from '../models/schemas.js';

const MAX_QUANTITY = 100;

export interface CartLine {
  productId: string;
  name: string | null;
  slug: string | null;
  unitPrice: number | null;
  quantity: number;
  lineTotal: number | null;
  available: boolean;
}

export interface CartView {
  id: string | null;
  items: CartLine[];
  itemCount: number;
  subtotal: number;
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

export class CartService {
  async getForUser(userId: string): Promise<CartView> {
    const cart = await cartRepository.findByUserId(userId);
    return this.toView(cart);
  }

  async addItem(userId: string, input: AddCartItemInput): Promise<CartView> {
    const snapshot = await this.findSnapshot(input.productId);
    if (!snapshot || !snapshot.isActive) {
      throw AppError.notFound('Product not found');
    }

    let cart = await cartRepository.findByUserId(userId);
    if (!cart) {
      cart = await cartRepository.createForUser(userId);
    }

    const existing = cart.items.find((item) => item.productId === input.productId);
    const nextQuantity = (existing?.quantity ?? 0) + input.quantity;
    this.assertQuantityAllowed(nextQuantity, snapshot.stock, snapshot.name);

    await cartRepository.upsertItem(cart.id, input.productId, nextQuantity);
    return this.getForUser(userId);
  }

  async updateItem(userId: string, productId: string, quantity: number): Promise<CartView> {
    const cart = await this.requireCart(userId);
    const line = cart.items.find((item) => item.productId === productId);
    if (!line) throw AppError.notFound('Cart item not found');

    const snapshot = await this.findSnapshot(productId);
    if (!snapshot || !snapshot.isActive) {
      throw AppError.badRequest('Product is no longer available');
    }
    this.assertQuantityAllowed(quantity, snapshot.stock, snapshot.name);

    await cartRepository.upsertItem(cart.id, productId, quantity);
    return this.getForUser(userId);
  }

  async removeItem(userId: string, productId: string): Promise<CartView> {
    const cart = await this.requireCart(userId);
    const removed = await cartRepository.removeItem(cart.id, productId);
    if (!removed) throw AppError.notFound('Cart item not found');
    return this.getForUser(userId);
  }

  async clear(userId: string): Promise<CartView> {
    const cart = await this.requireCart(userId);
    await cartRepository.clearItems(cart.id);
    return this.getForUser(userId);
  }

  async checkout(userId: string, input: CheckoutCartInput) {
    const cart = await cartRepository.findByUserId(userId);
    if (!cart || cart.items.length === 0) {
      throw AppError.badRequest('Cart is empty');
    }

    const order = await orderService.create(userId, {
      items: cart.items.map((item) => ({
        productId: item.productId,
        quantity: item.quantity,
      })),
      shippingAddress: input.shippingAddress,
    });

    await cartRepository.clearItems(cart.id);
    return order;
  }

  private async requireCart(userId: string): Promise<CartWithItems> {
    const cart = await cartRepository.findByUserId(userId);
    if (!cart) throw AppError.notFound('Cart not found');
    return cart;
  }

  private async findSnapshot(productId: string) {
    const [snapshot] = await productService.getSnapshotsByIds([productId]);
    return snapshot;
  }

  private assertQuantityAllowed(quantity: number, stock: number, productName: string): void {
    if (quantity > MAX_QUANTITY) {
      throw AppError.badRequest('Quantity cannot exceed 100');
    }
    if (quantity > stock) {
      throw AppError.badRequest(`Insufficient stock for product ${productName}`);
    }
  }

  private async toView(cart: CartWithItems | null): Promise<CartView> {
    if (!cart) {
      return { id: null, items: [], itemCount: 0, subtotal: 0 };
    }

    const snapshots = await productService.getSnapshotsByIds(cart.items.map((item) => item.productId));
    const byId = new Map(snapshots.map((snapshot) => [snapshot.id, snapshot]));

    let subtotal = 0;
    let itemCount = 0;

    const items: CartLine[] = cart.items.map((item) => {
      const snapshot = byId.get(item.productId);
      const available = Boolean(snapshot?.isActive);
      const unitPrice = snapshot ? snapshot.unitPrice : null;
      const lineTotal = unitPrice === null ? null : roundMoney(unitPrice * item.quantity);
      if (available && lineTotal !== null) {
        subtotal += lineTotal;
      }
      itemCount += item.quantity;
      return {
        productId: item.productId,
        name: snapshot?.name ?? null,
        slug: snapshot?.slug ?? null,
        unitPrice,
        quantity: item.quantity,
        lineTotal,
        available,
      };
    });

    return {
      id: cart.id,
      items,
      itemCount,
      subtotal: roundMoney(subtotal),
    };
  }
}

export const cartService = new CartService();
