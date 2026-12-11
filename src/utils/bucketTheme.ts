export interface BucketPastelTheme {
  name: string;
  hexNum: number;
  accentHex: string;
  softBg: string;
  iconBg: string;
  borderHex: string;
  textHex: string;
  barBg: string;
}

const BUCKET_THEMES: Record<string, BucketPastelTheme> = {
  'bucket-akademik': {
    name: 'Pastel Sky',
    hexNum: 0x93c5fd,
    accentHex: '#60A5FA',
    softBg: 'bg-[#EFF6FF]',
    iconBg: 'bg-[#DBEAFE] text-[#1D4ED8]',
    borderHex: 'border-[#BFDBFE]',
    textHex: 'text-[#1D4ED8]',
    barBg: 'bg-[#60A5FA]',
  },
  'bucket-dosen': {
    name: 'Pastel Lavender',
    hexNum: 0xc4b5fd,
    accentHex: '#A78BFA',
    softBg: 'bg-[#F5F3FF]',
    iconBg: 'bg-[#EDE9FE] text-[#6D28D9]',
    borderHex: 'border-[#DDD6FE]',
    textHex: 'text-[#6D28D9]',
    barBg: 'bg-[#A78BFA]',
  },
  'bucket-materi': {
    name: 'Pastel Mint',
    hexNum: 0x86efac,
    accentHex: '#34D399',
    softBg: 'bg-[#ECFDF5]',
    iconBg: 'bg-[#D1FAE5] text-[#047857]',
    borderHex: 'border-[#A7F3D0]',
    textHex: 'text-[#047857]',
    barBg: 'bg-[#34D399]',
  },
  'bucket-administrasi': {
    name: 'Pastel Peach',
    hexNum: 0xfdba74,
    accentHex: '#FB923C',
    softBg: 'bg-[#FFF7ED]',
    iconBg: 'bg-[#FFEDD5] text-[#C2410C]',
    borderHex: 'border-[#FED7AA]',
    textHex: 'text-[#C2410C]',
    barBg: 'bg-[#FB923C]',
  },
  'bucket-arsip': {
    name: 'Pastel Blush',
    hexNum: 0xf9a8d4,
    accentHex: '#F472B6',
    softBg: 'bg-[#FDF2F8]',
    iconBg: 'bg-[#FCE7F3] text-[#BE185D]',
    borderHex: 'border-[#FBCFE8]',
    textHex: 'text-[#BE185D]',
    barBg: 'bg-[#F472B6]',
  },
};

const FALLBACK_THEMES: BucketPastelTheme[] = Object.values(BUCKET_THEMES);

export function getBucketPastelTheme(bucketName: string, index = 0): BucketPastelTheme {
  const key = bucketName.toLowerCase();
  if (BUCKET_THEMES[key]) {
    return BUCKET_THEMES[key];
  }
  let hash = index;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  return FALLBACK_THEMES[hash % FALLBACK_THEMES.length];
}
