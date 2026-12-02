import type { StayRoom } from '../types/cafe';

export const PROPERTY = {
  name: 'Peaceful Cafe & Stay',
  alternateName: 'Peaceful Cafe & Homestay',
  tagline: 'Where Mountains Whisper & Souls Rest',
  locationShort: 'Shilha Village · Himachal Pradesh',
  address: 'Shilha Village, Himachal Pradesh, India — 175123',
  phoneDisplay: '+91 70183 13368',
  phoneTel: 'tel:+917018313368',
  whatsappNumber: '917018313368',
  whatsappBaseUrl: 'https://wa.me/917018313368',
  instagramHandle: '@peacefullvillage',
  instagramUrl: 'https://instagram.com/peacefullvillage',
  heroImage: '/src/assets/images/hero_himalayan_sanctuary_1796047831461.jpg',
  storyImage: '/src/assets/images/story_cafe_veranda_1796047831936.jpg',
} as const;

export interface BrandPillar {
  number: string;
  title: string;
  summary: string;
}

export const BRAND_PILLARS: BrandPillar[] = [
  {
    number: '01',
    title: 'Place',
    summary:
      'Set quietly in Shilha Village amid cedar trails, morning mists, and wide Himalayan valley horizons.',
  },
  {
    number: '02',
    title: 'Hospitality',
    summary:
      'Rooted in warm local Himachali care—unhurried welcomes, genuine conversations, and a feeling of home.',
  },
  {
    number: '03',
    title: 'Food',
    summary:
      'Freshly prepared cafe dishes, comforting homestyle thalis, warm paranthas, and slow-cooked Pahadi specialties.',
  },
  {
    number: '04',
    title: 'Pace',
    summary:
      'An invitation to step out of city urgency into long breakfasts, quiet afternoons, and starlit mountain evenings.',
  },
  {
    number: '05',
    title: 'Workation',
    summary:
      'Peaceful mountain-view corners with Wi-Fi and warm tea within reach for focused, calm remote workdays.',
  },
  {
    number: '06',
    title: 'Nature',
    summary:
      'Wake to pine-scented air, forest paths, village walks, and open stillness for yoga, reading, and reflection.',
  },
];

export const AUDIENCE_PROFILES = [
  {
    label: 'Slow Travelers & Backpackers',
    detail: 'Looking for honest mountain food, quiet company, and an authentic village pause.',
  },
  {
    label: 'Digital Nomads',
    detail: 'Seeking a grounded mountain-view workation with steady Wi-Fi and unhurried mornings.',
  },
  {
    label: 'Couples',
    detail: 'Sharing misty chai mornings, forest walks, and restorative evenings away from crowded towns.',
  },
  {
    label: 'Spiritual Seekers',
    detail: 'Drawn to silence, morning yoga, meditation, and the gentle rhythm of village life.',
  },
] as const;

/**
 * STRICT OWNER RULES:
 * - Only two room types: Attached Room & Non-Attached Room
 * - Never display room prices anywhere
 * - Never mention other room categories
 */
export const STAY_ROOMS: StayRoom[] = [
  {
    id: 'attached',
    name: 'Attached Room',
    subtitle: 'Private room with ensuite bath',
    description:
      'A calm, timber-warmed private room opening onto pine slopes and shifting valley mist, paired with an attached private bathroom for unhurried rest.',
    amenities: ['Mountain view', 'Private bath', 'Wi-Fi', 'Heater'],
    image: '/src/assets/images/room_attached_mountain_1796047834049.jpg',
    imageAlt: 'Attached Room at Peaceful Cafe & Stay with mountain views and private bathroom',
  },
  {
    id: 'non-attached',
    name: 'Non-Attached Room',
    subtitle: 'Cozy private room with shared bath',
    description:
      'An intimate, wood-paneled private room crafted for quiet sleep and slow mornings, with clean shared bathroom facilities and welcoming common spaces.',
    amenities: ['Shared bath', 'Wi-Fi', 'Heater', 'Common area'],
    image: '/src/assets/images/room_non_attached_cozy_1796047834820.jpg',
    imageAlt: 'Non-Attached Room at Peaceful Cafe & Stay with warm timber interior and sunlit window',
  },
];
