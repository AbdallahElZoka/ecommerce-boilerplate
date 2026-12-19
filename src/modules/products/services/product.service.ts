import { productRepository } from '../repositories/product.repository.js';
import { AppError } from '../../../shared/errors/AppError.js';
import type { CreateProductInput, ListProductsInput } from '../models/schemas.js';

export interface ProductSnapshot {
  id: string;
  name: string;
  slug: string;
  unitPrice: number;
  stock: number;
  isActive: boolean;
}

function toMoney(value: { toString(): string } | number): number {
  return Math.round(Number(value) * 100) / 100;
}

export class ProductService {
  async list(params: ListProductsInput) {
    const { items, total } = await productRepository.list(params);
    return {
      items,
      pagination: {
        page: params.page,
        limit: params.limit,
        total,
        totalPages: Math.ceil(total / params.limit),
      },
    };
  }

  async getById(id: string) {
    const product = await productRepository.findById(id);
    if (!product || !product.isActive) throw AppError.notFound('Product not found');
    return product;
  }

  async getBySlug(slug: string) {
    const product = await productRepository.findBySlug(slug);
    if (!product || !product.isActive) throw AppError.notFound('Product not found');
    return product;
  }

  async create(input: CreateProductInput) {
    const existing = await productRepository.findBySlug(input.slug);
    if (existing) throw AppError.conflict('Product slug already exists');
    return productRepository.create(input);
  }

  /** Read-only catalog lookup for Cart. Does not reserve or decrement stock. */
  async getSnapshotsByIds(ids: string[]): Promise<ProductSnapshot[]> {
    const products = await productRepository.findByIds(ids);
    return products.map((product) => ({
      id: product.id,
      name: product.name,
      slug: product.slug,
      unitPrice: toMoney(product.price),
      stock: product.stock,
      isActive: product.isActive,
    }));
  }

  /** Called by Orders module via public interface – never direct DB */
  async checkAndReserveStock(productId: string, quantity: number): Promise<{
    productId: string;
    unitPrice: number;
    name: string;
  }> {
    const product = await productRepository.findById(productId);
    if (!product || !product.isActive) {
      throw AppError.notFound(`Product ${productId} not found`);
    }
    if (product.stock < quantity) {
      throw AppError.badRequest(`Insufficient stock for product ${product.name}`);
    }
    const reserved = await productRepository.decrementStock(productId, quantity);
    if (!reserved) {
      throw AppError.badRequest(`Could not reserve stock for ${product.name}`);
    }
    return {
      productId: product.id,
      unitPrice: toMoney(product.price),
      name: product.name,
    };
  }
}

export const productService = new ProductService();