// Business types the app supports. The core (stock, bills, suppliers) is the
// same for all of them; only the starting categories differ for now.

export const BUSINESS_TYPES = [
  'GENERAL_STORE',
  'PHARMACY',
  'HARDWARE',
  'CLOTHING',
  'ELECTRONICS',
  'STATIONERY',
  'COSMETICS',
  'OTHER',
] as const;
export type BusinessType = (typeof BUSINESS_TYPES)[number];

/** Created once at signup. The shop can add its own any time; "Other" starts empty. */
export const STARTER_CATEGORIES: Record<BusinessType, string[]> = {
  GENERAL_STORE: [
    'Staples (Atta, Rice, Dal)',
    'Oil & Ghee',
    'Spices & Masala',
    'Biscuits & Snacks',
    'Beverages',
    'Dairy',
    'Personal Care',
    'Household & Cleaning',
  ],
  PHARMACY: ['Tablets & Capsules', 'Syrups', 'Injections', 'Ointments & Creams', 'Surgical', 'OTC & Wellness', 'Baby Care', 'Ayurvedic'],
  HARDWARE: ['Hand Tools', 'Power Tools', 'Plumbing', 'Electrical', 'Paint', 'Fasteners', 'Sanitary', 'Adhesives'],
  CLOTHING: ['Men', 'Women', 'Kids', 'Footwear', 'Innerwear', 'Accessories'],
  ELECTRONICS: ['Mobiles', 'Mobile Accessories', 'Chargers & Cables', 'Audio', 'Computer Accessories', 'Spare Parts'],
  STATIONERY: ['Notebooks & Registers', 'Pens & Pencils', 'Office Supplies', 'Books', 'Art & Craft', 'School Bags'],
  COSMETICS: ['Skin Care', 'Hair Care', 'Makeup', 'Fragrance', 'Bath & Body', "Men's Grooming"],
  OTHER: [],
};
