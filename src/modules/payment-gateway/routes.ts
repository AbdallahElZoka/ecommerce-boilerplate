import { Router, type RequestHandler } from 'express';
import { paymentController } from './controllers/payment.controller.js';
import { validate } from '../../shared/middlewares/validate.js';
import {
  createCheckoutSchema,
  paymentOrderIdParamsSchema,
} from './models/schemas.js';
import { authenticate } from '../users/index.js';

/** Authenticated payment routes (mounted under API_PREFIX with JSON body parsing). */
export function createPaymentGatewayRouter(): Router {
  const router = Router();

  router.post(
    '/payments/checkout',
    authenticate,
    validate(createCheckoutSchema),
    (req, res, next) => paymentController.createCheckout(req, res, next)
  );

  router.get(
    '/payments/me/:orderId',
    authenticate,
    validate(paymentOrderIdParamsSchema, 'params'),
    (req, res, next) => paymentController.getMine(req, res, next)
  );

  return router;
}

/** Stripe webhook handler — mount with express.raw before express.json. */
export function createPaymentWebhookHandler(): RequestHandler {
  return (req, res, next) => paymentController.webhook(req, res, next);
}
