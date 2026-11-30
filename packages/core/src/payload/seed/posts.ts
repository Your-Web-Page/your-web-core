/** Module for posts (payload/seed/posts.ts). */

/** PostCategory type. */
export type PostCategory =
  | 'Alterations'
  | 'Embroidery'
  | 'Care'
  | 'News';

/** PostSection interface. */
export interface PostSection {
  heading?: string;
  paragraphs?: string[];
  bullets?: string[];
}

/** PostEntry interface. */
export interface PostEntry {
  slug: string;
  title: string;
  metaTitle: string;
  metaDescription: string;
  excerpt: string;
  category: PostCategory;
  tags: string[];
  publishDate: string;
  isoDate: string;
  readTime: number;
  sections: PostSection[];
}

/** POST_CATEGORIES. */
export const POST_CATEGORIES: readonly ('All' | PostCategory)[] = [
  'All',
  'Alterations',
  'Embroidery',
  'Care',
  'News',
] as const;

/** POSTS. */
export const POSTS: PostEntry[] = [
  {
    slug: 'what-to-bring-to-your-fitting',
    title: 'What to bring to your fitting',
    metaTitle: 'What to Bring to Your Fitting | Your Seamstress and Embroidery PEI',
    metaDescription:
      'The shoes, undergarments and references that make a fitting run smoothly — and why each one matters before we pin a single seam.',
    excerpt:
      'A fitting works best when you arrive dressed the way you plan to wear the piece. Here is exactly what to bring and why.',
    category: 'Alterations',
    tags: ['Fittings', 'Alterations', 'Preparation'],
    publishDate: 'November 18, 2026',
    isoDate: '2026-11-18',
    readTime: 4,
    sections: [
      {
        paragraphs: [
          'The more accurately you can show us how you will wear a piece, the better the fit will be — and the fewer appointments it takes to get there. Most fitting problems come down to one missing item: the wrong shoes, the wrong undergarment, or no photo of the neckline you have in mind.',
          'Here is what to bring, whatever the occasion.',
        ],
      },
      {
        heading: 'The shoes you will actually wear',
        paragraphs: [
          'Hem length is set by the shoe. A dress measured in flat sandals will sit differently in a two-inch heel, and a trouser hem that looks right standing still can catch underfoot when you walk. Bring the exact pair you plan to wear, including any heel insoles or pads.',
          'If those shoes are not available yet, bring the closest match and tell us the heel height. We will note it and confirm the length at the second fitting once the real pair arrives.',
        ],
      },
      {
        heading: 'The right undergarments',
        paragraphs: [
          'Strapless dresses, structured bodices and lightweight fabrics all behave differently depending on what is underneath them. If you plan to wear shapewear, a specific bra style or a slip, wear them to the fitting so we are adjusting for the real silhouette.',
          'For bridal and formal fittings, also bring any jewellery or belt that sits near the neckline or waist. These small additions change where a neckline falls and how a waistband sits.',
        ],
      },
      {
        heading: 'References and photos',
        paragraphs: [
          'A photo communicates more clearly than a description. If you know you want the hem a specific length, or there is a neckline you like on another garment, bring a picture. It gives us a shared reference point before we start pinning.',
          'If you are unsure what you want, that is fine too. Bring the garment and we will work through the options together at the consultation.',
        ],
      },
      {
        heading: 'Plan for a second fitting when needed',
        bullets: [
          'Simple hems and waist-in alterations are often done in a single appointment.',
          'Bridal, prom and structured garments usually need two fittings: one to pin and one to confirm.',
          'Book at least one to two weeks before your event for straightforward alterations, and longer for custom or heavily structured pieces.',
          'Tell us your event date as early as possible — this protects the schedule for a final check.',
        ],
      },
    ],
  },
  {
    slug: 'understanding-embroidery-thread',
    title: 'Understanding embroidery thread',
    metaTitle: 'Understanding Embroidery Thread | Your Seamstress and Embroidery PEI',
    metaDescription:
      'Rayon, polyester, cotton, wool — what each embroidery thread type is for, how they behave on fabric, and when to choose one over another.',
    excerpt:
      'The thread you choose changes everything: how the design reads, how it wears, and whether the colour holds after washing.',
    category: 'Embroidery',
    tags: ['Embroidery', 'Thread', 'Materials'],
    publishDate: 'November 4, 2026',
    isoDate: '2026-11-04',
    readTime: 5,
    sections: [
      {
        paragraphs: [
          'Not all embroidery thread is the same. Rayon, polyester, cotton and wool each behave differently on fabric and in the machine, and each produces a different result under light. Choosing the right one matters as much as choosing the right design.',
        ],
      },
      {
        heading: 'Rayon',
        paragraphs: [
          'Rayon thread has a high sheen and a soft drape. It catches light well, which makes it a popular choice for logos and lettering where you want the design to stand out from a distance. The drawback is heat sensitivity: rayon can be affected by high-temperature washing and pressing, so it works best on garments that are washed gently or dry-cleaned.',
          'On dark fabrics, rayon is especially effective because the sheen adds contrast without needing a lighter colour.',
        ],
      },
      {
        heading: 'Polyester',
        paragraphs: [
          'Polyester thread is the workhorse of commercial embroidery. It has a slight sheen, good colourfastness and holds up well through repeated industrial washing — which is why it is the standard for workwear, uniforms and anything that will be laundered frequently.',
          'The colour range is wide, and polyester is colourfast across most wash temperatures, so it is a safe default when you are not sure how the garment will be cared for.',
        ],
      },
      {
        heading: 'Cotton',
        paragraphs: [
          'Cotton thread has a matte finish. Where rayon and polyester reflect light, cotton absorbs it, which gives embroidery a flatter, more hand-stitched appearance. It suits vintage-style designs, linen garments and anything where a natural look is part of the brief.',
          'Cotton is less elastic than synthetic threads, so it works better on stable, woven fabrics than on knits. It is also the preferred choice when the finished piece will be pressed frequently, since it handles heat well.',
        ],
      },
      {
        heading: 'Wool and specialty threads',
        paragraphs: [
          'Wool thread produces a thick, raised effect and is used for crest-style embroidery, team badges and designs that need dimension. It is not suitable for fine details because the thickness limits how precisely the needle can follow a line.',
          'Metallic threads are a specialty option for accents — often used for borders or highlights rather than full designs because they are harder to work with at high speed and can fray if not handled carefully.',
        ],
      },
      {
        heading: 'Choosing the right thread for your order',
        bullets: [
          'Workwear and uniforms: polyester for durability and colourfastness.',
          'Polos, hats and retail garments: rayon for sheen, polyester for longevity.',
          'Linen, canvas and heritage pieces: cotton for a natural finish.',
          'Crests, patches and raised designs: wool.',
          'Accents on formal or presentation pieces: metallic, used sparingly.',
        ],
      },
    ],
  },
  {
    slug: 'trying-on-clothes-what-to-pay-attention-to',
    title: 'Trying on clothes: what to pay attention to',
    metaTitle: 'What to Check When Trying on Clothes | Your Seamstress and Embroidery PEI',
    metaDescription:
      'Shoulder seams, seat room, button pull — the specific details that tell you whether a piece fits or whether an alteration will make it work.',
    excerpt:
      'Most people look in the mirror without knowing what they are looking for. Here is a practical checklist for trying on anything.',
    category: 'Alterations',
    tags: ['Fittings', 'Alterations', 'Fit'],
    publishDate: 'October 21, 2026',
    isoDate: '2026-10-21',
    readTime: 4,
    sections: [
      {
        paragraphs: [
          'A good alteration starts with knowing what is wrong. When you try something on, there are specific things worth checking — not just whether the garment feels comfortable, but whether the structure is in the right place. Here is what to look at.',
        ],
      },
      {
        heading: 'Shoulder seams',
        paragraphs: [
          'The shoulder seam of a jacket or shirt should sit right at the edge of your shoulder — not sliding down your arm, and not pulling toward your neck. If the shoulder seam is off, it affects everything below it: the sleeve hang, the chest fit and the way the collar sits.',
          'Shoulder width is one of the harder alterations to make cleanly on a structured garment. If the shoulders fit but nothing else does, the piece is a good candidate for alteration. If the shoulders are off, it may be worth looking for a different size.',
        ],
      },
      {
        heading: 'Chest and button pull',
        paragraphs: [
          'On a shirt or jacket, do up all the buttons and look at the placket. If the fabric pulls between the buttons — creating a horizontal tug toward the opening — the chest or waist is too tight. The button is not the problem; the fit across the body is.',
          'A small amount of ease across the chest is correct. The fabric should lie flat without strain.',
        ],
      },
      {
        heading: 'Seat and thigh room in trousers',
        paragraphs: [
          'Sit down in the trousers, then stand up and walk a few steps. Trousers that fit well allow you to do both without the seat pulling tight or the waistband gaping. The crotch seam should sit close to the body without binding.',
          'If the seat is too tight, an alteration can let out the seam if there is enough fabric. If it gapes at the back waistband, a waistband adjustment can close the gap without changing the seat.',
        ],
      },
      {
        heading: 'Hem length',
        paragraphs: [
          'Stand in the shoes you plan to wear with the piece and look at where the hem falls. For trousers, the hem should break slightly over the shoe. For dresses and skirts, the length is a matter of preference, but the hem should be even all the way round.',
          'Hem alterations are among the most straightforward we do. If everything else about a piece fits, a hem adjustment is a simple way to make it work.',
        ],
      },
      {
        heading: 'What is worth altering and what is not',
        bullets: [
          'Worth altering: hems, waist in or out, side seams, sleeve length, trouser seat.',
          'Harder to alter cleanly: shoulder width on structured jackets, jacket chest width on a fully canvassed garment.',
          'Not worth altering: a piece where multiple major measurements are wrong — it will cost more than the garment is worth.',
          'Ask us: if you are not sure whether something is alterable, bring it in. We will tell you honestly what is possible and what it will cost.',
        ],
      },
    ],
  },
  {
    slug: 'caring-for-embroidered-garments',
    title: 'Caring for embroidered garments',
    metaTitle: 'How to Care for Embroidered Garments | Your Seamstress and Embroidery PEI',
    metaDescription:
      'Washing, pressing and storing embroidered pieces without damaging the stitching — practical guidance for everyday workwear and special occasion garments.',
    excerpt:
      'Embroidery holds up well when it is cared for correctly. The main things to avoid are heat, abrasion and sharp folds across the stitching.',
    category: 'Care',
    tags: ['Embroidery', 'Care', 'Laundering'],
    publishDate: 'October 7, 2026',
    isoDate: '2026-10-07',
    readTime: 3,
    sections: [
      {
        paragraphs: [
          'Embroidered garments last a long time when they are washed and stored with a small amount of care. The stitching itself is durable, but high heat, aggressive agitation and sharp folds can break down the backing and cause threads to pull.',
        ],
      },
      {
        heading: 'Washing',
        paragraphs: [
          'Turn the garment inside out before washing. This protects the surface of the embroidery from direct contact with other items in the drum. Use cool or warm water — not hot — and a gentle cycle.',
          'For delicate pieces, hand washing is the safest option. Fill a basin with cool water and a mild detergent, submerge the garment, and squeeze gently. Do not wring or twist the fabric near the embroidered area.',
        ],
      },
      {
        heading: 'Drying',
        paragraphs: [
          'Air drying is better than machine drying for embroidered pieces. If you use a dryer, use the lowest heat setting and remove the garment while it is still slightly damp.',
          'High heat can shrink the backing fabric used in machine embroidery, which pulls the stitching and distorts the design. This is especially common with polyester and rayon thread on cotton garments.',
        ],
      },
      {
        heading: 'Pressing and ironing',
        paragraphs: [
          'Do not press directly on the embroidery. Place the garment face down on a thick towel and press the reverse side. The towel cushions the stitching and prevents it from being flattened.',
          'If the design needs to be pressed from the front, use a pressing cloth and the lowest heat setting appropriate for the base fabric.',
        ],
      },
      {
        heading: 'Storage',
        bullets: [
          'Fold along seams rather than across embroidered panels.',
          'For long-term storage, roll the garment rather than folding it flat.',
          'Hang structured pieces on padded hangers so the fabric does not crease across the embroidery.',
          'Keep embroidered pieces away from direct sunlight during storage — prolonged UV exposure fades thread colour over time, particularly with rayon.',
        ],
      },
    ],
  },
  {
    slug: 'choosing-embroidery-thread-colours',
    title: 'Choosing embroidery thread colours',
    metaTitle: 'Choosing Embroidery Thread Colours | Your Seamstress and Embroidery PEI',
    metaDescription:
      'Why thread colour shifts between the screen, the fabric swatch and the finished piece — and how to choose a shade you will be happy with.',
    excerpt:
      'A colour that looks right on a monitor can read completely differently on a navy hoodie or a cream linen shirt. Here is how we choose.',
    category: 'Embroidery',
    tags: ['Embroidery', 'Colour', 'Design'],
    publishDate: 'September 23, 2026',
    isoDate: '2026-09-23',
    readTime: 4,
    sections: [
      {
        paragraphs: [
          'Thread colour selection is one of the parts of an embroidery order that most often catches people off guard. A colour that looks correct on a screen or in a Pantone reference can appear lighter, darker or slightly off once it is stitched onto fabric. Understanding why helps you make a better choice before the job runs.',
        ],
      },
      {
        heading: 'Why colours shift',
        paragraphs: [
          'Screens emit light; fabric reflects it. The same hex value will always appear brighter on a monitor than it does on a physical thread under shop lighting. Thread also has texture: rayon and polyester have a sheen that reflects differently at different angles, which means a colour can appear lighter or darker depending on how the light hits it.',
          'The base fabric also changes the perceived thread colour. A red thread on a white shirt reads differently than the same thread on a navy background, because the fabric is absorbing some of the light that would otherwise reflect back.',
        ],
      },
      {
        heading: 'Matching to a Pantone or brand standard',
        paragraphs: [
          'If you have a Pantone reference, we match it to the closest thread colour in the available range. This is usually a very close match, but it is rarely an exact one — thread is not ink, and the manufacturing tolerances for thread colour are wider than those for print.',
          'For brand work where colour accuracy is important, we recommend approving a physical sample before a full run. We can stitch a small test piece on the same fabric as your order so you can see the actual result under real light before committing.',
        ],
      },
      {
        heading: 'Contrast and readability',
        paragraphs: [
          'A design that reads clearly at close range may become unclear at a distance if there is not enough contrast between the thread and the fabric. This is particularly common with tone-on-tone embroidery — dark thread on a dark background — which can look elegant up close but disappear from a few metres away.',
          'For logos and text that need to be legible at a distance, more contrast is usually better. For decorative or texture-driven designs, a lower-contrast approach can work well.',
        ],
      },
      {
        heading: 'Practical steps for colour selection',
        bullets: [
          'Start with the fabric in hand: bring the garment or swatch to the consultation so we can hold threads against it.',
          'Note your lighting context: office, outdoor, event lighting — thread reads differently in each.',
          'If you have a brand standard, share the Pantone or CMYK reference and we will find the closest match.',
          'For large or repeated orders, approve a stitched sample first.',
          'When in doubt, choose slightly more contrast than you think you need.',
        ],
      },
    ],
  },
  {
    slug: 'letting-out-and-taking-in-what-is-possible',
    title: 'Letting out and taking in: what is possible',
    metaTitle: 'Letting Out and Taking In Garments | Your Seamstress and Embroidery PEI',
    metaDescription:
      'How much a garment can be taken in or let out depends on the seam allowance, the construction and the fabric. Here is what to check before you bring something in.',
    excerpt:
      'Whether a garment can be altered depends on how it was made. Knowing what to look for can save a wasted trip.',
    category: 'Alterations',
    tags: ['Alterations', 'Tailoring', 'Construction'],
    publishDate: 'September 9, 2026',
    isoDate: '2026-09-09',
    readTime: 4,
    sections: [
      {
        paragraphs: [
          'The most common question we hear is: can this be taken in or let out? The answer depends on the garment, not on the alteration. Some pieces have enough seam allowance to let out several centimetres; others have next to none. The fabric and construction matter just as much as the measurement difference.',
        ],
      },
      {
        heading: 'Taking in',
        paragraphs: [
          'Taking a garment in — making it smaller — is usually straightforward. As long as there is enough fabric at the seam to stitch a new seam line and trim cleanly, the work is achievable. The limiting factor is the seam itself: if the seam is too close to the edge, taking in further will weaken the structure.',
          'On shirts and blouses, taking in the side seams also moves the armhole forward. If the shirt is being taken in significantly, the armhole may need to be adjusted separately to avoid restricting movement.',
        ],
      },
      {
        heading: 'Letting out',
        paragraphs: [
          'Letting out depends entirely on the seam allowance — the extra fabric folded inside the seam. Some garments are made with generous allowances (older tailored pieces in particular); others, especially fast-fashion garments, have very little. If there is not enough fabric inside the seam, the alteration cannot be made.',
          'You can check the seam allowance yourself by turning the garment inside out and feeling how much fabric is folded inside a seam. If you can pinch a centimetre or more, there is usually enough to work with.',
        ],
      },
      {
        heading: 'Fabrics that complicate things',
        paragraphs: [
          'Some fabrics show needle marks after old seams are opened. Velvet, leather, taffeta and tightly woven wool are common examples. If a seam line is moved on these materials, the original stitch holes may remain visible. We will tell you before we start if the fabric is likely to show the work.',
          'Patterned fabrics — stripes, checks and prints — also need careful handling when seams are moved, since the pattern may no longer match at the seam line after adjustment.',
        ],
      },
      {
        heading: 'What to bring in',
        bullets: [
          'The garment itself — alterations cannot be quoted from a photo.',
          'The shoes and undergarments you plan to wear, especially for hems.',
          'Any measurements or notes if a tailor elsewhere has seen the piece.',
          'An honest expectation: if a garment needs to be let out beyond its seam allowance, we will say so rather than attempt a repair that will not hold.',
        ],
      },
    ],
  },
  {
    slug: 'machine-embroidery-digitising-explained',
    title: 'Machine embroidery: how digitising works',
    metaTitle: 'How Embroidery Digitising Works | Your Seamstress and Embroidery PEI',
    metaDescription:
      'Digitising converts a logo or design into stitch instructions a machine can follow. Here is what happens, why it matters and what makes a file good quality.',
    excerpt:
      'A logo does not go straight from a file to a machine. It has to be redrawn as stitch instructions first — that process is called digitising.',
    category: 'Embroidery',
    tags: ['Embroidery', 'Digitising', 'Logos'],
    publishDate: 'August 19, 2026',
    isoDate: '2026-08-19',
    readTime: 4,
    sections: [
      {
        paragraphs: [
          'People often assume that sending a logo file is enough to run an embroidery job. In practice, there is a step between the artwork and the machine: digitising. It is the process of converting a visual design into a set of stitch instructions — specifying which direction the thread runs, how long each stitch is, what order the elements are stitched in, and where the machine should trim and jump.',
        ],
      },
      {
        heading: 'What digitising actually does',
        paragraphs: [
          'A digitised embroidery file (usually a .DST, .PES or similar format) is not an image. It is a sequence of commands: move to this point, stitch, move to this point, stitch, trim. The machine reads these commands and executes them mechanically.',
          'The quality of the digitising determines how the finished design looks. Poor digitising causes thread breaks, pulled fabric, design registration errors and uneven coverage. Good digitising accounts for the stitch direction, the density of fill areas, the order of elements, and the behaviour of the specific fabric the design will be stitched on.',
        ],
      },
      {
        heading: 'Why you cannot just scan a logo',
        paragraphs: [
          'A scanned or vector logo contains colour regions and outlines. Digitising software can auto-trace these regions into stitches, but the result is usually poor. Auto-digitising does not understand fabric pull, stitch direction or how to build up a fill that lies flat — it just converts pixels to stitches mechanically.',
          'Professional digitising is done manually. A person redraws the design stitch by stitch, making decisions at every stage about how the thread should run and in what order. This takes more time, but the result stitches correctly and looks clean.',
        ],
      },
      {
        heading: 'What makes a good digitising file',
        bullets: [
          'Correct stitch density: not so loose that gaps show, not so tight that the fabric distorts.',
          'Sensible stitch direction: following the shape of each element rather than filling everything in one direction.',
          'Proper underlay: a foundation layer of stitches that stabilises the fabric before the top layer is applied.',
          'Correct stitch order: elements that need to sit underneath stitched first, so later elements do not need to jump back.',
          'Appropriate pull compensation: stitch counts adjusted to account for the natural pull of the fabric during stitching.',
        ],
      },
      {
        heading: 'What we need from you',
        paragraphs: [
          'The clearest possible version of your artwork. A vector file (SVG, AI, EPS) is ideal. A high-resolution PNG works if the design is clean. Low-resolution or blurry logos cannot be digitised accurately because the edges are unclear.',
          'Tell us the stitch-out size (the actual dimensions on the garment) and the fabric the design will be stitched on. The same design may need different digitising settings for a polo shirt versus a heavyweight fleece.',
        ],
      },
    ],
  },
  {
    slug: 'caring-for-wool-and-tailored-pieces',
    title: 'Caring for wool and tailored pieces',
    metaTitle: 'How to Care for Wool and Tailored Pieces | Your Seamstress and Embroidery PEI',
    metaDescription:
      'Brushing, airing, pressing and storing wool correctly keeps tailored garments looking good for years. What to do and what to avoid.',
    excerpt:
      'Wool is more durable than most people expect — but it needs different care than cotton or synthetic fabrics. Here is the routine that makes it last.',
    category: 'Care',
    tags: ['Wool', 'Care', 'Tailoring'],
    publishDate: 'August 5, 2026',
    isoDate: '2026-08-05',
    readTime: 3,
    sections: [
      {
        paragraphs: [
          'Tailored wool garments are some of the most durable pieces in a wardrobe when they are cared for properly. Wool has a natural resilience — it sheds wrinkles when hung overnight, resists moisture to a point, and holds its shape over time. The main things that damage it are heat, vigorous washing and compression.',
        ],
      },
      {
        heading: 'After wearing',
        paragraphs: [
          'After wearing a wool jacket or trouser, hang it on a shaped hanger — not a wire hanger — and allow it to air overnight before returning it to the wardrobe. This releases moisture and lets the fibres recover. Wool is naturally odour-resistant, so a jacket that has been worn once rarely needs washing; airing is usually enough.',
          'Use a soft-bristled clothes brush to remove surface lint and dust before hanging. Brush in the direction of the nap — typically from shoulder to hem — to lift debris without abrading the fibres.',
        ],
      },
      {
        heading: 'Pressing',
        paragraphs: [
          'Press wool with a damp pressing cloth between the iron and the fabric. Direct iron contact can flatten the nap and leave a shine that is difficult to remove. Use a medium heat setting and press lightly, lifting the iron rather than dragging it.',
          'For trouser creases, use a tailor\'s ham or a tightly rolled towel inside the leg to support the shape while you press. Steaming is gentler than dry pressing and often enough to remove light creases.',
        ],
      },
      {
        heading: 'Washing',
        paragraphs: [
          'Most tailored wool pieces are dry-clean only, particularly fully canvassed jackets where the internal structure is not designed to get wet. Check the label before attempting to wash anything.',
          'Some wool knitwear and lighter wool pieces can be hand washed in cool water with a detergent designed for wool. Do not wring — press the water out gently and lay the piece flat on a clean towel to dry in shape.',
        ],
      },
      {
        heading: 'Storage',
        bullets: [
          'Store tailored jackets on wide, shaped hangers to maintain the shoulder structure.',
          'Fold trousers along the crease and hang them from the cuff over a trouser bar.',
          'Use cedar blocks or lavender sachets to deter moths; replace them annually.',
          'Store seasonal pieces in breathable cotton garment bags, not plastic.',
          'Never compress wool garments — compression flattens the fibres and creates creases that are difficult to remove.',
        ],
      },
    ],
  },
  {
    slug: 'custom-embroidery-for-workwear-what-to-know',
    title: 'Custom embroidery for workwear: what to know',
    metaTitle: 'Custom Embroidery for Workwear | Your Seamstress and Embroidery PEI',
    metaDescription:
      'File formats, minimum order quantities, turnaround times and placement: everything you need before ordering embroidered workwear for your team.',
    excerpt:
      'Ordering embroidered uniforms for the first time involves a few steps that are not obvious. This covers everything from artwork to delivery.',
    category: 'Embroidery',
    tags: ['Embroidery', 'Workwear', 'Uniforms', 'Logos'],
    publishDate: 'July 22, 2026',
    isoDate: '2026-07-22',
    readTime: 5,
    sections: [
      {
        paragraphs: [
          'Custom embroidery for a business or organisation involves a few steps that are worth understanding before you place an order. Getting the artwork, placement and quantities right at the start saves time and avoids reprints.',
        ],
      },
      {
        heading: 'Artwork',
        paragraphs: [
          'The ideal artwork format is a vector file: SVG, AI or EPS. These formats define shapes mathematically rather than as pixels, so they can be scaled to any size without losing quality. If you only have a raster file (PNG, JPEG), it needs to be high resolution — at least 300 dpi at the intended print size.',
          'Simple logos with clean outlines digitise better than complex artwork with fine gradients, thin strokes or small text. If your logo has elements under 4mm in height, some detail may need to be simplified to stitch cleanly. We will flag this during digitising and suggest adjustments before the job runs.',
        ],
      },
      {
        heading: 'Placement and sizing',
        paragraphs: [
          'The most common placement is left chest: centred over the heart, 8–10cm wide. This suits most logos and reads well on polos, dress shirts and jackets. For hats, the front panel is standard and the design is typically 6–7cm wide.',
          'Right chest, centre chest and sleeve placements are all possible. If you want embroidery in multiple locations, each placement is digitised and priced separately.',
        ],
      },
      {
        heading: 'Thread colours and matching',
        paragraphs: [
          'Thread colours are matched to Pantone or brand colour references where possible. We carry a wide range of thread colours, but thread is not ink — an exact match is not always achievable. For first-time orders or brand-sensitive work, we recommend approving a sample before a full run.',
          'Most logos work well in three to six thread colours. More colours are possible, but each additional colour adds time and cost.',
        ],
      },
      {
        heading: 'Quantities and turnaround',
        paragraphs: [
          'There is no minimum order. We embroider single pieces as often as we do bulk orders. Pricing reflects the number of stitches in the design rather than a per-piece rate, so the cost per piece does not change dramatically with quantity.',
          'Standard turnaround is one to two weeks from artwork approval. Rush orders may be possible depending on the schedule — ask when you book.',
        ],
      },
      {
        heading: 'What to bring or send',
        bullets: [
          'Your logo file in the best quality format you have.',
          'The garments, if you are supplying them (or tell us the brand, model and quantity if we are sourcing them).',
          'Pantone or hex colour references for thread matching.',
          'Your preferred placement and size, or ask us to suggest a placement.',
          'Your event or delivery date so we can confirm the timeline.',
        ],
      },
    ],
  },
];

/** getPostBySlug. */
export function getPostBySlug(slug: string): PostEntry | undefined {
  return POSTS.find((r) => r.slug === slug);
}

/**
 * getRelatedPosts.
 * @param currentSlug - The current slug parameter.
 * @param count - The count parameter.
 */
export function getRelatedPosts(currentSlug: string, count = 3): PostEntry[] {
  const index = POSTS.findIndex((r) => r.slug === currentSlug);
  if (index === -1) return POSTS.slice(0, count);
  const next: PostEntry[] = [];
  for (let i = 1; i <= count; i++) {
    next.push(POSTS[(index + i) % POSTS.length]);
  }
  return next;
}
