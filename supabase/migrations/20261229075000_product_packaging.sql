alter table public.clicko_products
  add column box_status text check (box_status in ('มีกล่อง', 'ไม่มีกล่อง', 'กล่องมีตำหนิ')),
  add column accessory_status text check (accessory_status in ('อุปกรณ์ครบ', 'อุปกรณ์ไม่ครบ', 'เฉพาะตัวสินค้า'));
