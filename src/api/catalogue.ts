"use client";

// Catalogue endpoints: tax groups, categories and products.
// Page: /owner?tab=catalogue (reads are open to any signed-in user so the till
// can cache its working set; writes are owner-only on the API).

import { apiRequest } from "./client";
import { keys } from "./keys";
import { useApiMutation, useApiQuery, useInvalidateApi } from "./query";
import {
  bulkAssignResponseSchema,
  bulkAssignTaxBodySchema,
  categoriesResponseSchema,
  categoryListSchema,
  categoryResponseSchema,
  createCategoryBodySchema,
  createTaxGroupBodySchema,
  deleteResponseSchema,
  productBodySchema,
  productListSchema,
  productResponseSchema,
  productsResponseSchema,
  taxGroupListSchema,
  taxGroupResponseSchema,
  taxGroupsResponseSchema,
  updateProductBodySchema,
  type BulkAssignTaxBody,
  type CategoryDto,
  type CreateCategoryBody,
  type CreateTaxGroupBody,
  type DeleteResponse,
  type ProductBody,
  type ProductDto,
  type TaxGroupDto,
  type UpdateProductBody,
} from "./schemas";

// ------------------------------------------------------------------ fetchers

export function fetchTaxGroups(signal?: AbortSignal): Promise<TaxGroupDto[]> {
  return apiRequest({ method: "GET", path: "/api/catalogue/tax-groups", responseSchema: taxGroupsResponseSchema, signal }).then(
    (response) => response.taxGroups,
  );
}

export function fetchCategories(signal?: AbortSignal): Promise<CategoryDto[]> {
  return apiRequest({ method: "GET", path: "/api/catalogue/categories", responseSchema: categoriesResponseSchema, signal }).then(
    (response) => response.categories,
  );
}

export function fetchProducts(signal?: AbortSignal): Promise<ProductDto[]> {
  return apiRequest({ method: "GET", path: "/api/catalogue/products", responseSchema: productsResponseSchema, signal }).then(
    (response) => response.products,
  );
}

// ------------------------------------------------------------------ plain requests (mutations)

export function createTaxGroupRequest(body: CreateTaxGroupBody): Promise<TaxGroupDto> {
  return apiRequest({
    method: "POST",
    path: "/api/catalogue/tax-groups",
    body,
    bodySchema: createTaxGroupBodySchema,
    responseSchema: taxGroupResponseSchema,
  }).then((response) => response.taxGroup);
}

export function createCategoryRequest(body: CreateCategoryBody): Promise<CategoryDto> {
  return apiRequest({
    method: "POST",
    path: "/api/catalogue/categories",
    body,
    bodySchema: createCategoryBodySchema,
    responseSchema: categoryResponseSchema,
  }).then((response) => response.category);
}

export function createProductRequest(body: ProductBody): Promise<ProductDto> {
  return apiRequest({
    method: "POST",
    path: "/api/catalogue/products",
    body,
    bodySchema: productBodySchema,
    responseSchema: productResponseSchema,
  }).then((response) => response.product);
}

export function updateProductRequest(id: string, body: UpdateProductBody): Promise<ProductDto> {
  return apiRequest({
    method: "PATCH",
    path: `/api/catalogue/products/${encodeURIComponent(id)}`,
    body,
    bodySchema: updateProductBodySchema,
    responseSchema: productResponseSchema,
  }).then((response) => response.product);
}

export function setProductActiveRequest(id: string, active: boolean): Promise<ProductDto> {
  return apiRequest({
    method: "POST",
    path: `/api/catalogue/products/${encodeURIComponent(id)}/${active ? "reactivate" : "deactivate"}`,
    responseSchema: productResponseSchema,
  }).then((response) => response.product);
}

export function deleteProductRequest(id: string): Promise<DeleteResponse> {
  return apiRequest({
    method: "DELETE",
    path: `/api/catalogue/products/${encodeURIComponent(id)}`,
    responseSchema: deleteResponseSchema,
  });
}

export function deleteCategoryRequest(id: string): Promise<DeleteResponse> {
  return apiRequest({
    method: "DELETE",
    path: `/api/catalogue/categories/${encodeURIComponent(id)}`,
    responseSchema: deleteResponseSchema,
  });
}

export function deleteTaxGroupRequest(id: string): Promise<DeleteResponse> {
  return apiRequest({
    method: "DELETE",
    path: `/api/catalogue/tax-groups/${encodeURIComponent(id)}`,
    responseSchema: deleteResponseSchema,
  });
}

export function bulkAssignTaxRequest(body: BulkAssignTaxBody): Promise<number> {
  return apiRequest({
    method: "POST",
    path: "/api/catalogue/tax-groups/bulk-assign",
    body,
    bodySchema: bulkAssignTaxBodySchema,
    responseSchema: bulkAssignResponseSchema,
  }).then((response) => response.updatedProducts);
}

// ------------------------------------------------------------------ hooks

export function useTaxGroups(enabled = true) {
  return useApiQuery({ key: keys.taxGroups(), schema: taxGroupListSchema, fetcher: (signal) => fetchTaxGroups(signal), enabled });
}

export function useCategories(enabled = true) {
  return useApiQuery({ key: keys.categories(), schema: categoryListSchema, fetcher: (signal) => fetchCategories(signal), enabled });
}

export function useProducts(enabled = true) {
  return useApiQuery({ key: keys.products(), schema: productListSchema, fetcher: (signal) => fetchProducts(signal), enabled });
}

export function useCreateTaxGroup() {
  const invalidate = useInvalidateApi();
  return useApiMutation<TaxGroupDto, CreateTaxGroupBody>({
    mutationFn: createTaxGroupRequest,
    onSuccess: () => invalidate(keys.taxGroups()),
  });
}

export function useCreateCategory() {
  const invalidate = useInvalidateApi();
  return useApiMutation<CategoryDto, CreateCategoryBody>({
    mutationFn: createCategoryRequest,
    onSuccess: () => invalidate(keys.categories()),
  });
}

export function useCreateProduct() {
  const invalidate = useInvalidateApi();
  return useApiMutation<ProductDto, ProductBody>({
    mutationFn: createProductRequest,
    onSuccess: () => invalidate(keys.products(), ["inventory", "levels"]),
  });
}

export function useUpdateProduct() {
  const invalidate = useInvalidateApi();
  return useApiMutation<ProductDto, { id: string; body: UpdateProductBody }>({
    mutationFn: ({ id, body }) => updateProductRequest(id, body),
    onSuccess: () => invalidate(keys.products(), ["inventory", "levels"], ["inventory", "movements"]),
  });
}

export function useSetProductActive() {
  const invalidate = useInvalidateApi();
  return useApiMutation<ProductDto, { id: string; active: boolean }>({
    mutationFn: ({ id, active }) => setProductActiveRequest(id, active),
    onSuccess: () => invalidate(keys.products()),
  });
}

export function useBulkAssignTax() {
  const invalidate = useInvalidateApi();
  return useApiMutation<number, BulkAssignTaxBody>({
    mutationFn: bulkAssignTaxRequest,
    onSuccess: () => invalidate(keys.products()),
  });
}

export function useDeleteProduct() {
  const invalidate = useInvalidateApi();
  return useApiMutation<DeleteResponse, string>({
    mutationFn: deleteProductRequest,
    onSuccess: () => invalidate(keys.products(), ["inventory", "levels"]),
  });
}

export function useDeleteCategory() {
  const invalidate = useInvalidateApi();
  return useApiMutation<DeleteResponse, string>({
    mutationFn: deleteCategoryRequest,
    onSuccess: () => invalidate(keys.categories(), keys.products()),
  });
}

export function useDeleteTaxGroup() {
  const invalidate = useInvalidateApi();
  return useApiMutation<DeleteResponse, string>({
    mutationFn: deleteTaxGroupRequest,
    onSuccess: () => invalidate(keys.taxGroups(), keys.products()),
  });
}
