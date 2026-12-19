import { Router } from 'express';
import { cartController } from './controllers/cart.controller.js';
import { validate } from '../../shared/middlewares/validate.js';
import {
  addCartItemSchema,
  cartItemParamsSchema,
  checkoutCartSchema,
  updateCartItemSchema,
} from './models/schemas.js';
import { authenticate } from '../users/index.js';

export function createCartRouter(): Router {
  const router = Router();

  router.get('/cart', authenticate, (req, res, next) => cartController.get(req, res, next));

  router.post(
    '/cart/items',
    authenticate,
    validate(addCartItemSchema),
    (req, res, next) => cartController.addItem(req, res, next)
  );

  router.patch(
    '/cart/items/:productId',
    authenticate,
    validate(cartItemParamsSchema, 'params'),
    validate(updateCartItemSchema),
    (req, res, next) => cartController.updateItem(req, res, next)
  );

  router.delete(
    '/cart/items/:productId',
    authenticate,
    validate(cartItemParamsSchema, 'params'),
    (req, res, next) => cartController.removeItem(req, res, next)
  );

  router.delete('/cart', authenticate, (req, res, next) => cartController.clear(req, res, next));

  router.post(
    '/cart/checkout',
    authenticate,
    validate(checkoutCartSchema),
    (req, res, next) => cartController.checkout(req, res, next)
  );

  return router;
}
