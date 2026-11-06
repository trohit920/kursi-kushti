/**
 * Display names of every fighter's signature moves, in one table. Each name is a gentle joke about a
 * public political habit (rallies, sit-ins, slideshows, press conferences), never about a person.
 */

/** Names of one fighter's two finishers, special and super, in that order. */
export type MoveNameSet = readonly [string, string, string, string];

/** Move names by fighter id. */
export const MOVE_NAMES: Readonly<Record<string, MoveNameSet>> = {
  mody: ['Monthly Monologue', 'Scheme Rebrand', 'Rally Wave', 'Mega Rally'],
  shaw: ['Booth Committee', 'Strategy Whiteboard', 'Van Convoy', 'Master Plan'],
  rahool: ['Yatra Stomp', 'Surprise Press Meet', 'Mile Marker', 'Grand Yatra'],
  khargosh: ['Gavel Tap', 'Agenda Item', 'Bloc Meeting', 'Floor Speech'],
  akhil: ['Cap Toss', 'Alliance Handshake', 'Seat Sharing Talks', 'Grand Alliance'],
  kejri: ['Muffler Whip', 'Sit-In Slam', 'Press Briefing', 'Pledge Blitz'],
  cockroach: ['Meme Barrage', 'Cleanup Drive', 'Couch Nap', 'Viral Swarm'],
  tez: ['Cover Drive', 'Stole Swirl', 'Jobs Fair Rush', 'Century Rally'],
  palti: ['About Face', 'Coalition Shuffle', 'Chair Swap', 'Grand Realignment'],
  maya: ['Prepared Statement', 'Podium Slam', 'Public Meeting', 'Statement Blitz'],
  cyber: ['Slideshow Slam', 'Laptop Lunge', 'Tech Park Blueprint', 'Vision Deck'],
  autobhau: ['Field Visit', 'Ribbon Snip', 'Site Inspection', 'Inauguration Spree'],
  camera: ['Telephoto Jab', 'Tripod Swing', 'Photo Exhibition', 'Coffee Table Book'],
  anna: ['Morning Walk', 'Scarf Swing', 'Walkout Wave', 'Model Showcase'],
};
