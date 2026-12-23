/**
 * Configuration for Batyrzhan's character appearance.
 * Replace `facePhotoUrl` with a local asset path (e.g. '/assets/batyrzhan_face.jpg')
 * and adjust colors/proportions when real reference photos are supplied.
 */
export interface CharacterAppearanceConfig {
  fullNameKk: string;
  fullNameRu: string;
  fullNameEn: string;
  company: string;
  university: string;
  roleKk: string;
  roleRu: string;
  facePhotoUrl: string | null;
  skinToneHex: number;
  hairHex: number;
  helmetHex: number;
  jacketPrimaryHex: number;
  jacketSecondaryHex: number;
  reflectiveStripeHex: number;
  trouserHex: number;
  bootHex: number;
  gloveHex: number;
  heightMeters: number;
}

export const BATYRZHAN_CONFIG: CharacterAppearanceConfig = {
  fullNameKk: 'Тұрсынтай Батыржан',
  fullNameRu: 'Турсынтай Батыржан',
  fullNameEn: 'Tursyntai Batyrzhan',
  company: 'Kumkol Service',
  university: 'Korkyt Ata Kyzylorda University',
  roleKk: 'Өнеркәсіптік электрик (15 күндік вахта)',
  roleRu: 'Промышленный электрик (15-дневная вахта)',
  facePhotoUrl: null,
  skinToneHex: 0xd4a17a,
  hairHex: 0x1b1918,
  helmetHex: 0xf59e0b, // Industrial safety yellow/amber hard hat
  jacketPrimaryHex: 0x1f3a52, // Industrial navy-slate workwear
  jacketSecondaryHex: 0x2a4d69,
  reflectiveStripeHex: 0xe7f542, // High-vis lime/silver reflective bands
  trouserHex: 0x1c2530,
  bootHex: 0x1b1817,
  gloveHex: 0xc26d27, // Dielectric / leather work gloves
  heightMeters: 1.78,
};
