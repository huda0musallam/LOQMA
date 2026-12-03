// The demo data set written by seedDemo.ts: organizations in every review status, donations and
// reservations in every status, reports and the admin decisions behind them. Development only.
//
// Everything is built relative to `now`, because a donation must be collected by midnight of the
// day it is offered (Syria time): open donations get a deadline later today, and the receipts
// that feed "today's impact" are confirmed today. demoData.test.ts holds the result to the rules
// the services enforce, since the seed script writes these rows past the services.
import type { Prisma } from '../generated/prisma/client.js';
import { endOfSyrianDay, startOfSyrianDay } from '../lib/syriaTime.js';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** Too close to midnight in Syria, no donation could be open for a useful time. */
const MIN_OPEN_TIME = 5 * MINUTE;

/** A createMany input whose dates are Date objects, never ISO strings. */
type WithDates<T> = {
  [K in keyof T]: [Extract<T[K], Date>] extends [never] ? T[K] : Exclude<T[K], string>;
};
/** A row as the seed writes it: the columns in `K` are always set, the id included. */
type Row<T extends { id?: string }, K extends keyof T = never> = WithDates<T> &
  Required<Pick<WithDates<T>, K | 'id'>>;

export interface DemoData {
  organizations: Row<Prisma.OrganizationCreateManyInput, 'status'>[];
  /** Without a password: the seed script hashes one password for every account. */
  users: Omit<Row<Prisma.UserCreateManyInput>, 'passwordHash'>[];
  listings: Row<Prisma.FoodListingCreateManyInput, 'status' | 'createdAt'>[];
  reservations: Row<Prisma.PickupReservationCreateManyInput, 'status' | 'createdAt'>[];
  reports: Row<Prisma.ReportCreateManyInput, 'status' | 'createdAt'>[];
  adminActions: Row<Prisma.AdminActionCreateManyInput, 'createdAt'>[];
}

// Fixed ids keep the accounts the same from one run to the next, so the script can update them
// in place and recognise its own data. Activity rows (donations and what hangs on them) are
// replaced on every run and get random ids.
function fixedId(group: number, index: number): string {
  return `5eed000${group}-0000-4000-8000-${String(index).padStart(12, '0')}`;
}

export const DEMO_ADMIN_ID = fixedId(2, 0);
export const DEMO_EMAIL_DOMAIN = 'loqma.example';

type Governorate = NonNullable<Prisma.OrganizationCreateManyInput['governorate']>;

interface OrganizationSeed {
  type: Prisma.OrganizationCreateManyInput['type'];
  name: string;
  status: NonNullable<Prisma.OrganizationCreateManyInput['status']>;
  /** Local part of the member's email, and the member's name. */
  account: string;
  member: string;
  /** Registered this many days ago; 0 means earlier today. */
  daysAgo: number;
  /** Missing while the profile is not completed. */
  profile?: {
    phone: string;
    governorate: Governorate;
    district: string;
    neighborhood?: string;
    address: string;
    buildingDetails?: string;
  };
  /** The reason of the rejection or of the suspension. */
  reason?: string;
}

const ORGANIZATIONS = {
  sham: {
    type: 'RESTAURANT',
    name: 'مطعم الشام',
    status: 'APPROVED',
    account: 'sham',
    member: 'سلمى الأحمد',
    daysAgo: 30,
    profile: {
      phone: '+963944100001',
      governorate: 'DAMASCUS',
      district: 'الميدان',
      neighborhood: 'الزاهرة',
      address: 'شارع الزاهرة، مقابل الحديقة العامة',
      buildingDetails: 'الطابق الأرضي، المدخل الخلفي للاستلام',
    },
  },
  yasmin: {
    type: 'BAKERY',
    name: 'مخبز الياسمين',
    status: 'APPROVED',
    account: 'yasmin',
    member: 'خالد الحلبي',
    daysAgo: 28,
    profile: {
      phone: '+963933100002',
      governorate: 'DAMASCUS',
      district: 'المزة',
      neighborhood: 'الشيخ سعد',
      address: 'شارع الشيخ سعد، قرب الجامع',
    },
  },
  qalaa: {
    type: 'RESTAURANT',
    name: 'مطعم قلعة حلب',
    status: 'APPROVED',
    account: 'qalaa',
    member: 'ريم القاسم',
    daysAgo: 25,
    profile: {
      phone: '+963955100003',
      governorate: 'ALEPPO',
      district: 'العزيزية',
      address: 'شارع فيصل، بجانب السوق',
    },
  },
  amir: {
    type: 'BAKERY',
    name: 'حلويات الأمير',
    status: 'APPROVED',
    account: 'amir',
    member: 'ماهر السباعي',
    daysAgo: 21,
    profile: {
      phone: '+963944100004',
      governorate: 'HOMS',
      district: 'الحمراء',
      address: 'شارع الدبلان، مقابل الصيدلية',
    },
  },
  bahr: {
    type: 'RESTAURANT',
    name: 'مطعم البحر',
    status: 'PENDING',
    account: 'bahr',
    member: 'نور ديب',
    daysAgo: 2,
    profile: {
      phone: '+963988100005',
      governorate: 'LATAKIA',
      district: 'الكورنيش الجنوبي',
      address: 'الكورنيش الجنوبي، قرب المرفأ',
    },
  },
  nakhil: {
    type: 'RESTAURANT',
    name: 'مطعم النخيل',
    status: 'REJECTED',
    account: 'nakhil',
    member: 'عمر الخطيب',
    daysAgo: 6,
    profile: {
      phone: '+963944100006',
      governorate: 'HAMA',
      district: 'الحاضر',
      address: 'قرب الساحة',
    },
    reason: 'عنوان المطعم غير واضح ولم نتمكن من التواصل على الرقم المسجل.',
  },
  furat: {
    type: 'BAKERY',
    name: 'مخبز الفرات',
    status: 'SUSPENDED',
    account: 'furat',
    member: 'ياسر العلي',
    daysAgo: 15,
    profile: {
      phone: '+963933100007',
      governorate: 'DEIR_EZ_ZOR',
      district: 'الجورة',
      address: 'الشارع العام، مقابل المدرسة',
    },
    reason: 'بلاغ مؤكد عن تسليم كمية أقل من المعلن وخبز غير صالح.',
  },
  newDonor: {
    type: 'DONOR',
    name: 'مطبخ البيت',
    status: 'PENDING',
    account: 'new-donor',
    member: 'هبة يوسف',
    daysAgo: 0,
  },
  khair: {
    type: 'CHARITY',
    name: 'جمعية الخير',
    status: 'APPROVED',
    account: 'khair',
    member: 'أحمد المصري',
    daysAgo: 29,
    profile: {
      phone: '+963944200001',
      governorate: 'DAMASCUS',
      district: 'ركن الدين',
      address: 'شارع أسد الدين، بناء الجمعية',
    },
  },
  baraka: {
    type: 'CHARITY',
    name: 'جمعية البركة',
    status: 'APPROVED',
    account: 'baraka',
    member: 'لينا حداد',
    daysAgo: 24,
    profile: {
      phone: '+963955200002',
      governorate: 'ALEPPO',
      district: 'الجميلية',
      address: 'شارع إسكندرون، الطابق الأول',
    },
  },
  amal: {
    type: 'CHARITY',
    name: 'جمعية الأمل',
    status: 'APPROVED',
    account: 'amal',
    member: 'سامر عيسى',
    daysAgo: 20,
    profile: {
      phone: '+963944200003',
      governorate: 'HOMS',
      district: 'الإنشاءات',
      address: 'شارع البرازيل، قرب المشفى',
    },
  },
  nour: {
    type: 'CHARITY',
    name: 'جمعية النور',
    status: 'PENDING',
    account: 'nour',
    member: 'دانا شاهين',
    daysAgo: 1,
    profile: {
      phone: '+963988200004',
      governorate: 'TARTUS',
      district: 'المشبكة',
      address: 'شارع الثورة، مقابل البلدية',
    },
  },
  newCharity: {
    type: 'CHARITY',
    name: 'جمعية اليد البيضاء',
    status: 'PENDING',
    account: 'new-charity',
    member: 'رنا سليمان',
    daysAgo: 0,
  },
} satisfies Record<string, OrganizationSeed>;

type OrganizationKey = keyof typeof ORGANIZATIONS;

const ORGANIZATION_KEYS = Object.keys(ORGANIZATIONS) as OrganizationKey[];
const organizationId = (key: OrganizationKey) => fixedId(1, ORGANIZATION_KEYS.indexOf(key) + 1);
const memberId = (key: OrganizationKey) => fixedId(2, ORGANIZATION_KEYS.indexOf(key) + 1);

/** The accounts the seed script creates, for its summary. */
export const DEMO_ACCOUNTS = [
  { email: `admin@${DEMO_EMAIL_DOMAIN}`, organization: 'مدير المنصة', type: 'ADMIN', status: '' },
  ...ORGANIZATION_KEYS.map((key) => {
    const seed: OrganizationSeed = ORGANIZATIONS[key];
    return {
      email: `${seed.account}@${DEMO_EMAIL_DOMAIN}`,
      organization: seed.name,
      type: seed.type,
      status: seed.profile ? seed.status : `${seed.status} (profile not completed)`,
    };
  }),
];

type ListingSeed = Pick<
  Prisma.FoodListingCreateManyInput,
  'title' | 'category' | 'quantityUnit' | 'servings' | 'ingredients'
> & {
  key: string;
  donor: OrganizationKey;
  status: NonNullable<Prisma.FoodListingCreateManyInput['status']>;
  total: number;
  description?: string;
  allergens?: string;
  storageConditions?: string;
  preparedAt?: Date;
  pickupStartAt?: Date | null;
  createdAt: Date;
  pickupDeadline: Date;
};

interface ReservationSeed {
  key: string;
  listing: string;
  charity: OrganizationKey;
  status: NonNullable<Prisma.PickupReservationCreateManyInput['status']>;
  quantity: number;
  received?: number;
  notes?: string;
  createdAt: Date;
  pickedUpAt?: Date;
  completedAt?: Date;
  cancelledAt?: Date;
  cancelledById?: string;
  expiredAt?: Date;
}

interface ReportSeed {
  reporter: OrganizationKey;
  /** A listing key, or a reservation key. */
  donation?: string;
  reservation?: string;
  reason: Prisma.ReportCreateManyInput['reason'];
  description: string;
  createdAt: Date;
  decision?: { status: 'RESOLVED' | 'DISMISSED'; note: string; at: Date };
}

export function buildDemoData(now: Date): DemoData {
  const startOfToday = startOfSyrianDay(now).getTime();
  const lastDeadline = endOfSyrianDay(now).getTime() - MINUTE;
  if (lastDeadline - now.getTime() < MIN_OPEN_TIME) {
    throw new Error(
      'It is almost midnight in Syria: donations published now could not stay open. ' +
        'Run the seed again after midnight (Syria time).',
    );
  }

  /** A moment before now. */
  const ago = (ms: number) => new Date(now.getTime() - ms);
  /** A moment before now that is still today in Syria. */
  const earlierToday = (minutes: number) =>
    new Date(
      Math.min(now.getTime(), Math.max(now.getTime() - minutes * MINUTE, startOfToday + 1000)),
    );
  /** A deadline for a donation that is open now: later today, by midnight at the latest. */
  const laterToday = (hours: number) =>
    new Date(Math.min(now.getTime() + hours * HOUR, lastDeadline));
  /** An hour (Syria time) of a past day. */
  const dayAt = (daysAgo: number, hour: number) =>
    new Date(startOfToday - daysAgo * DAY + hour * HOUR);
  const registeredAt = (daysAgo: number) => (daysAgo === 0 ? earlierToday(90) : dayAt(daysAgo, 10));

  // ── Organizations and their members ──────────────────────────────────────────────────────

  const organizations = ORGANIZATION_KEYS.map((key) => {
    const seed: OrganizationSeed = ORGANIZATIONS[key];
    const createdAt = registeredAt(seed.daysAgo);
    return {
      id: organizationId(key),
      type: seed.type,
      name: seed.name,
      status: seed.status,
      phone: seed.profile?.phone ?? null,
      governorate: seed.profile?.governorate ?? null,
      district: seed.profile?.district ?? null,
      neighborhood: seed.profile?.neighborhood ?? null,
      address: seed.profile?.address ?? null,
      buildingDetails: seed.profile?.buildingDetails ?? null,
      profileCompletedAt: seed.profile ? new Date(createdAt.getTime() + 10 * MINUTE) : null,
      createdAt,
      updatedAt: createdAt,
    };
  });

  const users: DemoData['users'] = [
    {
      id: DEMO_ADMIN_ID,
      email: `admin@${DEMO_EMAIL_DOMAIN}`,
      fullName: 'مدير المنصة',
      role: 'ADMIN',
      organizationId: null,
      createdAt: dayAt(40, 9),
    },
    ...ORGANIZATION_KEYS.map((key) => {
      const seed: OrganizationSeed = ORGANIZATIONS[key];
      return {
        id: memberId(key),
        email: `${seed.account}@${DEMO_EMAIL_DOMAIN}`,
        fullName: seed.member,
        role: 'MEMBER' as const,
        organizationId: organizationId(key),
        createdAt: registeredAt(seed.daysAgo),
      };
    }),
  ];

  // ── Donations ────────────────────────────────────────────────────────────────────────────

  const kibbehDeadline = laterToday(6);
  const kibbehStart = new Date(now.getTime() + HOUR);
  const overdue = ago(HOUR);

  const listingSeeds: ListingSeed[] = [
    // Open today.
    {
      key: 'rice',
      donor: 'sham',
      status: 'AVAILABLE',
      title: 'وجبات أرز بالدجاج',
      description: 'وجبات مطبوخة اليوم ومغلّفة في علب فردية.',
      category: 'PREPARED_MEALS',
      total: 40,
      quantityUnit: 'MEAL',
      servings: 40,
      ingredients: 'أرز، دجاج، بهارات، مكسرات',
      allergens: 'مكسرات',
      storageConditions: 'محفوظة في حافظات حرارية',
      preparedAt: earlierToday(180),
      createdAt: earlierToday(150),
      pickupDeadline: laterToday(6),
    },
    {
      key: 'soup',
      donor: 'sham',
      status: 'AVAILABLE',
      title: 'شوربة عدس',
      category: 'PREPARED_MEALS',
      total: 25,
      quantityUnit: 'MEAL',
      servings: 25,
      ingredients: 'عدس، بصل، جزر، كمون',
      createdAt: earlierToday(90),
      pickupDeadline: laterToday(5),
    },
    {
      key: 'bread',
      donor: 'yasmin',
      status: 'AVAILABLE',
      title: 'خبز عربي طازج',
      description: 'ربطات خبز من إنتاج اليوم، كل ربطة 8 أرغفة.',
      category: 'BREAD',
      total: 60,
      quantityUnit: 'BUNDLE',
      servings: 240,
      ingredients: 'طحين قمح، ماء، خميرة، ملح',
      allergens: 'غلوتين (قمح)',
      createdAt: earlierToday(240),
      pickupDeadline: laterToday(7),
    },
    {
      key: 'pastries',
      donor: 'yasmin',
      status: 'RESERVED',
      title: 'معجنات بالجبنة والزعتر',
      category: 'PASTRIES',
      total: 30,
      quantityUnit: 'PIECE',
      servings: 30,
      ingredients: 'طحين، جبنة بيضاء، زعتر، زيت زيتون',
      allergens: 'غلوتين، حليب، سمسم',
      createdAt: earlierToday(200),
      pickupDeadline: laterToday(4),
    },
    {
      key: 'kibbeh',
      donor: 'qalaa',
      status: 'AVAILABLE',
      title: 'كبة مشوية مع لبن',
      description: 'تُسلّم بعد انتهاء وقت الغداء في المطعم.',
      category: 'PREPARED_MEALS',
      total: 20,
      quantityUnit: 'MEAL',
      servings: 20,
      ingredients: 'برغل، لحم غنم، بصل، لبن',
      allergens: 'غلوتين (برغل)، حليب',
      storageConditions: 'في البراد حتى موعد الاستلام',
      // Pickup opens in an hour, unless the day ends too soon for a window.
      pickupStartAt:
        kibbehStart.getTime() < kibbehDeadline.getTime() - 30 * MINUTE ? kibbehStart : null,
      createdAt: earlierToday(60),
      pickupDeadline: kibbehDeadline,
    },
    {
      key: 'fruit',
      donor: 'qalaa',
      status: 'AVAILABLE',
      title: 'فواكه مشكلة',
      category: 'OTHER',
      total: 12,
      quantityUnit: 'KILOGRAM',
      servings: 30,
      ingredients: 'تفاح، برتقال، موز',
      createdAt: earlierToday(120),
      pickupDeadline: laterToday(8),
    },
    {
      key: 'baklava',
      donor: 'amir',
      status: 'AVAILABLE',
      title: 'بقلاوة مشكلة',
      description: 'علب من إنتاج الأمس، كل علبة نصف كيلو تقريباً.',
      category: 'DESSERTS',
      total: 8,
      quantityUnit: 'BOX',
      servings: 64,
      ingredients: 'عجينة رقيقة، فستق حلبي، سمن، قطر',
      allergens: 'مكسرات، غلوتين، حليب',
      preparedAt: dayAt(1, 16),
      createdAt: earlierToday(45),
      pickupDeadline: laterToday(8),
    },
    // Closed today.
    {
      key: 'freekeh',
      donor: 'sham',
      status: 'COMPLETED',
      title: 'فريكة باللحم',
      category: 'PREPARED_MEALS',
      total: 30,
      quantityUnit: 'MEAL',
      servings: 30,
      ingredients: 'فريكة، لحم غنم، بهارات، لوز',
      allergens: 'مكسرات، غلوتين',
      createdAt: earlierToday(420),
      pickupDeadline: laterToday(3),
    },
    {
      key: 'saj',
      donor: 'yasmin',
      status: 'COMPLETED',
      title: 'خبز صاج',
      category: 'BREAD',
      total: 40,
      quantityUnit: 'BUNDLE',
      servings: 120,
      ingredients: 'طحين قمح، ماء، ملح',
      allergens: 'غلوتين (قمح)',
      createdAt: ago(7 * HOUR),
      pickupDeadline: overdue,
    },
    {
      key: 'vegetables',
      donor: 'qalaa',
      status: 'EXPIRED',
      title: 'أرز بالخضار',
      category: 'PREPARED_MEALS',
      total: 15,
      quantityUnit: 'MEAL',
      servings: 15,
      ingredients: 'أرز، بازلاء، جزر، زيت نباتي',
      createdAt: ago(8 * HOUR),
      pickupDeadline: overdue,
    },
    {
      key: 'cookies',
      donor: 'amir',
      status: 'CANCELLED',
      title: 'كعك بالسمسم',
      category: 'PASTRIES',
      total: 50,
      quantityUnit: 'PIECE',
      servings: 50,
      ingredients: 'طحين، سمسم، سكر، سمن',
      allergens: 'غلوتين، سمسم',
      createdAt: earlierToday(360),
      pickupDeadline: laterToday(5),
    },
    {
      key: 'pasta',
      donor: 'sham',
      status: 'CANCELLED',
      title: 'سلطة معكرونة',
      description: 'سلطة باردة جاهزة للتقديم.',
      category: 'PREPARED_MEALS',
      total: 10,
      quantityUnit: 'MEAL',
      servings: 10,
      ingredients: 'معكرونة، خضار',
      createdAt: earlierToday(330),
      pickupDeadline: laterToday(4),
    },
    // Earlier days.
    {
      key: 'burghul',
      donor: 'sham',
      status: 'COMPLETED',
      title: 'برغل بالبندورة',
      category: 'PREPARED_MEALS',
      total: 35,
      quantityUnit: 'MEAL',
      servings: 35,
      ingredients: 'برغل، بندورة، بصل، زيت زيتون',
      allergens: 'غلوتين (برغل)',
      createdAt: dayAt(1, 10),
      pickupDeadline: dayAt(1, 21),
    },
    {
      key: 'breadYesterday',
      donor: 'yasmin',
      status: 'COMPLETED',
      title: 'خبز عربي',
      category: 'BREAD',
      total: 50,
      quantityUnit: 'BUNDLE',
      servings: 200,
      ingredients: 'طحين قمح، ماء، خميرة، ملح',
      allergens: 'غلوتين (قمح)',
      createdAt: dayAt(1, 8),
      pickupDeadline: dayAt(1, 18),
    },
    {
      key: 'mujaddara',
      donor: 'sham',
      status: 'COMPLETED',
      title: 'مجدرة مع سلطة',
      category: 'PREPARED_MEALS',
      total: 20,
      quantityUnit: 'MEAL',
      servings: 20,
      ingredients: 'عدس، برغل، بصل مقلي',
      allergens: 'غلوتين (برغل)',
      createdAt: dayAt(2, 11),
      pickupDeadline: dayAt(2, 20),
    },
    {
      key: 'harisa',
      donor: 'amir',
      status: 'EXPIRED',
      title: 'هريسة بالقشطة',
      category: 'DESSERTS',
      total: 6,
      quantityUnit: 'KILOGRAM',
      servings: 40,
      ingredients: 'سميد، سكر، قشطة، سمن',
      allergens: 'غلوتين، حليب',
      createdAt: dayAt(2, 12),
      pickupDeadline: dayAt(2, 22),
    },
    {
      key: 'tannour',
      donor: 'furat',
      status: 'COMPLETED',
      title: 'خبز تنور',
      category: 'BREAD',
      total: 20,
      quantityUnit: 'BUNDLE',
      servings: 80,
      ingredients: 'طحين قمح، ماء، ملح',
      allergens: 'غلوتين (قمح)',
      createdAt: dayAt(4, 9),
      pickupDeadline: dayAt(4, 19),
    },
  ];

  // ── Reservations ─────────────────────────────────────────────────────────────────────────

  const reservationSeeds: ReservationSeed[] = [
    {
      key: 'rice-khair',
      listing: 'rice',
      charity: 'khair',
      status: 'RESERVED',
      quantity: 10,
      notes: 'نصل خلال ساعة، السائق اسمه محمود.',
      createdAt: earlierToday(60),
    },
    {
      key: 'bread-khair',
      listing: 'bread',
      charity: 'khair',
      status: 'PICKED_UP',
      quantity: 20,
      createdAt: earlierToday(200),
      pickedUpAt: earlierToday(50),
    },
    {
      key: 'bread-amal',
      listing: 'bread',
      charity: 'amal',
      status: 'RESERVED',
      quantity: 15,
      createdAt: earlierToday(30),
    },
    {
      key: 'pastries-baraka',
      listing: 'pastries',
      charity: 'baraka',
      status: 'RESERVED',
      quantity: 30,
      notes: 'نحتاج علباً للنقل إن أمكن.',
      createdAt: earlierToday(100),
    },
    {
      key: 'fruit-baraka',
      listing: 'fruit',
      charity: 'baraka',
      status: 'RESERVED',
      quantity: 4,
      createdAt: earlierToday(20),
    },
    {
      key: 'freekeh-khair',
      listing: 'freekeh',
      charity: 'khair',
      status: 'COMPLETED',
      quantity: 20,
      received: 20,
      createdAt: earlierToday(400),
      pickedUpAt: earlierToday(300),
      completedAt: earlierToday(280),
    },
    {
      key: 'freekeh-amal',
      listing: 'freekeh',
      charity: 'amal',
      status: 'COMPLETED',
      quantity: 10,
      received: 8,
      createdAt: earlierToday(390),
      pickedUpAt: earlierToday(120),
      completedAt: earlierToday(45),
    },
    {
      key: 'saj-baraka',
      listing: 'saj',
      charity: 'baraka',
      status: 'COMPLETED',
      quantity: 25,
      received: 25,
      createdAt: ago(6 * HOUR),
      pickedUpAt: ago(3 * HOUR),
      completedAt: earlierToday(90),
    },
    {
      key: 'vegetables-baraka',
      listing: 'vegetables',
      charity: 'baraka',
      status: 'EXPIRED',
      quantity: 5,
      createdAt: ago(7 * HOUR),
      expiredAt: overdue,
    },
    {
      key: 'cookies-amal',
      listing: 'cookies',
      charity: 'amal',
      status: 'CANCELLED',
      quantity: 10,
      createdAt: earlierToday(300),
      cancelledAt: earlierToday(200),
      // Cancelled with its donation, by the donor.
      cancelledById: memberId('amir'),
    },
    {
      key: 'pasta-khair',
      listing: 'pasta',
      charity: 'khair',
      status: 'CANCELLED',
      quantity: 4,
      createdAt: earlierToday(250),
      cancelledAt: earlierToday(100),
      // Cancelled with its donation, which an admin removed.
      cancelledById: DEMO_ADMIN_ID,
    },
    {
      key: 'burghul-khair',
      listing: 'burghul',
      charity: 'khair',
      status: 'COMPLETED',
      quantity: 35,
      received: 33,
      createdAt: dayAt(1, 11),
      pickedUpAt: dayAt(1, 14),
      completedAt: dayAt(1, 15),
    },
    {
      key: 'breadYesterday-baraka',
      listing: 'breadYesterday',
      charity: 'baraka',
      status: 'COMPLETED',
      quantity: 30,
      received: 30,
      createdAt: dayAt(1, 9),
      pickedUpAt: dayAt(1, 12),
      completedAt: dayAt(1, 13),
    },
    {
      key: 'breadYesterday-amal',
      listing: 'breadYesterday',
      charity: 'amal',
      status: 'COMPLETED',
      quantity: 20,
      received: 20,
      createdAt: dayAt(1, 10),
      pickedUpAt: dayAt(1, 16),
      completedAt: dayAt(1, 17),
    },
    {
      key: 'mujaddara-khair',
      listing: 'mujaddara',
      charity: 'khair',
      status: 'COMPLETED',
      quantity: 12,
      received: 12,
      createdAt: dayAt(2, 12),
      pickedUpAt: dayAt(2, 15),
      completedAt: dayAt(2, 16),
    },
    {
      key: 'mujaddara-baraka',
      listing: 'mujaddara',
      charity: 'baraka',
      status: 'EXPIRED',
      quantity: 5,
      createdAt: dayAt(2, 13),
      expiredAt: dayAt(2, 20),
    },
    {
      key: 'tannour-amal',
      listing: 'tannour',
      charity: 'amal',
      status: 'COMPLETED',
      quantity: 20,
      received: 12,
      createdAt: dayAt(4, 10),
      pickedUpAt: dayAt(4, 13),
      completedAt: dayAt(4, 14),
    },
  ];

  const listingIds = new Map(listingSeeds.map((seed) => [seed.key, crypto.randomUUID()]));
  const reservationIds = new Map(reservationSeeds.map((seed) => [seed.key, crypto.randomUUID()]));
  const listingSeed = (key: string) => {
    const seed = listingSeeds.find((candidate) => candidate.key === key);
    const id = listingIds.get(key);
    if (!seed || !id) throw new Error(`Demo data: unknown donation "${key}".`);
    return { seed, id };
  };
  const reservationSeed = (key: string) => {
    const seed = reservationSeeds.find((candidate) => candidate.key === key);
    const id = reservationIds.get(key);
    if (!seed || !id) throw new Error(`Demo data: unknown reservation "${key}".`);
    return { seed, id };
  };

  const listings = listingSeeds.map(({ key, donor, total, ...columns }) => {
    // What reservations still hold is taken out of the total, exactly as the services do.
    const held = reservationSeeds
      .filter((seed) => seed.listing === key)
      .filter((seed) => ['RESERVED', 'PICKED_UP', 'COMPLETED'].includes(seed.status))
      .reduce((sum, seed) => sum + seed.quantity, 0);
    return {
      ...columns,
      id: listingSeed(key).id,
      organizationId: organizationId(donor),
      totalQuantity: total,
      availableQuantity: total - held,
      updatedAt: columns.createdAt,
    };
  });

  const reservations = reservationSeeds.map((seed) => {
    const listing = listingSeed(seed.listing);
    const handedOver = seed.pickedUpAt !== undefined;
    return {
      id: reservationSeed(seed.key).id,
      listingId: listing.id,
      organizationId: organizationId(seed.charity),
      status: seed.status,
      quantity: seed.quantity,
      receivedQuantity: seed.received ?? null,
      notes: seed.notes ?? null,
      createdById: memberId(seed.charity),
      pickedUpAt: seed.pickedUpAt ?? null,
      pickedUpById: handedOver ? memberId(listing.seed.donor) : null,
      completedAt: seed.completedAt ?? null,
      completedById: seed.completedAt ? memberId(seed.charity) : null,
      cancelledAt: seed.cancelledAt ?? null,
      cancelledById: seed.cancelledById ?? null,
      expiredAt: seed.expiredAt ?? null,
      createdAt: seed.createdAt,
      updatedAt: seed.completedAt ?? seed.pickedUpAt ?? seed.cancelledAt ?? seed.createdAt,
    };
  });

  // ── Reports ──────────────────────────────────────────────────────────────────────────────

  const reportSeeds: ReportSeed[] = [
    {
      reporter: 'khair',
      reservation: 'bread-khair',
      reason: 'UNSAFE_FOOD',
      description: 'عدد من ربطات الخبز عليها آثار عفن واضحة عند الاستلام.',
      createdAt: earlierToday(15),
    },
    {
      reporter: 'amal',
      reservation: 'freekeh-amal',
      reason: 'INACCURATE_INFORMATION',
      description: 'حجزنا 10 وجبات واستلمنا 8 فقط، والوجبات أصغر من الموصوف في الإعلان.',
      createdAt: earlierToday(30),
    },
    {
      reporter: 'qalaa',
      reservation: 'vegetables-baraka',
      reason: 'NO_SHOW',
      description: 'لم يحضر أحد من الجمعية لاستلام الوجبات المحجوزة ولم يُلغَ الحجز.',
      createdAt: ago(40 * MINUTE),
    },
    {
      reporter: 'khair',
      donation: 'pasta',
      reason: 'INACCURATE_INFORMATION',
      description: 'الوصف لا يذكر المايونيز والبيض مع أنهما ظاهران في الطعام المعروض.',
      createdAt: earlierToday(160),
      decision: {
        status: 'RESOLVED',
        note: 'تمت إزالة التبرع من المنصة وتنبيه المطعم إلى ذكر المكونات كاملة.',
        at: earlierToday(100),
      },
    },
    {
      reporter: 'amal',
      reservation: 'tannour-amal',
      reason: 'INACCURATE_INFORMATION',
      description: 'استلمنا 12 ربطة فقط من أصل 20، وجزء من الخبز كان قديماً وغير صالح.',
      createdAt: dayAt(4, 20),
      decision: {
        status: 'RESOLVED',
        note: 'تم التحقق من البلاغ مع المخبز وتعليق حسابه.',
        at: dayAt(3, 10),
      },
    },
    {
      reporter: 'baraka',
      donation: 'harisa',
      reason: 'OTHER',
      description: 'حاولنا الاتصال للاستفسار عن التبرع عدة مرات دون رد من المتجر.',
      createdAt: dayAt(2, 23),
      decision: {
        status: 'DISMISSED',
        note: 'لا توجد مخالفة: انتهت مهلة الاستلام قبل محاولة التواصل.',
        at: dayAt(1, 9),
      },
    },
  ];

  const reports = reportSeeds.map((seed) => {
    const reservation = seed.reservation ? reservationSeed(seed.reservation) : null;
    const listing = listingSeed(reservation ? reservation.seed.listing : (seed.donation ?? ''));
    // A report is about the other party of the reservation, or about the donor of the donation.
    const reported =
      reservation && reservation.seed.charity !== seed.reporter
        ? reservation.seed.charity
        : listing.seed.donor;
    return {
      id: crypto.randomUUID(),
      reporterOrganizationId: organizationId(seed.reporter),
      reporterId: memberId(seed.reporter),
      reportedOrganizationId: organizationId(reported),
      listingId: listing.id,
      reservationId: reservation?.id ?? null,
      reason: seed.reason,
      description: seed.description,
      status: seed.decision?.status ?? ('OPEN' as const),
      resolutionNote: seed.decision?.note ?? null,
      resolvedAt: seed.decision?.at ?? null,
      resolvedById: seed.decision ? DEMO_ADMIN_ID : null,
      createdAt: seed.createdAt,
      updatedAt: seed.decision?.at ?? seed.createdAt,
    };
  });

  // ── Admin decisions ──────────────────────────────────────────────────────────────────────

  const adminActions: DemoData['adminActions'] = [];
  for (const key of ORGANIZATION_KEYS) {
    const seed: OrganizationSeed = ORGANIZATIONS[key];
    const reviewedAt = dayAt(Math.max(seed.daysAgo - 1, 0), 12);
    const action = { adminId: DEMO_ADMIN_ID, organizationId: organizationId(key) };

    if (seed.status === 'APPROVED' || seed.status === 'SUSPENDED') {
      adminActions.push({
        ...action,
        id: crypto.randomUUID(),
        type: 'ORGANIZATION_APPROVED',
        reason: null,
        createdAt: reviewedAt,
      });
    }
    if (seed.status === 'REJECTED') {
      adminActions.push({
        ...action,
        id: crypto.randomUUID(),
        type: 'ORGANIZATION_REJECTED',
        reason: seed.reason ?? null,
        createdAt: reviewedAt,
      });
    }
    if (seed.status === 'SUSPENDED') {
      adminActions.push({
        ...action,
        id: crypto.randomUUID(),
        type: 'ORGANIZATION_SUSPENDED',
        reason: seed.reason ?? null,
        // Together with the report that led to it.
        createdAt: dayAt(3, 10),
      });
    }
  }
  const removed = listingSeed('pasta');
  adminActions.push({
    id: crypto.randomUUID(),
    type: 'DONATION_REMOVED',
    adminId: DEMO_ADMIN_ID,
    organizationId: organizationId(removed.seed.donor),
    listingId: removed.id,
    reason: 'الوصف لا يطابق الطعام ولم تُذكر مسببات الحساسية.',
    createdAt: earlierToday(100),
  });

  return { organizations, users, listings, reservations, reports, adminActions };
}
