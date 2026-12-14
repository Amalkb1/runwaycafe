export type Category = {
  id: string;
  name: string;
  display_order: number;
};

export type MenuItem = {
  id: string;
  name: string;
  description: string;
  price: number;
  image_url: string | null;
  category_id: string;
  is_available: boolean;
  featured?: boolean;
  categories?: Pick<Category, "name"> | null;
};

export type CartLine = {
  item: MenuItem;
  quantity: number;
};

export type SharedMenuItem = {
  id: string;
  name: string;
  category: string;
  description: string;
  price: number;
  image: string;
  available: boolean;
  featured: boolean;
};

export type SharedMenu = {
  restaurant: string;
  currency: "INR";
  categories: string[];
  items: SharedMenuItem[];
};

export type MenuData = {
  restaurant: string;
  currency: "INR";
  categories: Category[];
  items: MenuItem[];
  sha: string;
};
