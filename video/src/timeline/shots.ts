/**
 * The 90-second shot list from SCRIPT.md as data, shared by both language versions.
 * Each shot has its frame range, on-screen text and voiceover per language, and the logo it shows.
 * Scenes, voiceover builds and tests all read from here, so timing lives in one place.
 */

export type Lang = 'en' | 'hi';

/** Text per language. */
export type PerLang<T> = Record<Lang, T>;

/** Which full-size logo moment a shot carries, if any. */
export type LogoMoment = 'slam' | 'return' | 'flash' | 'final';

export interface Shot {
  /** Short id, also the voiceover file name. */
  id: string;
  /** First frame, inclusive. */
  start: number;
  /** Last frame, exclusive. */
  end: number;
  /** Lines of on-screen type, shown in order. */
  text: PerLang<string[]>;
  /** Voiceover line, or empty for none. */
  vo: PerLang<string>;
  /** Frames after the shot start before the voiceover begins; negative starts it under the previous shot. */
  voDelay: number;
  /** Full-size logo appearance at the shot start. */
  logo: LogoMoment | null;
}

export const FPS = 30;
export const TOTAL_FRAMES = 2700;
/** The corner logo shows from 0:06 to the final card. */
export const CORNER_LOGO_FROM = 180;
export const CORNER_LOGO_UNTIL = 2580;
/** Minimum silence after a voiceover line before its shot ends, in seconds. */
export const VO_SPARE_SEC = 0.3;

export const TAGLINE: PerLang<string> = {
  en: 'The only campaign you can actually win.',
  hi: 'इकलौता चुनाव, जो आप सच में जीत सकते हैं।',
};

export const DISCLAIMER_EN =
  'Parody for fun. Caricatures of public figures. Events are fictional, and no person or party has endorsed this game.';

export const DISCLAIMER: PerLang<string> = {
  en: DISCLAIMER_EN,
  hi: 'मज़े के लिए पैरोडी। सार्वजनिक हस्तियों के कैरिकेचर। घटनाएँ काल्पनिक हैं, और किसी व्यक्ति या दल ने इस गेम का समर्थन नहीं किया है।',
};

export const CALL_TO_ACTION: PerLang<string> = {
  en: 'Play free in your browser.',
  hi: 'ब्राउज़र में मुफ़्त खेलें।',
};

export const SHOTS: Shot[] = [
  {id: 's01-podium', start: 0, end: 90, text: {en: [], hi: []}, vo: {en: '', hi: ''}, voDelay: 0, logo: null},
  {
    id: 's02-logo',
    start: 90,
    end: 180,
    text: {en: [], hi: []},
    vo: {en: 'Kursi Kushti.', hi: 'कुर्सी कुश्ती।'},
    voDelay: 12,
    logo: 'slam',
  },
  {
    id: 's03-talk',
    start: 180,
    end: 420,
    text: {en: ['Every day.', 'Every channel.', 'Every debate.'], hi: ['हर दिन।', 'हर चैनल।', 'हर बहस।']},
    vo: {
      en: 'Every day. Every channel. Every debate. Everyone talking. Nobody winning.',
      hi: 'हर दिन। हर चैनल। हर बहस। सब बोल रहे हैं। जीत कोई नहीं रहा।',
    },
    voDelay: 6,
    logo: null,
  },
  {
    id: 's04-three',
    start: 420,
    end: 660,
    text: {
      en: ['A fighting game.', 'A satire.', 'A night out with friends.'],
      hi: ['एक फ़ाइटिंग गेम।', 'एक व्यंग्य।', 'दोस्तों के साथ एक शाम।'],
    },
    vo: {
      en: 'So we built three things. A fighting game. A satire. And a night out with your friends.',
      hi: 'तो हमने तीन चीज़ें बनाईं। एक फ़ाइटिंग गेम। एक व्यंग्य। और दोस्तों के साथ एक शाम।',
    },
    voDelay: 6,
    logo: null,
  },
  {
    id: 's05-one-game',
    start: 660,
    end: 780,
    text: {en: [], hi: []},
    vo: {en: "Actually, it's one game.", hi: 'असल में, ये एक ही गेम है।'},
    voDelay: 15,
    logo: 'return',
  },
  {
    id: 's06-roster',
    start: 780,
    end: 960,
    text: {en: ['14 contenders.'], hi: ['14 दावेदार।']},
    vo: {
      en: "Fourteen contenders. Each one sure they're the people's choice.",
      hi: 'चौदह दावेदार। सबको यक़ीन है, जनता उन्हीं के साथ है।',
    },
    voDelay: 6,
    logo: null,
  },
  {
    id: 's07-classic',
    start: 960,
    end: 1320,
    text: {en: ['CLASSIC'], hi: ['क्लासिक']},
    vo: {
      en: 'Classic. Best of three. Loudest podium wins.',
      hi: 'क्लासिक। तीन में से दो। जिसका मंच सबसे ऊँचा, वही जीता।',
    },
    voDelay: 9,
    logo: null,
  },
  {
    id: 's08-tlc',
    start: 1320,
    end: 1680,
    text: {en: ['TLC'], hi: ['TLC']},
    vo: {
      en: 'T. L. C. Tables, ladders, chairs. Standard session procedure.',
      hi: 'टी एल सी। टेबल, सीढ़ी, कुर्सी। सदन का रोज़ का काम।',
    },
    voDelay: 9,
    logo: null,
  },
  {
    id: 's09-nomans',
    start: 1680,
    end: 2040,
    text: {en: ['NO MAN STANDING'], hi: ['नो मैन स्टैंडिंग']},
    vo: {
      en: "No Man Standing. The floor shrinks. Nobody's seat is safe.",
      hi: 'नो मैन स्टैंडिंग। ज़मीन सिकुड़ती है। किसी की कुर्सी पक्की नहीं।',
    },
    voDelay: 9,
    logo: null,
  },
  {
    id: 's10-more',
    start: 2040,
    end: 2220,
    text: {
      en: ['RALLY RUMBLE', 'LAST MAN STANDING', 'TOURNAMENT'],
      hi: ['रैली रंबल', 'लास्ट मैन स्टैंडिंग', 'टूर्नामेंट'],
    },
    vo: {
      en: 'Plus Rally Rumble. Last Man Standing. And a full Tournament.',
      hi: 'साथ में रैली रंबल। लास्ट मैन स्टैंडिंग। और पूरा टूर्नामेंट।',
    },
    voDelay: 12,
    logo: 'flash',
  },
  {
    id: 's11-devices',
    start: 2220,
    end: 2400,
    text: {
      en: ['Laptop. Phone. Two players, one screen.'],
      hi: ['लैपटॉप। फ़ोन। दो खिलाड़ी, एक स्क्रीन।'],
    },
    vo: {
      en: 'On your laptop. On your phone. Two of you, one screen.',
      hi: 'लैपटॉप पर। फ़ोन पर। दो लोग, एक स्क्रीन।',
    },
    voDelay: 6,
    logo: null,
  },
  {
    id: 's12-six',
    start: 2400,
    end: 2580,
    text: {en: [], hi: []},
    vo: {en: 'Six leaders. One ring.', hi: 'छह नेता। एक अखाड़ा।'},
    voDelay: 30,
    logo: null,
  },
  {
    id: 's13-final',
    start: 2580,
    end: 2700,
    text: {
      en: [TAGLINE.en, CALL_TO_ACTION.en, DISCLAIMER.en],
      hi: [TAGLINE.hi, CALL_TO_ACTION.hi, DISCLAIMER.hi, DISCLAIMER_EN],
    },
    vo: {en: `Kursi Kushti. ${TAGLINE.en}`, hi: `कुर्सी कुश्ती। ${TAGLINE.hi}`},
    // Starts 1 s early, over the end of the six-leaders shot, so the name lands as the logo appears.
    voDelay: -30,
    logo: 'final',
  },
];

/** The shot playing at a frame. */
export function shotAt(frame: number): Shot {
  const found = SHOTS.find((shot) => frame >= shot.start && frame < shot.end);
  if (found === undefined) throw new RangeError(`No shot at frame ${frame}`);
  return found;
}
