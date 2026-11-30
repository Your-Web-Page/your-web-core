/** TESTIMONIAL_SOURCES. */
/** Module for testimonials (payload/seed/testimonials.ts). */
export const TESTIMONIAL_SOURCES = [
  { name: 'Google', sortOrder: 1 },
  { name: 'Facebook', sortOrder: 2 },
  { name: 'Instagram', sortOrder: 3 },
  { name: 'Yelp', sortOrder: 4 },
] as const;

/** TestimonialSourceName type. */
export type TestimonialSourceName = (typeof TESTIMONIAL_SOURCES)[number]['name'];

/** Testimonial interface. */
export interface Testimonial {
  id: string;
  quote: string;
  authorName: string;
  source: TestimonialSourceName;
  location: string;
  approved: boolean;
}

/** TESTIMONIALS. */
export const TESTIMONIALS: Testimonial[] = [
  {
    id: '1',
    quote:
      'I had my cultural outfit altered at Your Seamstress. The length and cuff button were adjusted perfectly now it fits just right. Excellent, precise tailoring.',
    authorName: 'Muhammad Fayyaz',
    source: 'Yelp',
    location: 'Charlottetown, PE',
    approved: true,
  },
  {
    id: '2',
    quote:
      'Great service. Very professional. Wonderful people. Excellent eye for detail. Did quality alterations very fast!!!',
    authorName: 'Lisa M Blanchard',
    source: 'Google',
    location: 'Charlottetown, PE',
    approved: true,
  },
  {
    id: '3',
    quote:
      'I called last minute and she was able to book me in to alter my ball dress gown. Very professional and understandable and the dress was ready to pick up by end of day. Thank you so much!',
    authorName: 'Shanti',
    source: 'Google',
    location: 'Charlottetown, PE',
    approved: true,
  },
  {
    id: '4',
    quote:
      'Got an abaya altered here and couldn’t be happier. She shortened it by about 3 inches and did it so neatly; with hand sewing, no less! Quick, professional, and really knows her craft. Highly recommend Your Seamstress if you want your clothes in good hands.',
    authorName: 'Omair Imtiaz',
    source: 'Google',
    location: 'Charlottetown, PE',
    approved: true,
  },
  {
    id: '5',
    quote:
      'You have stitched my clothes very well, thank you Sana. Really you are a very good professional tailor.',
    authorName: 'Saima Zeba Qadri',
    source: 'Google',
    location: 'Charlottetown, PE',
    approved: true,
  },
  {
    id: '6',
    quote:
      'Had a dress made here and it was done professionally... exceptional work. Highly recommend.',
    authorName: 'Khadija Mohamed',
    source: 'Google',
    location: 'Charlottetown, PE',
    approved: true,
  },
  {
    id: '7',
    quote:
      'I took my work skirt in to be hemmed up. Not only did Sana do an amazing job, she had it completed ahead of time. I would highly recommend her. I will be taking other items in for sure.',
    authorName: 'Michelle',
    source: 'Google',
    location: 'Charlottetown, PE',
    approved: true,
  },
  {
    id: '8',
    quote:
      'Such amazing service! I came in with my prom dress last minute and she got it fully done in an hour. But the work wasn’t rushed and the dress was hemmed and altered perfectly. I couldn’t have asked for it to be done better.',
    authorName: 'Callie P.',
    source: 'Yelp',
    location: 'Charlottetown, PE',
    approved: true,
  },
  {
    id: '9',
    quote:
      'I cannot say enough good things about this place. She did my daughter’s prom dress in a pinch. Very friendly and very professional. Absolutely the place to go.',
    authorName: 'David Whitlock',
    source: 'Facebook',
    location: 'Charlottetown, PE',
    approved: true,
  },
  {
    id: '10',
    quote:
      'Absolutely recommend! Dropped off my daughter’s prom dress for hemming and it was ready the next day. Price was very reasonable.',
    authorName: 'Shannon Hutton MacQuarrie',
    source: 'Facebook',
    location: 'Charlottetown, PE',
    approved: true,
  },
  {
    id: '11',
    quote:
      'She altered my dress for Mother of the groom and hemmed my husband’s pants. Great work, very friendly and good prices.',
    authorName: 'Alice Vanderzwaag',
    source: 'Google',
    location: 'Charlottetown, PE',
    approved: true,
  },
  {
    id: '12',
    quote:
      'Amazing quality and comparatively very fast from others in PEI. She was sweet, respectful and very attentive to my embroidery. A++++',
    authorName: 'Kelley Harron',
    source: 'Google',
    location: 'Charlottetown, PE',
    approved: true,
  },
  {
    id: '13',
    quote:
      'I needed a bridesmaid dress hemmed, and the straps altered on somewhat short notice. The dress was done very quickly and very well and communication was great. Thanks Sana!',
    authorName: 'Micheala',
    source: 'Google',
    location: 'Charlottetown, PE',
    approved: true,
  },
  {
    id: '14',
    quote:
      'Sana is lovely and did a perfect job shortening my bridesmaid dress! The work was perfect and completed very quickly.',
    authorName: 'Adrienne Kenny',
    source: 'Google',
    location: 'Charlottetown, PE',
    approved: true,
  },
  {
    id: '15',
    quote:
      'Very professional and great to deal with. The alteration was completed quickly, and I’m very happy with the result!',
    authorName: 'Sharna Reynard',
    source: 'Facebook',
    location: 'Charlottetown, PE',
    approved: true,
  },
  {
    id: '16',
    quote:
      'Sana is an absolute lifesaver! My toddler’s jeans had a super loose waist and kept sliding down, and we needed them fixed ASAP. Sana took them in and added an adjustable buttoned elastic waistband so we can resize them as he grows, all done within the same week! Genius solution, neat stitching, perfect fit. She was kind, fast, and professional. 10/10 recommend!',
    authorName: 'Shams',
    source: 'Google',
    location: 'Charlottetown, PE',
    approved: true,
  },
  {
    id: '17',
    quote:
      'I had some stains that I needed covered. They did embroidered stars for me in just 2 hours at a very reasonable price. I’m very happy with the results.',
    authorName: 'Barbara H',
    source: 'Google',
    location: 'Charlottetown, PE',
    approved: true,
  },
  {
    id: '18',
    quote:
      'Sana hemmed my bridesmaids dress and did a wonderful job. I was impressed (and grateful) with her kindness, the quick turnaround, and the great price!',
    authorName: 'S MacEachern',
    source: 'Google',
    location: 'Charlottetown, PE',
    approved: true,
  },
  {
    id: '19',
    quote:
      'Very sweet people, dedicated to making the product the most accurate to what you’d like. Extremely efficient and fair priced.',
    authorName: 'Emma Davidson',
    source: 'Google',
    location: 'Charlottetown, PE',
    approved: true,
  },
];

/** getApprovedTestimonials. */
export function getApprovedTestimonials(): Testimonial[] {
  return TESTIMONIALS.filter((item) => item.approved);
}
