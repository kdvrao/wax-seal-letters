export interface Step { title: string; text: string }
export interface Use { id: 'weddings' | 'notes'; title: string; text: string }
export interface LetterNote {
  greeting: string;
  body: string;
  signoff: string;
  addressee: string;
  sealText: string;
}
export interface Content {
  meta: { description: string };
  hero: { eyebrow: string; headline: string; intro: string };
  cta: { start: string; more: string };
  how: { title: string; steps: readonly [Step, Step, Step, Step] };
  tap: { title: string; text: string; demoLabel: string; button: string; reset: string; result: string };
  opens: { title: string; text: string; exampleLabel: string; hint: string; flipButton: string; ariaLabel: string };
  uses: { title: string; items: readonly [Use, Use] };
  contact: {
    title: string;
    text: string;
    needsTitle: string;
    needs: readonly [string, string, string];
    emailLabel: string;
    instagramLabel: string;
  };
  footer: {
    line: string;
    pageTitle: string;
    links: readonly [string, string, string, string];
    ctaTitle: string;
    ctaText: string;
    contactTitle: string;
  };
  note: LetterNote;
}

export const content: Content = {
  meta: {
    description:
      'A real letter, sealed in wax, that opens your note or wedding website when they tap the seal with a phone. Send us the words and the addresses. We make it and post it.',
  },
  hero: {
    eyebrow: 'Wax-sealed letters for weddings and personal notes',
    headline: 'A letter they’ll keep, with a seal that opens on their phone.',
    intro:
      'Texts get scrolled past. Letters get kept. Send us your words and their address. We seal it over a hidden chip, post it, and one tap opens your note or wedding website.',
  },
  cta: { start: 'Start your letter', more: 'See how it works' },
  how: {
    title: 'You send two things. We do the rest.',
    steps: [
      { title: 'Your words', text: 'Your note, or your wedding website link.' },
      { title: 'Their address', text: 'Who it’s for and where it goes. For a wedding, your guest list.' },
      { title: 'We make it', text: 'We set your note or link on the chip and seal it under wax.' },
      { title: 'We post it', text: 'It arrives at their door. They tap the seal and your page opens.' },
    ],
  },
  tap: {
    title: 'One tap opens your page',
    text: 'Hold a phone to the seal. No app needed.',
    demoLabel: 'A simulated tap, for demonstration.',
    button: 'Tap the seal',
    reset: 'Try again',
    result: 'Your page opens here.',
  },
  opens: {
    title: 'Your page, or a letter they can turn',
    text: 'A page you already have, like your wedding website, or a short note that opens as a letter they can turn over.',
    exampleLabel: 'An example letter, with invented words.',
    hint: 'Drag or use the arrow keys to turn it.',
    flipButton: 'Turn it over',
    ariaLabel: 'Example letter, front and back. Use the arrow keys to turn it.',
  },
  uses: {
    title: 'For your wedding, or one person',
    items: [
      {
        id: 'weddings',
        title: 'Weddings',
        text: 'Invitations guests can hold and keep. A tap on the seal opens your wedding website.',
      },
      {
        id: 'notes',
        title: 'Personal notes',
        text: 'For a friend, a parent or a partner. The seal stays whole while a tap opens your words.',
      },
    ],
  },
  contact: {
    title: 'Tell us about your letter',
    text: 'Email us your idea. We will reply with a price and a date.',
    needsTitle: 'What to send us',
    needs: [
      'Your note, or your link.',
      'Each recipient’s name and postal address.',
      'Any wish for the seal, like an initial.',
    ],
    emailLabel: 'Email us',
    instagramLabel: 'Instagram',
  },
  footer: {
    line: 'Real letters, sealed in wax, that open on a phone.',
    pageTitle: 'On this page',
    links: ['Weddings and notes', 'How it works', 'Try a tap', 'What to send us'],
    ctaTitle: 'Your letter starts with an email',
    ctaText: 'Tell us the words and where it goes. We reply with a price and a date.',
    contactTitle: 'Find us',
  },
  note: {
    greeting: 'Dear Mara,',
    body: 'I wanted to send you something you could keep. Thank you for the long walk home last spring, and for waiting while I found my keys. I still think about how hard we laughed on the bridge. Come for dinner on Friday. I will cook, and you can choose the music.',
    signoff: 'Love, Jo',
    addressee: 'For Mara',
    sealText: 'J',
  },
};
