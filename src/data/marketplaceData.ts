import {
  CityName,
  NotificationItem,
  ServiceCategoryLabel,
} from '../types/marketplace';

export const CITIES: CityName[] = [
  'Peshawar',
  'Lahore',
  'Karachi',
  'Islamabad',
  'Rawalpindi',
  'Multan',
  'Mardan',
  'Abbottabad',
  'Quetta',
  'All Cities',
];

export const CITY_NEIGHBORHOODS: Record<Exclude<CityName, 'All Cities'>, string[]> = {
  Peshawar: [
    'University Road',
    'Hayatabad Phase 3',
    'Hayatabad Phase 5',
    'Saddar Bazaar',
    'Warsak Road',
    'Gulbahar',
    'Board Bazaar',
    'Tehkal',
    'Cantt',
  ],
  Lahore: ['Gulberg III', 'DHA Phase 5', 'Johar Town', 'Model Town', 'Bahria Town'],
  Karachi: ['Clifton Block 4', 'Gulshan-e-Iqbal', 'DHA Phase 6', 'Saddar', 'PECHS'],
  Islamabad: ['F-7 Markaz', 'G-11 Markaz', 'Blue Area', 'E-11', 'I-8 Markaz'],
  Rawalpindi: ['Saddar Cantt', 'Bahria Town Phase 7', 'Chaklala Scheme III', 'Satellite Town'],
  Multan: ['Cantt', 'Model Town', 'Gulgasht Colony', 'Shah Rukn-e-Alam'],
  Mardan: ['Sheikh Maltoon Town', 'Bank Road', 'Baghdada', 'Par Hoti'],
  Abbottabad: ['Mansehra Road', 'Jinnahabad', 'Supply Bazaar', 'Mandian'],
  Quetta: ['Jinnah Road', 'Satellite Town', 'Model Town', 'Cantt'],
};

export const ALL_SERVICE_CATEGORIES: ServiceCategoryLabel[] = [
  'Mechanic',
  'Electrician',
  'Plumber',
  'Carpenter',
  'Painter',
  'AC Technician',
  'TV Repair',
  'Refrigerator Repair',
  'Washing Machine Repair',
  'Mobile Repair',
  'Computer Repair',
  'Solar Technician',
  'Tailor',
  'Embroidery',
  'Shoe Repair',
  'Laundry',
  'Cleaning',
  'Construction',
  'Barber',
  'Beautician',
  'Web Developer',
  'Graphic Designer',
  'Photographer',
  'Video Editor',
  'Other Services',
];

export const HERO_IMAGE = '/src/assets/images/hero_peshawar_marketplace_1794892673024.jpg';

export const POPULAR_SEARCH_TAGS = [
  'Mechanic',
  'Electrician',
  'Plumber',
  'Tailor',
  'Mobile',
  'Laptop',
];

export const INITIAL_NOTIFICATIONS: NotificationItem[] = [
  {
    id: 'notif-1',
    title: 'Welcome to LocalMarket',
    message: 'Browse live listings or post your own products and local services.',
    time: 'Just now',
    read: false,
  },
];

export const BLOG_ARTICLES = [
  {
    id: 'blog-1',
    title: 'How to Verify PTA Approval & Warranty Before Buying a Smartphone Locally',
    category: 'Buyer Guide',
    readTime: '4 min read',
    date: 'Nov 14, 2026',
    excerpt:
      'Step-by-step IMEI verification via DIRBS 8484 and what warranty paperwork every trusted Pakistani mobile merchant should provide.',
  },
  {
    id: 'blog-2',
    title: 'Winter Car & UPS Readiness Checklist for Peshawar & Northern Cities',
    category: 'Home & Auto',
    readTime: '5 min read',
    date: 'Nov 10, 2026',
    excerpt:
      'From battery gravity checks and coolant ratios to inverter load balancing—book vetted local technicians before peak winter.',
  },
  {
    id: 'blog-3',
    title: 'How Neighbourhood Workshops Are Growing Faster With Online Booking',
    category: 'Seller Stories',
    readTime: '3 min read',
    date: 'Nov 04, 2026',
    excerpt:
      'Meet independent mechanics, master tailors, and hardware merchants reaching verified neighbourhood customers.',
  },
];
