/**
 * Frame cues shared by the picture and the music: when each line of type lands, and the sound hits.
 * Type cues follow the English read; the Hindi read is close enough that the same cues hold.
 */

/** Frame each on-screen line appears, per shot id with more than one line. */
export const LINE_CUES: Record<string, number[]> = {
  's03-talk': [186, 222, 262],
  's04-three': [489, 540, 585],
  's10-more': [2052, 2112, 2166],
};

/** Big drum hits, in frames. */
export const BOOM_FRAMES = [90, 660, 1980, 2040, 2580];
/** The super windup in Fight 3: music drops out between these frames. */
export const DROP_FROM = 1920;
export const DROP_UNTIL = 1980;
/** Music enters at 0:26. */
export const MUSIC_ENTERS = 780;
/** Murmur under shot 3, cut hard at its end. */
export const MURMUR_FROM = 180;
export const MURMUR_UNTIL = 420;
