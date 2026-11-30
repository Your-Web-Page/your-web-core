/** Module for faqs (payload/seed/faqs.ts). */
import type { SeedText } from './lib/types.js';

/** FaqItem interface. */
export interface FaqItem {
  id: string;
  question: string;
  answer: SeedText;
  featuredOnHome?: boolean;
}

/** FaqGroup interface. */
export interface FaqGroup {
  title: string;
  items: FaqItem[];
}

/** FAQ_GROUPS. */
export const FAQ_GROUPS: FaqGroup[] = [
  {
    title: 'General',
    items: [
      {
        id: 'business-hours',
        question: 'What are your business hours?',
        answer: [
          'We are open ',
          { macro: 'hours' },
          '. Call, email or send a message through the ',
          { macro: 'contact-page' },
          ' to book a time.',
        ],
        featuredOnHome: true,
      },
      {
        id: 'how-to-book',
        question: 'How do I book an appointment?',
        answer: [
          'Call ',
          { macro: 'phone' },
          ', email ',
          { macro: 'email' },
          ', or use the form on the ',
          { macro: 'contact-page' },
          '. Tell us what the piece is and when you need it, and we will confirm a fitting time.',
        ],
        featuredOnHome: true,
      },
      {
        id: 'payment-methods',
        question: 'What payment methods do you accept?',
        answer:
          'We accept cash, credit cards (Visa, MasterCard and American Express) and e-transfers. Payment is due when the job is complete unless we have agreed otherwise.',
      },
      {
        id: 'pickup-delivery',
        question: 'Do you offer pickup and delivery services?',
        answer:
          'Yes, we offer local pickup and delivery in the Charlottetown area. Embroidery orders can also be shipped anywhere in Canada.',
      },
      {
        id: 'how-far-ahead',
        question: 'How far in advance should I book?',
        answer:
          'We recommend booking at least one to two weeks ahead, especially for weddings, proms and other fixed dates. Complex gowns and custom pieces may need more than one fitting.',
        featuredOnHome: true,
      },
      {
        id: 'consultations',
        question: 'Do you provide consultations?',
        answer:
          'Every service starts with a consultation. We look at the garment or design together, talk through what you want, and explain what we need to assess before we can confirm the price.',
      },
      {
        id: 'appointment-fees',
        question: 'Is there a fee for an appointment or consultation?',
        answer:
          'No. Appointments and consultations are free. If you decide to go ahead, we confirm the price and timeline before we begin.',
        featuredOnHome: true,
      },
      {
        id: 'studio-pets',
        question: 'Do you have pets in your shop?',
        answer:
          'Yes, we have Aya, our friendly cat. Please let us know when booking if you have allergies or concerns.',
        featuredOnHome: true,
      },
    ],
  },
  {
    title: 'Tailoring',
    items: [
      {
        id: 'what-to-bring-fitting',
        question: 'What should I bring to my fitting?',
        answer:
          'Bring the garment, the shoes and undergarments you plan to wear with it, and any inspiration photos. If you are having something made, bring the fabric and any reference pieces you already own.',
      },
      {
        id: 'alteration-pricing',
        question: 'How is alteration pricing calculated?',
        answer:
          'The price depends on the garment, fabric, complexity and changes involved. We assess it at your consultation and confirm the price and timeline before we begin. There is no appointment or consultation fee.',
      },
      {
        id: 'alteration-turnaround',
        question: 'How long do alterations take?',
        answer:
          'Standard turnaround is three to seven days. Rush orders are available when the schedule allows, and bridal or heavily structured pieces may need extra fittings.',
      },
      {
        id: 'custom-garment',
        question: 'Can you make a custom garment from scratch?',
        answer:
          'Yes. We make custom dresses, gowns, trousers, skirts and tops. We start with a consultation, take measurements, and build in fittings so the finished piece fits the way you pictured it.',
      },
    ],
  },
  {
    title: 'Embroidery',
    items: [
      {
        id: 'embroidery-minimum',
        question: 'Do you have a minimum embroidery order?',
        answer:
          'No. Single items are welcome. New artwork needs a one-time digitizing fee to prepare it for embroidery; the fee is included in the confirmed price.',
      },
      {
        id: 'embroidery-colours',
        question: 'How many thread colours can I choose from?',
        answer:
          'More than 200 colours, including 12 glow-in-the-dark shades. We match your artwork as closely as possible, though exact matches can vary with thread availability and fabric.',
      },
      {
        id: 'embroidery-turnaround',
        question: 'How long does an embroidery order take?',
        answer:
          'We review your design first, then confirm the price and turnaround. Production usually takes three to seven days after you approve the design and price, and Canada-wide shipping is available.',
      },
      {
        id: 'what-can-be-embroidered',
        question: 'What items can you embroider?',
        answer:
          'Caps, hats and beanies; hoodies and sweatshirts; shirts and polos; aprons and uniforms; handkerchiefs and napkins; dresses and formal wear; sports jerseys; bags and accessories. If you are not sure about an item, ask us.',
      },
    ],
  },
];

/** getFeaturedFaqs. */
export function getFeaturedFaqs(): FaqItem[] {
  const featured: FaqItem[] = [];
  for (const group of FAQ_GROUPS) {
    for (const item of group.items) {
      if (item.featuredOnHome) {
        featured.push(item);
      }
    }
  }
  return featured;
}
