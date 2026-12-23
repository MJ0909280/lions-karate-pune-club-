export interface CanonicalBranch {
  id: 'manaji-nagar' | 'bhumkar-bridge' | 'jambulwadi-lakeview';
  name: string;
  shortName: string;
  streetAddress: string;
  fullAddress: string;
  telephone: string;
  schemaTelephone: string;
  coach: string;
  timing: string;
  latitude: number;
  longitude: number;
  hasMap: string;
}

export interface LocalFAQItem {
  q: string;
  a: string;
}

export interface LocalAreaConfig {
  slug: string;
  path: string;
  areaName: string;
  shortTabLabel: string;
  seoTitle: string;
  seoDescription: string;
  h1: string;
  marathiSubline: string;
  heroSummary: string;
  nearestBranchId: CanonicalBranch['id'];
  commuteNote: string;
  landmarks: string[];
  highlights: string[];
  faqs: LocalFAQItem[];
}

export const CANONICAL_BASE_URL = 'https://lions-karate-club-pune.vercel.app';
export const CANONICAL_EMAIL = 'LIONSKARATECLUBPUNE09@gmail.com';
export const CANONICAL_PRIMARY_PHONE = '+91 90496 88172';
export const CANONICAL_PRIMARY_TEL = '+919049688172';
export const CANONICAL_SECONDARY_PHONE = '+91 93097 64305';
export const CANONICAL_MAPS_URL = 'https://maps.app.goo.gl/3XTDzC6wYw5RB6Uk8';
export const CANONICAL_MAPS_EMBED_URL =
  'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d224.83810571494917!2d73.82428734320607!3d18.453190649275967!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3bc29527eaea0de1%3A0x92eaea4e93465da7!2sLIONS%20KARATE%20CLUB%20PUNE!5e1!3m2!1sen!2sin!4v1786120515986!5m2!1sen!2sin';
export const CANONICAL_LOGO_URL =
  'https://res.cloudinary.com/dlzdagymx/image/upload/q_auto,f_auto/v1781350907/logo_new_bgwsw9.jpg';
export const CANONICAL_OG_IMAGE_URL =
  'https://res.cloudinary.com/dlzdagymx/image/upload/q_auto,f_auto/v1781350157/WhatsApp_Image_2026-06-13_at_4.57.58_PM_mvcjyf.jpg';

export const CANONICAL_BRANCHES: CanonicalBranch[] = [
  {
    id: 'manaji-nagar',
    name: 'Lions Karate Club Pune - Manaji Nagar Branch (HQ)',
    shortName: 'Manaji Nagar Branch (HQ)',
    streetAddress: 'Vasundhara Pre-Primary School, Near Ganpati Mandir, Manaji Nagar, Narhe',
    fullAddress:
      'Vasundhara Pre-Primary School, Near Ganpati Mandir, Manaji Nagar, Narhe, Pune 411041',
    telephone: '+91 90496 88172',
    schemaTelephone: '+91-90496-88172',
    coach: 'Sensei Maruti Jadhav (2nd Dan)',
    timing: 'Mon – Sat · 5:00 PM – 9:30 PM',
    latitude: 18.4531906,
    longitude: 73.8242873,
    hasMap: CANONICAL_MAPS_URL
  },
  {
    id: 'bhumkar-bridge',
    name: 'Lions Karate Club Pune - Bhumkar Bridge Branch',
    shortName: 'Bhumkar Bridge Branch',
    streetAddress: 'Bhumkar Bridge Road, Narhe',
    fullAddress: 'Bhumkar Bridge Road, Narhe, Pune 411041',
    telephone: '+91 93097 64305',
    schemaTelephone: '+91-93097-64305',
    coach: 'Sensei Shivraj Jejure (2nd Dan)',
    timing: 'Mon – Sat · 5:00 PM – 9:30 PM',
    latitude: 18.4495,
    longitude: 73.8278,
    hasMap: CANONICAL_MAPS_URL
  },
  {
    id: 'jambulwadi-lakeview',
    name: 'Lions Karate Club Pune - Jambulwadi Lake View Branch',
    shortName: 'Jambulwadi Lake View Branch',
    streetAddress: 'Ambegaon-Narhe Bypass, Jambulwadi Lake View',
    fullAddress: 'Ambegaon-Narhe Bypass, Jambulwadi Lake View, Pune 411041',
    telephone: '+91 90496 88172',
    schemaTelephone: '+91-90496-88172',
    coach: 'Sensei Shital Samindar (1st Dan)',
    timing: 'Mon – Sat · 5:00 PM – 9:30 PM',
    latitude: 18.4426,
    longitude: 73.8414,
    hasMap: CANONICAL_MAPS_URL
  }
];

export const CANONICAL_AREAS_SERVED = [
  'Narhe',
  'Manaji Nagar',
  'Dhayari',
  'Ambegaon Pathar',
  'Katraj Bypass',
  'Bhumkar Bridge',
  'Jambulwadi',
  'Ambegaon Budruk',
  'Sinhagad Road',
  'Vadgaon Budruk'
];

export const CANONICAL_HOME_FAQS: LocalFAQItem[] = [
  {
    q: 'Which is the best karate class near Narhe, Dhayari, Ambegaon Pathar, or Katraj Bypass in Pune?',
    a: 'Lions Karate Club Pune operates 3 dedicated centers across Manaji Nagar (HQ at Vasundhara Pre-Primary School, Near Ganpati Mandir, Narhe), Bhumkar Bridge Road, and Jambulwadi Lake View (Ambegaon-Narhe Bypass), Mon–Sat from 5:00 PM to 9:30 PM.'
  },
  {
    q: 'At what age can children start Shotokan Karate training?',
    a: 'Children can join from Age 4 onwards in our Little Tigers batch (ages 4–7), progressing to Young Warriors (ages 8–14) and Elite Dojo (teens & adults 15+), plus private Online 1-on-1 training.'
  },
  {
    q: 'Do you offer a free trial class, self-defense training, and official belt exams?',
    a: 'Yes. Call or WhatsApp +91 90496 88172 or email LIONSKARATECLUBPUNE09@gmail.com to book a free trial class. Students receive a digital Roll ID (LKCP-YYYY-XXX), KAI/WKF-aligned belt grading exams, and ZP School / District / State tournament coaching.'
  },
  {
    q: 'How do parents check Belt Exam results and child progress online?',
    a: 'Open the Student Portal using your official Roll ID (e.g., LKCP-2026-001) to check belt rank progress, upcoming belt grading registration, and published exam results.'
  }
];

export const LOCAL_AREA_PAGES: LocalAreaConfig[] = [
  {
    slug: 'karate-classes-narhe-pune',
    path: '/karate-classes-narhe-pune',
    areaName: 'Narhe & Manaji Nagar, Pune',
    shortTabLabel: 'Narhe & Manaji Nagar',
    seoTitle: 'Karate & Self-Defense Classes in Narhe & Manaji Nagar, Pune',
    seoDescription:
      'Join Shotokan Karate, Kickboxing & Kids Self-Defense in Narhe & Manaji Nagar, Pune (411041). HQ at Vasundhara Pre-Primary School near Ganpati Mandir. Mon–Sat 5:00 PM – 9:30 PM. Book Free Trial!',
    h1: 'Karate & Kickboxing Classes in Narhe & Manaji Nagar, Pune',
    marathiSubline: 'नऱ्हे आणि मानाजी नगर, पुणे येथे प्रमाणित कराटे व सेल्फ डिफेन्स क्लासेस (वय ४ पासून पुढे)',
    heroSummary:
      'Train directly at our Narhe Headquarters (Vasundhara Pre-Primary School, Near Ganpati Mandir, Manaji Nagar) or Bhumkar Bridge center with 2nd Dan National Medalist coaches.',
    nearestBranchId: 'manaji-nagar',
    commuteNote: 'Walking distance from Manaji Nagar Ganpati Mandir, Zeal Chowk, and Narhe Gaon (Pune 411041).',
    landmarks: [
      'Manaji Nagar Ganpati Mandir',
      'Vasundhara Pre-Primary School',
      'Zeal College Chowk, Narhe',
      'Narhe Gaon & Mokarwadi Link'
    ],
    highlights: [
      'Kids Little Tigers batch starting at Age 4 with posture, discipline & focus training',
      'Dedicated evening slots Mon–Sat from 5:00 PM to 9:30 PM for school-going students',
      'Direct ZP School, District, State & KAI National competition preparation'
    ],
    faqs: [
      {
        q: 'Where is the Narhe Manaji Nagar karate branch located?',
        a: 'Our Manaji Nagar Headquarters is at Vasundhara Pre-Primary School, Near Ganpati Mandir, Manaji Nagar, Narhe, Pune 411041, open Monday to Saturday from 5:00 PM to 9:30 PM.'
      },
      {
        q: 'Who teaches the Narhe batches and how do I book a free trial?',
        a: 'Chief Instructor Sensei Maruti Jadhav (2nd Dan Black Belt) leads the Manaji Nagar HQ alongside Sensei Shivraj Jejure (Bhumkar Bridge). Call +91 90496 88172 or apply online for a free trial class.'
      }
    ]
  },
  {
    slug: 'karate-classes-dhayari-pune',
    path: '/karate-classes-dhayari-pune',
    areaName: 'Dhayari & Sinhagad Road, Pune',
    shortTabLabel: 'Dhayari & Sinhagad Rd',
    seoTitle: 'Karate Classes Near Dhayari & Sinhagad Road, Pune',
    seoDescription:
      'Looking for Karate classes near Dhayari Phata & Sinhagad Road, Pune? Only 5–8 mins to Lions Karate Club Pune (Manaji Nagar HQ & Bhumkar Bridge). Shotokan Karate, Self-Defense & Kickboxing. Mon–Sat 5–9:30 PM.',
    h1: 'Karate & Self-Defense Classes Near Dhayari & Sinhagad Road, Pune',
    marathiSubline: 'धायरी फाटा आणि सिंहगड रोड परिसरातील मुलांसाठी व मुलींसाठी सर्वोत्तम कराटे प्रशिक्षण',
    heroSummary:
      'Just a 5–8 minute commute from Dhayari Phata, DSK Vishwa Road, and Sinhagad Road to our Manaji Nagar HQ and Bhumkar Bridge dojos in Narhe.',
    nearestBranchId: 'manaji-nagar',
    commuteNote: '5–8 minutes via Dhayari–Narhe Link Road and Vadgaon–Dhayari Phata.',
    landmarks: [
      'Dhayari Phata Chowk',
      'DSK Vishwa & Benkar Wasti',
      'Sinhagad Road Service Lane',
      'Vadgaon Budruk Bridge'
    ],
    highlights: [
      'Trusted by families from Dhayari Phata, DSK Vishwa & Sinhagad Road for structured evening classes',
      'Practical girls & women self-defense workshops led by certified Black Belt instructors',
      'Official digital Student ID Pass (LKCP-YYYY-XXX) and quarterly belt promotion exams'
    ],
    faqs: [
      {
        q: 'Which Lions Karate branch is closest to Dhayari and Sinhagad Road?',
        a: 'Our Manaji Nagar HQ (Vasundhara Pre-Primary School, Near Ganpati Mandir, Narhe) and Bhumkar Bridge Branch are just 5–8 minutes from Dhayari Phata with batches Monday–Saturday 5:00 PM – 9:30 PM.'
      },
      {
        q: 'Are there separate self-defense and beginner classes for girls and young kids?',
        a: 'Yes. Children aged 4–7 join Little Tigers, ages 8–14 join Young Warriors, and teens/adults train in Elite Dojo with dedicated women self-defense modules led by Sensei Shital Samindar.'
      }
    ]
  },
  {
    slug: 'karate-classes-ambegaon-katraj-pune',
    path: '/karate-classes-ambegaon-katraj-pune',
    areaName: 'Ambegaon Pathar & Katraj Bypass, Pune',
    shortTabLabel: 'Ambegaon & Katraj',
    seoTitle: 'Karate Classes in Ambegaon Pathar & Katraj Bypass, Pune',
    seoDescription:
      'Certified Shotokan Karate & Kickboxing near Ambegaon Pathar, Ambegaon Budruk & Katraj Bypass, Pune. Train at Jambulwadi Lake View or Manaji Nagar HQ. Mon–Sat 5:00 PM – 9:30 PM.',
    h1: 'Karate & Kickboxing Classes Near Ambegaon Pathar & Katraj Bypass',
    marathiSubline: 'आंबेगाव पठार, आंबेगाव बुद्रुक आणि कात्रज बायपास जवळील शोटोकान कराटे व किकबॉक्सिंग केंद्र',
    heroSummary:
      'Direct access along the Ambegaon-Narhe Bypass and Katraj–Dehu Road corridor to our Jambulwadi Lake View and Manaji Nagar dojos.',
    nearestBranchId: 'jambulwadi-lakeview',
    commuteNote: 'Immediate bypass access for Ambegaon Budruk, Ambegaon Pathar, Dattanagar & Katraj Chowk families.',
    landmarks: [
      'Ambegaon Pathar & Dattanagar',
      'Katraj Bypass Highway',
      'Ambegaon-Narhe Bypass',
      'Trimurti Chowk & Bharti Vidyapeeth Belt'
    ],
    highlights: [
      'Convenient bypass connectivity for families across Ambegaon Budruk, Ambegaon Pathar & Katraj',
      'Balanced fitness, flexibility, Kumite sparring, and ZP School / District medal coaching',
      'Flexible evening slots between 5:00 PM and 9:30 PM (Monday to Saturday)'
    ],
    faqs: [
      {
        q: 'Which LKCP branch serves Ambegaon Pathar and Katraj Bypass?',
        a: 'Our Jambulwadi Lake View Branch (Ambegaon-Narhe Bypass, Pune 411041) and Manaji Nagar HQ are directly accessible from Ambegaon Pathar, Dattanagar, and Katraj Bypass.'
      },
      {
        q: 'Do students from Ambegaon and Katraj prepare for official tournaments?',
        a: 'Yes, students train for ZP School, District, State, and KAI National Karate & Kickboxing events, with 2026–27 ZP School medalists trained directly at our academy.'
      }
    ]
  },
  {
    slug: 'karate-classes-bhumkar-bridge-jambulwadi',
    path: '/karate-classes-bhumkar-bridge-jambulwadi',
    areaName: 'Bhumkar Bridge & Jambulwadi, Pune',
    shortTabLabel: 'Bhumkar & Jambulwadi',
    seoTitle: 'Karate Classes at Bhumkar Bridge & Jambulwadi Lake View, Pune',
    seoDescription:
      'Official Lions Karate Club Pune centers at Bhumkar Bridge Road (+91 93097 64305) & Jambulwadi Lake View. Shotokan Karate, Self-Defense & Kickboxing Mon–Sat 5:00 PM – 9:30 PM.',
    h1: 'Karate Classes at Bhumkar Bridge & Jambulwadi Lake View, Pune',
    marathiSubline: 'भूमकर ब्रिज रोड आणि जांभुळवाडी लेक व्ह्यू येथील लायन्स कराटे क्लब पुणे शाखा',
    heroSummary:
      'Dedicated evening dojo training right on Bhumkar Bridge Road (Sensei Shivraj Jejure) and Ambegaon-Narhe Bypass, Jambulwadi Lake View (Sensei Shital Samindar).',
    nearestBranchId: 'bhumkar-bridge',
    commuteNote: 'Located right along Bhumkar Bridge Road and the Ambegaon-Narhe / Jambulwadi Bypass.',
    landmarks: [
      'Bhumkar Bridge Road, Narhe',
      'Jambulwadi Lake View Bypass',
      'Mokarwadi & Navale Bridge Corridor',
      'Ambegaon-Narhe Bypass'
    ],
    highlights: [
      'Two specialized centers led by Sensei Shivraj Jejure (2nd Dan) and Sensei Shital Samindar (1st Dan)',
      'Structured evening sessions Mon–Sat from 5:00 PM to 9:30 PM',
      'Full curriculum: Shotokan Kata, Kumite sparring, Kickboxing conditioning & Belt Exams'
    ],
    faqs: [
      {
        q: 'What are the timings and phone numbers for Bhumkar Bridge & Jambulwadi branches?',
        a: 'Both branches operate Monday to Saturday from 5:00 PM to 9:30 PM. Reach Bhumkar Bridge Branch at +91 93097 64305 or Academy HQ / Jambulwadi at +91 90496 88172.'
      },
      {
        q: 'Can siblings from different age groups attend evening classes together?',
        a: 'Yes! Evening slots between 5:00 PM and 9:30 PM run Little Tigers (4–7), Young Warriors (8–14), and Elite Dojo (15+) so siblings can train conveniently at the same dojo.'
      }
    ]
  }
];

export function findLocalAreaByPath(pathname: string): LocalAreaConfig | null {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  return LOCAL_AREA_PAGES.find((area) => area.path === normalized) || null;
}
