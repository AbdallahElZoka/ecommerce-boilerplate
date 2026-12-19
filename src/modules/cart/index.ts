/**
 * Public interface of the Cart module.
 * Other modules may ONLY import from this file.
 * Product reads go through productService.getSnapshotsByIds.
 * Checkout goes through orderService.create. Stock is reserved only at checkout.
 */
export { cartService } from './services/cart.service.js';
export { createCartRouter } from './routes.js';
