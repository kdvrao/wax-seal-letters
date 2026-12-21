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
  hero: { headline: string; intro: string };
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
  note: LetterNote;
}

export const content: Content = {
  hero: {
    headline: 'A letter you can hold, with a seal you can tap.',
    intro:
      'We make finished letters sealed with wax. Under the wax sits a small NFC chip. Tap a phone to the seal and a page opens.',
  },
  how: {
    title: 'How it works',
    steps: [
      { title: 'Your words', text: 'Send your note, or a link such as your wedding website.' },
      { title: 'Their address', text: 'Tell us who it goes to and where. For a wedding, send your guest list.' },
      { title: 'We make it', text: 'We put your note or link on the chip and seal it in wax.' },
      { title: 'We post it', text: 'It arrives at their door. They tap the seal and your page opens.' },
    ],
  },
  tap: {
    title: 'Tapping the seal',
    text: 'Holding a phone near the seal wakes the chip. The chip holds a web address, and the phone opens it.',
    demoLabel: 'Demonstration only. This is a simulated tap, not a real chip.',
    button: 'Tap the seal',
    reset: 'Try again',
    result: 'Your page opens here.',
  },
  opens: {
    title: 'What opens',
    text: 'It can be a page you already made. Or it can be a short note, shown as a letter you can turn over and look at from every side.',
    exampleLabel: 'Example letter. The words are invented for this demonstration.',
    hint: 'Drag to turn it. The arrow keys work too. Space turns it over.',
    flipButton: 'Turn it over',
    ariaLabel: 'Example letter, front and back. Use the arrow keys to turn it.',
  },
  uses: {
    title: 'Who sends them',
    items: [
      {
        id: 'weddings',
        title: 'Weddings',
        text: 'An invitation, a thank-you, or a note for the day itself. The tap can open the details a guest needs.',
      },
      {
        id: 'notes',
        title: 'Personal notes',
        text: 'A note to a friend, a parent or a partner. The seal stays shut until the reader opens it.',
      },
    ],
  },
  contact: {
    title: 'Get in touch',
    text: 'Ordering opens later. For now, email us your idea.',
    needsTitle: 'What we need from you',
    needs: [
      'Your note, or your link.',
      'Each recipient’s name and postal address.',
      'Any wish for the seal, like an initial.',
    ],
    emailLabel: 'Email us',
    instagramLabel: 'Instagram',
  },
  note: {
    greeting: 'Dear Mara,',
    body: 'I wanted to send you something you could keep. Thank you for the long walk home last spring, and for waiting while I found my keys. I still think about how hard we laughed on the bridge. Come for dinner on Friday. I will cook, and you can choose the music.',
    signoff: 'Love, Jo',
    addressee: 'For Mara',
    sealText: 'J',
  },
};
