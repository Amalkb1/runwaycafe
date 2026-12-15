insert into public.categories (id, name, display_order) values
  ('category-1', 'Burgers', 1),
  ('category-2', 'Sandwiches', 2),
  ('category-3', 'Pizza', 3),
  ('category-4', 'Fried Chicken', 4),
  ('category-5', 'Arabian', 5),
  ('category-6', 'Snacks', 6),
  ('category-7', 'Beverages', 7),
  ('category-8', 'Desserts', 8)
on conflict (id) do update
set
  name = excluded.name,
  display_order = excluded.display_order;

insert into public.menu_items (
  id,
  name,
  description,
  price,
  image_url,
  category_id,
  is_available,
  featured
) values
  (
    'chicken-burger',
    'Chicken Burger',
    'Crisp chicken, lettuce, cheese & house sauce.',
    150,
    'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=960&q=85',
    'category-1',
    true,
    false
  ),
  (
    'cold-coffee',
    'Cold Coffee',
    'Chilled coffee blended creamy and smooth.',
    90,
    'https://images.unsplash.com/photo-1528735602780-2552fd46c7af?auto=format&fit=crop&w=960&q=85',
    'category-7',
    true,
    false
  ),
  (
    'margherita-pizza',
    'Margherita Pizza',
    'Classic tomato, mozzarella and fresh basil.',
    240,
    'https://images.unsplash.com/photo-1532550907401-a500c9a57435?auto=format&fit=crop&w=960&q=85',
    'category-3',
    true,
    false
  ),
  (
    'crispy-fried-chicken',
    'Crispy Fried Chicken',
    'Golden, crunchy chicken served hot.',
    260,
    'https://images.unsplash.com/photo-1573080496219-bb080dd4f877?auto=format&fit=crop&w=960&q=85',
    'category-4',
    true,
    false
  ),
  (
    'alfaham',
    'Alfaham',
    'Char-grilled Arabian chicken with special sauce.',
    250,
    'https://images.unsplash.com/photo-1461023058943-07fcbe16d735?auto=format&fit=crop&w=960&q=85',
    'category-5',
    true,
    false
  ),
  (
    'veg-sandwich',
    'Veg Sandwich',
    'Fresh vegetables, cheese and house chutney.',
    120,
    'https://images.unsplash.com/photo-1578985545062-69928b1d9587?auto=format&fit=crop&w=960&q=85',
    'category-2',
    true,
    false
  )
on conflict (id) do update
set
  name = excluded.name,
  description = excluded.description,
  price = excluded.price,
  image_url = excluded.image_url,
  category_id = excluded.category_id,
  is_available = excluded.is_available,
  featured = excluded.featured;
