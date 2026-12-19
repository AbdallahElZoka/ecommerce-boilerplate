import type { Request, Response, NextFunction } from 'express';
import { paymentService } from '../services/payment.service.js';
import type { CreateCheckoutInput } from '../models/schemas.js';

export class PaymentController {
  async createCheckout(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          error: { code: 'UNAUTHORIZED', message: 'Auth required' },
        });
        return;
      }
      const input = req.body as CreateCheckoutInput;
      const result = await paymentService.createCheckout(req.user.id, input);
      res.status(201).json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }

  async getMine(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          error: { code: 'UNAUTHORIZED', message: 'Auth required' },
        });
        return;
      }
      const payment = await paymentService.getForUserOrder(req.params.orderId!, req.user.id);
      res.json({ success: true, data: payment });
    } catch (err) {
      next(err);
    }
  }

  async webhook(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const signature = req.headers['stripe-signature'];
      const sig = Array.isArray(signature) ? signature[0] : signature;
      const rawBody = Buffer.isBuffer(req.body)
        ? req.body
        : Buffer.from(typeof req.body === 'string' ? req.body : '');

      const result = await paymentService.handleWebhook(rawBody, sig);
      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }
}

export const paymentController = new PaymentController();
