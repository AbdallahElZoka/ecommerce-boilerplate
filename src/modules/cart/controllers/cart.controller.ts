import type { Request, Response, NextFunction } from 'express';
import { cartService } from '../services/cart.service.js';
import type { AddCartItemInput, CheckoutCartInput, UpdateCartItemInput } from '../models/schemas.js';

function requireUser(req: Request, res: Response): req is Request & { user: NonNullable<Request['user']> } {
  if (!req.user) {
    res.status(401).json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Auth required' } });
    return false;
  }
  return true;
}

export class CartController {
  async get(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!requireUser(req, res)) return;
      const cart = await cartService.getForUser(req.user.id);
      res.json({ success: true, data: cart });
    } catch (err) {
      next(err);
    }
  }

  async addItem(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!requireUser(req, res)) return;
      const input = req.body as AddCartItemInput;
      const cart = await cartService.addItem(req.user.id, input);
      res.status(201).json({ success: true, data: cart });
    } catch (err) {
      next(err);
    }
  }

  async updateItem(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!requireUser(req, res)) return;
      const input = req.body as UpdateCartItemInput;
      const cart = await cartService.updateItem(req.user.id, req.params.productId!, input.quantity);
      res.json({ success: true, data: cart });
    } catch (err) {
      next(err);
    }
  }

  async removeItem(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!requireUser(req, res)) return;
      const cart = await cartService.removeItem(req.user.id, req.params.productId!);
      res.json({ success: true, data: cart });
    } catch (err) {
      next(err);
    }
  }

  async clear(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!requireUser(req, res)) return;
      const cart = await cartService.clear(req.user.id);
      res.json({ success: true, data: cart });
    } catch (err) {
      next(err);
    }
  }

  async checkout(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!requireUser(req, res)) return;
      const input = req.body as CheckoutCartInput;
      const order = await cartService.checkout(req.user.id, input);
      res.status(201).json({ success: true, data: order });
    } catch (err) {
      next(err);
    }
  }
}

export const cartController = new CartController();
