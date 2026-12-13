export const QUICK_REACTION_EMOJIS = ['❤️', '😂', '😮', '😢', '👏', '🔥', '🚀', '👍'] as const;

export interface EmojiCategory {
  id: string;
  label: string;
  emojis: string[];
}

export const EMOJI_CATEGORIES: EmojiCategory[] = [
  {
    id: 'smileys',
    label: 'Smileys',
    emojis: [
      '😀', '😄', '😁', '😂', '🤣', '😊', '😇', '🙂',
      '😉', '😍', '🥰', '😘', '😋', '😜', '🤪', '🤩',
      '🥳', '😎', '🤓', '🧐', '🤔', '🤫', '🤭', '😮',
      '😲', '🥺', '😢', '😭', '😤', '🤯', '😴', '🫠',
    ],
  },
  {
    id: 'gestures',
    label: 'Gestures',
    emojis: [
      '👍', '👎', '👏', '🙌', '🫶', '🤝', '🙏', '✌️',
      '🤞', '🤟', '🤘', '👌', '🤌', '👋', '💪', '🫡',
      '❤️', '💜', '🧡', '💛', '💚', '💙', '🖤', '🤍',
    ],
  },
  {
    id: 'space',
    label: 'Orbit',
    emojis: [
      '🪐', '🚀', '✨', '🌟', '💫', '🌙', '☀️', '☄️',
      '🛸', '🌌', '🔭', '⚡', '🔥', '💥', '🌈', '🌊',
      '🎧', '🎵', '📸', '🎨', '💻', '📚', '☕', '🍕',
    ],
  },
  {
    id: 'celebrate',
    label: 'Celebrate',
    emojis: [
      '🎉', '🎊', '🥳', '🏆', '🥇', '🎯', '💯', '✅',
      '💎', '👑', '🎁', '🎈', '🫶', '💐', '🥂', '🍿',
    ],
  },
];

export type StickerCategory = 'Cosmic' | 'Reactions' | 'Celebrations' | 'Moods';

export interface OrbitStickerItem {
  id: string;
  label: string;
  category: StickerCategory;
  accent: string;
  bg: string;
  tagline: string;
}

export const STICKER_CATEGORIES: StickerCategory[] = [
  'Cosmic',
  'Reactions',
  'Celebrations',
  'Moods',
];

export const ORBIT_STICKERS: OrbitStickerItem[] = [
  { id: 'cosmic_launch', label: 'Liftoff!', category: 'Cosmic', accent: '#7251C7', bg: '#EEE8FC', tagline: '3... 2... 1... GO!' },
  { id: 'cosmic_planet', label: 'In Orbit', category: 'Cosmic', accent: '#5E3FB0', bg: '#E6DDFB', tagline: 'IN YOUR ORBIT' },
  { id: 'cosmic_star', label: 'Supernova', category: 'Cosmic', accent: '#E07A2E', bg: '#FFF3E6', tagline: 'PURE BRILLIANCE' },
  { id: 'cosmic_ufo', label: 'Beam Me Up', category: 'Cosmic', accent: '#0F9D8A', bg: '#E3FAF5', tagline: 'OUT OF THIS WORLD' },

  { id: 'react_love', label: 'Big Heart', category: 'Reactions', accent: '#E13D6C', bg: '#FFE8F0', tagline: 'SO MUCH LOVE' },
  { id: 'react_lol', label: 'Crying Laugh', category: 'Reactions', accent: '#D97706', bg: '#FEF3C7', tagline: 'HAHAHA!' },
  { id: 'react_fire', label: 'On Fire', category: 'Reactions', accent: '#EA580C', bg: '#FFEDD5', tagline: 'THAT IS FIRE' },
  { id: 'react_100', label: 'Hundred', category: 'Reactions', accent: '#7251C7', bg: '#EEE8FC', tagline: 'NO DOUBT' },

  { id: 'cel_party', label: 'Party Pop', category: 'Celebrations', accent: '#8B5CF6', bg: '#F3E8FF', tagline: 'CELEBRATE!' },
  { id: 'cel_trophy', label: 'Champion', category: 'Celebrations', accent: '#CA8A04', bg: '#FEF9C3', tagline: 'BIG WIN!' },
  { id: 'cel_sparkles', label: 'Magic', category: 'Celebrations', accent: '#6D28D9', bg: '#EDE9FE', tagline: 'VIBE CHECK ✓' },
  { id: 'cel_clap', label: 'Applause', category: 'Celebrations', accent: '#059669', bg: '#D1FAE5', tagline: 'WELL DONE' },

  { id: 'mood_coffee', label: 'Coffee Time', category: 'Moods', accent: '#92400E', bg: '#FEF3C7', tagline: 'FUELING UP' },
  { id: 'mood_chill', label: 'Night Chill', category: 'Moods', accent: '#3B82F6', bg: '#DBEAFE', tagline: 'CHILL MODE' },
  { id: 'mood_focus', label: 'Deep Focus', category: 'Moods', accent: '#4F46E5', bg: '#E0E7FF', tagline: 'IN THE ZONE' },
  { id: 'mood_wave', label: 'Hey There', category: 'Moods', accent: '#EC4899', bg: '#FCE7F3', tagline: 'HEY ORBITER!' },
];

export type GifCategory = 'Reactions' | 'Hype' | 'Vibes' | 'Memes';

export interface OrbitGifItem {
  id: string;
  title: string;
  category: GifCategory;
  keywords: string[];
  gradient: string;
  emoji: string;
  topText: string;
  bottomText: string;
  animation: 'bounce' | 'pulse' | 'float' | 'wiggle';
}

export const GIF_CATEGORIES: GifCategory[] = ['Reactions', 'Hype', 'Vibes', 'Memes'];

export const ORBIT_GIFS: OrbitGifItem[] = [
  {
    id: 'gif_mind_blown',
    title: 'Mind Blown',
    category: 'Reactions',
    keywords: ['wow', 'amazing', 'shocked', 'mind', 'blown'],
    gradient: 'from-[#7251C7] via-[#9D50BB] to-[#E13D6C]',
    emoji: '🤯',
    topText: 'WAIT WHAT?!',
    bottomText: 'MIND = BLOWN',
    animation: 'pulse',
  },
  {
    id: 'gif_applause',
    title: 'Standing Ovation',
    category: 'Reactions',
    keywords: ['clap', 'bravo', 'nice', 'respect', 'gg'],
    gradient: 'from-[#0F9D8A] via-[#2563EB] to-[#7251C7]',
    emoji: '👏',
    topText: 'ROUND OF APPLAUSE',
    bottomText: 'LEGENDARY MOVE',
    animation: 'bounce',
  },
  {
    id: 'gif_laughing',
    title: 'Too Funny',
    category: 'Reactions',
    keywords: ['lol', 'funny', 'haha', 'laugh', 'meme'],
    gradient: 'from-[#F59E0B] via-[#EA580C] to-[#E11D48]',
    emoji: '🤣',
    topText: 'I CANNOT BREATHE',
    bottomText: 'SEND HELP LOL',
    animation: 'wiggle',
  },
  {
    id: 'gif_lets_go',
    title: 'Rocket Launch',
    category: 'Hype',
    keywords: ['rocket', 'launch', 'hype', 'ship', 'go'],
    gradient: 'from-[#17151D] via-[#5E3FB0] to-[#9333EA]',
    emoji: '🚀',
    topText: 'ALL SYSTEMS GO',
    bottomText: 'LET’S GOOOOO!',
    animation: 'float',
  },
  {
    id: 'gif_party_time',
    title: 'Celebration Mode',
    category: 'Hype',
    keywords: ['party', 'celebrate', 'win', 'confetti', 'yay'],
    gradient: 'from-[#EC4899] via-[#8B5CF6] to-[#3B82F6]',
    emoji: '🥳',
    topText: 'BIG CELEBRATION',
    bottomText: 'WE DID IT!',
    animation: 'bounce',
  },
  {
    id: 'gif_on_fire',
    title: 'Unstoppable',
    category: 'Hype',
    keywords: ['fire', 'hot', 'streak', 'goat'],
    gradient: 'from-[#DC2626] via-[#EA580C] to-[#F59E0B]',
    emoji: '🔥',
    topText: 'CERTIFIED HEAT',
    bottomText: 'UNSTOPPABLE',
    animation: 'pulse',
  },
  {
    id: 'gif_cosmic_vibe',
    title: 'Cosmic Vibes',
    category: 'Vibes',
    keywords: ['chill', 'space', 'orbit', 'night', 'galaxy'],
    gradient: 'from-[#1E1B4B] via-[#4338CA] to-[#7251C7]',
    emoji: '🪐',
    topText: 'GOOD VIBES ONLY',
    bottomText: 'ORBITING PEACEFULLY',
    animation: 'float',
  },
  {
    id: 'gif_coffee_fuel',
    title: 'Coffee First',
    category: 'Vibes',
    keywords: ['coffee', 'morning', 'work', 'tired', 'mood'],
    gradient: 'from-[#78350F] via-[#B45309] to-[#D97706]',
    emoji: '☕',
    topText: 'LOADING BRAIN...',
    bottomText: 'PLEASE INSERT COFFEE',
    animation: 'wiggle',
  },
  {
    id: 'gif_meme_ship_it',
    title: 'No Bugs Found',
    category: 'Memes',
    keywords: ['code', 'ship', 'meme', 'deploy', 'works'],
    gradient: 'from-[#065F46] via-[#059669] to-[#10B981]',
    emoji: '😎',
    topText: 'WORKED ON FIRST TRY',
    bottomText: 'SHIP IT RIGHT NOW',
    animation: 'bounce',
  },
  {
    id: 'gif_meme_plot_twist',
    title: 'Plot Twist',
    category: 'Memes',
    keywords: ['meme', 'twist', 'suspense', 'tea', 'drama'],
    gradient: 'from-[#312E81] via-[#7C3AED] to-[#DB2777]',
    emoji: '👀',
    topText: 'WAIT A MINUTE...',
    bottomText: 'PLOT TWIST INCOMING',
    animation: 'wiggle',
  },
  {
    id: 'gif_meme_focus',
    title: 'Locked In',
    category: 'Memes',
    keywords: ['focus', 'study', 'work', 'locked', 'serious'],
    gradient: 'from-[#0F172A] via-[#334155] to-[#6366F1]',
    emoji: '🧠',
    topText: 'DO NOT DISTURB',
    bottomText: '100% LOCKED IN',
    animation: 'pulse',
  },
  {
    id: 'gif_meme_approve',
    title: 'Approved!',
    category: 'Memes',
    keywords: ['yes', 'agree', 'approved', 'ok', 'valid'],
    gradient: 'from-[#4F46E5] via-[#7251C7] to-[#A855F7]',
    emoji: '💯',
    topText: 'OFFICIAL VERDICT:',
    bottomText: '100% APPROVED',
    animation: 'bounce',
  },
];

export function getStickerById(id?: string): OrbitStickerItem | undefined {
  if (!id) return undefined;
  return ORBIT_STICKERS.find((s) => s.id === id);
}

export function getGifById(id?: string): OrbitGifItem | undefined {
  if (!id) return undefined;
  return ORBIT_GIFS.find((g) => g.id === id);
}
