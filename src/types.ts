export type PainStatus = 'ongoing' | 'resolved';

export type MedicationEffect = 'yes' | 'partial' | 'no';

export interface MedicationEntry {
  name: string;
  takenAt?: string;
  reliefMinutes?: number;
  effective?: MedicationEffect;
}

export interface PainRecord {
  id: string;
  painType: string;
  status: PainStatus;
  startTime: string; // ISO string
  endTime?: string; // ISO string
  durationMinutes?: number;
  intensity: number; // 1 - 10
  medications: MedicationEntry[];
  triggers: string[];
  note: string;
  createdAt: string;
  updatedAt: string;
  deleted?: boolean;
  isDemo?: boolean;
}

export type ThemeMode = 'eye-care' | 'dark' | 'light';

export interface UserSettings {
  theme: ThemeMode;
  customPainTypes: string[];
  customMedications: string[];
  customTriggers: string[];
  supabaseUrl: string;
  supabaseAnonKey: string;
  lastSyncedAt?: string;
}

export type PeriodMode = 'month' | 'quarter' | 'year';

export const DEFAULT_PAIN_TYPES = [
  '头痛',
  '偏头痛',
  '经期痛',
  '腰痛',
  '腿痛',
  '运动后疼痛',
  '颈肩痛',
  '其他疼痛',
];

export const DEFAULT_MEDICATIONS = [
  '布洛芬',
  '对乙酰氨基酚',
  '散利痛',
  '萘普生',
  '热敷 / 暖宝宝',
  '外用贴膏',
];

export const DEFAULT_TRIGGERS = [
  '久坐工作',
  '熬夜 / 缺觉',
  '经期前后',
  '锻炼后',
  '用眼过度',
  '吹风 / 着凉',
  '压力大 / 紧张',
  '空腹 / 没按时吃',
];

export const PAIN_TYPE_COLORS: Record<string, string> = {
  头痛: '#c26d5a',
  偏头痛: '#b85346',
  经期痛: '#b86b8a',
  腰痛: '#c48a47',
  腿痛: '#5a8275',
  运动后疼痛: '#5b7da6',
  颈肩痛: '#856ca6',
  其他疼痛: '#7b827d',
};

export function getPainTypeColor(type: string): string {
  if (PAIN_TYPE_COLORS[type]) return PAIN_TYPE_COLORS[type];
  const palette = ['#4f7a68', '#9e6b52', '#64769c', '#996c85', '#7f844e', '#5d838a'];
  let hash = 0;
  for (let i = 0; i < type.length; i += 1) {
    hash = (hash * 31 + type.charCodeAt(i)) % palette.length;
  }
  return palette[Math.abs(hash) % palette.length];
}

export function getIntensityLabel(level: number): { label: string; desc: string; levelClass: string } {
  if (level <= 3) {
    return { label: '轻度', desc: '有痛感，基本不影响日常做事', levelClass: 'mild' };
  }
  if (level <= 6) {
    return { label: '中度', desc: '明显不舒服，影响专注和效率', levelClass: 'moderate' };
  }
  if (level <= 8) {
    return { label: '重度', desc: '很难集中精力，通常需要休息或吃药', levelClass: 'severe' };
  }
  return { label: '极重', desc: '痛感剧烈，几乎无法正常活动', levelClass: 'extreme' };
}
