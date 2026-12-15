import type { Category, MenuData, MenuItem } from "./types";
import { supabase } from "./supabase";

export async function fetchSharedMenu(): Promise<MenuData> {
  const { data: categories, error: categoriesError } = await supabase
    .from("categories")
    .select("*")
    .order("display_order");

  if (categoriesError) throw categoriesError;

  const { data: items, error: itemsError } = await supabase
    .from("menu_items")
    .select("*")
    .order("name");

  if (itemsError) throw itemsError;

  return {
    restaurant: "Runway Cafe",
    currency: "INR",
    categories: (categories ?? []) as Category[],
    items: (items ?? []) as MenuItem[],
    sha: "supabase",
  };
}

export async function saveSharedMenu(data: MenuData): Promise<MenuData> {
  const { error } = await supabase.rpc("replace_menu", {
    p_categories: data.categories,
    p_items: data.items,
  });
  if (error) throw error;
  return fetchSharedMenu();
}

export async function checkAdminSession(): Promise<boolean> {
  const { data } = await supabase.auth.getSession();
  const adminEmail = import.meta.env.VITE_ADMIN_EMAIL;
  return Boolean(data.session && data.session.user.email === adminEmail);
}

export async function loginAdmin(password: string): Promise<void> {
  const adminEmail = import.meta.env.VITE_ADMIN_EMAIL;
  if (!adminEmail) throw new Error("VITE_ADMIN_EMAIL is not configured.");

  const { error } = await supabase.auth.signInWithPassword({
    email: adminEmail,
    password,
  });
  if (error) throw error;
}

export async function logoutAdmin(): Promise<void> {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

