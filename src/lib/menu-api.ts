import type { MenuData, SharedMenu } from "./types";
import menuJson from "../../menu.json";

export const MENU_STORAGE_KEY = "runway-cafe-menu";

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    credentials: "same-origin",
    cache: "no-store",
    ...options,
  });
  let body: { error?: string; code?: string } & T;
  try {
    body = await response.json();
  } catch {
    body = {} as { error?: string; code?: string } & T;
  }
  if (!response.ok) {
    throw new ApiError(
      body.error ?? "The server could not complete the request.",
      response.status,
      body.code,
    );
  }
  return body;
}

export function menuDocumentToData(menu: SharedMenu, sha: string): MenuData {
  const categories = menu.categories.map((name, index) => ({
    id: `category-${index + 1}`,
    name,
    display_order: index + 1,
  }));
  const categoryIds = new Map(categories.map((category) => [category.name, category.id]));
  const items = menu.items.map((item) => ({
    id: item.id,
    name: item.name,
    description: item.description,
    price: item.price,
    image_url: item.image || null,
    category_id: categoryIds.get(item.category) ?? "",
    is_available: item.available,
    featured: item.featured,
  }));
  return {
    restaurant: menu.restaurant,
    currency: menu.currency,
    categories,
    items,
    sha,
  };
}

export function dataToMenuDocument(data: MenuData): SharedMenu {
  const categories = [...data.categories].sort((a, b) => a.display_order - b.display_order);
  const categoryNames = new Map(categories.map((category) => [category.id, category.name]));
  return {
    restaurant: data.restaurant,
    currency: "INR",
    categories: categories.map((category) => category.name),
    items: data.items.map((item) => ({
      id: item.id,
      name: item.name,
      category: categoryNames.get(item.category_id) ?? "",
      description: item.description,
      price: item.price,
      image: item.image_url ?? "",
      available: item.is_available,
      featured: item.featured === true,
    })),
  };
}

export async function fetchSharedMenu(): Promise<MenuData> {
  try {
    const saved = localStorage.getItem(MENU_STORAGE_KEY);
    if (saved) {
      const menu = JSON.parse(saved) as SharedMenu;
      if (isSharedMenu(menu)) {
        return menuDocumentToData(menu, "local");
      }
    }
  } catch {
    localStorage.removeItem(MENU_STORAGE_KEY);
  }
  const seed = menuJson as SharedMenu;
  localStorage.setItem(MENU_STORAGE_KEY, JSON.stringify(seed));
  return menuDocumentToData(seed, "local");
}

export async function saveSharedMenu(data: MenuData): Promise<MenuData> {
  const menu = dataToMenuDocument(data);
  localStorage.setItem(MENU_STORAGE_KEY, JSON.stringify(menu));
  return menuDocumentToData(menu, "local");
}

function isSharedMenu(value: unknown): value is SharedMenu {
  if (!value || typeof value !== "object") return false;
  const menu = value as Partial<SharedMenu>;
  return (
    menu.restaurant === "Runway Cafe" &&
    menu.currency === "INR" &&
    Array.isArray(menu.categories) &&
    Array.isArray(menu.items)
  );
}

export async function checkAdminSession(): Promise<boolean> {
  try {
    await request<{ authenticated: boolean }>("/api/admin/session");
    return true;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return false;
    throw error;
  }
}

export async function loginAdmin(password: string): Promise<void> {
  await request<{ authenticated: boolean }>("/api/admin/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password }),
  });
}

export async function logoutAdmin(): Promise<void> {
  await request<{ authenticated: boolean }>("/api/admin/logout", {
    method: "POST",
  });
}

