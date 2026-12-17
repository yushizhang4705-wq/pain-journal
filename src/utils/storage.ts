import { PainRecord, UserSettings } from '../types';

const RECORDS_KEY = 'pain_journal_records_v1';
const SETTINGS_KEY = 'pain_journal_settings_v1';

export const DEFAULT_SETTINGS: UserSettings = {
  theme: 'eye-care',
  customPainTypes: [],
  customMedications: [],
  customTriggers: [],
  supabaseUrl: '',
  supabaseAnonKey: '',
};

export function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `rec_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function loadRecords(): PainRecord[] {
  try {
    const raw = localStorage.getItem(RECORDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as PainRecord[];
  } catch {
    return [];
  }
}

export function saveRecords(records: PainRecord[]): void {
  localStorage.setItem(RECORDS_KEY, JSON.stringify(records));
}

export function loadSettings(): UserSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      customPainTypes: Array.isArray(parsed.customPainTypes) ? parsed.customPainTypes : [],
      customMedications: Array.isArray(parsed.customMedications) ? parsed.customMedications : [],
      customTriggers: Array.isArray(parsed.customTriggers) ? parsed.customTriggers : [],
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: UserSettings): void {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export function getActiveRecords(records: PainRecord[]): PainRecord[] {
  return records
    .filter((r) => !r.deleted)
    .sort((a, b) => new Date(b.startTime).getTime() - new Date(a.startTime).getTime());
}

export function mergeRecords(local: PainRecord[], incoming: PainRecord[]): PainRecord[] {
  const map = new Map<string, PainRecord>();
  for (const item of local) {
    map.set(item.id, item);
  }
  for (const item of incoming) {
    const existing = map.get(item.id);
    if (!existing) {
      map.set(item.id, item);
      continue;
    }
    const existingTime = new Date(existing.updatedAt || existing.createdAt).getTime();
    const incomingTime = new Date(item.updatedAt || item.createdAt).getTime();
    if (incomingTime >= existingTime) {
      map.set(item.id, item);
    }
  }
  return Array.from(map.values()).sort(
    (a, b) => new Date(b.startTime).getTime() - new Date(a.startTime).getTime()
  );
}

function escapeCsvCell(value: string): string {
  const str = value ?? '';
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportRecordsToCsv(records: PainRecord[]): string {
  const active = getActiveRecords(records);
  const headers = [
    '开始时间',
    '结束时间',
    '状态',
    '疼痛部位',
    '持续时长(分钟)',
    '痛感程度(1-10)',
    '用药名称',
    '吃药后缓解时长(分钟)',
    '药效评价',
    '诱因',
    '备注',
  ];

  const effectMap: Record<string, string> = {
    yes: '明显缓解',
    partial: '略有缓解',
    no: '没起效',
  };

  const rows = active.map((r) => {
    const medNames = r.medications.map((m) => m.name).join(' / ');
    const medRelief = r.medications
      .map((m) => (m.reliefMinutes !== undefined ? `${m.name}:${m.reliefMinutes}` : ''))
      .filter(Boolean)
      .join(' / ');
    const medEffect = r.medications
      .map((m) => (m.effective ? `${m.name}:${effectMap[m.effective] || m.effective}` : ''))
      .filter(Boolean)
      .join(' / ');

    return [
      new Date(r.startTime).toLocaleString('zh-CN', { hour12: false }),
      r.endTime ? new Date(r.endTime).toLocaleString('zh-CN', { hour12: false }) : '',
      r.status === 'ongoing' ? '正在疼' : '已缓解',
      r.painType,
      r.durationMinutes !== undefined ? String(r.durationMinutes) : '',
      String(r.intensity),
      medNames || '未用药',
      medRelief,
      medEffect,
      r.triggers.join('、'),
      r.note,
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  // 添加 UTF-8 BOM 方便 Excel 直接打开不乱码
  return '\uFEFF' + [headers.join(','), ...rows].join('\n');
}

export function triggerFileDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function generateDemoRecords(): PainRecord[] {
  const now = new Date();
  const makeDate = (daysAgo: number, hour: number, minute = 0) => {
    const d = new Date(now);
    d.setDate(d.getDate() - daysAgo);
    d.setHours(hour, minute, 0, 0);
    return d;
  };

  const items: Array<{
    daysAgo: number;
    hour: number;
    painType: string;
    durationMinutes: number;
    intensity: number;
    medications: PainRecord['medications'];
    triggers: string[];
    note: string;
  }> = [
    {
      daysAgo: 2,
      hour: 15,
      painType: '头痛',
      durationMinutes: 150,
      intensity: 7,
      medications: [{ name: '布洛芬', reliefMinutes: 45, effective: 'yes' }],
      triggers: ['熬夜 / 缺觉', '用眼过度'],
      note: '下午对着屏幕太久，太阳穴跳痛，吃药后约45分钟缓下来。',
    },
    {
      daysAgo: 5,
      hour: 20,
      painType: '腰痛',
      durationMinutes: 180,
      intensity: 5,
      medications: [{ name: '热敷 / 暖宝宝', reliefMinutes: 40, effective: 'partial' }],
      triggers: ['久坐工作'],
      note: '连着加班坐了大半天，下腰发酸发僵。',
    },
    {
      daysAgo: 7,
      hour: 11,
      painType: '头痛',
      durationMinutes: 210,
      intensity: 6,
      medications: [{ name: '布洛芬', reliefMinutes: 50, effective: 'yes' }],
      triggers: ['吹风 / 着凉'],
      note: '早上出门吹了冷风后前额开始胀痛。',
    },
    {
      daysAgo: 10,
      hour: 9,
      painType: '经期痛',
      durationMinutes: 300,
      intensity: 7,
      medications: [
        { name: '布洛芬', reliefMinutes: 35, effective: 'yes' },
        { name: '热敷 / 暖宝宝', reliefMinutes: 30, effective: 'partial' },
      ],
      triggers: ['经期前后'],
      note: '经期第一天小腹坠痛，吃药加暖宝宝缓解较多。',
    },
    {
      daysAgo: 13,
      hour: 21,
      painType: '运动后疼痛',
      durationMinutes: 120,
      intensity: 4,
      medications: [],
      triggers: ['锻炼后'],
      note: '跑完5公里加腿部训练，小腿后侧酸胀，拉伸后好转。',
    },
    {
      daysAgo: 16,
      hour: 14,
      painType: '头痛',
      durationMinutes: 180,
      intensity: 8,
      medications: [{ name: '对乙酰氨基酚', reliefMinutes: 90, effective: 'partial' }],
      triggers: ['压力大 / 紧张', '熬夜 / 缺觉'],
      note: '这天只睡了5小时，痛感较重，对乙酰氨基酚起效比布洛芬慢。',
    },
    {
      daysAgo: 21,
      hour: 18,
      painType: '腿痛',
      durationMinutes: 90,
      intensity: 4,
      medications: [{ name: '外用贴膏', reliefMinutes: 60, effective: 'yes' }],
      triggers: ['久坐工作', '锻炼后'],
      note: '膝盖外侧隐隐发酸。',
    },
    {
      daysAgo: 35,
      hour: 16,
      painType: '头痛',
      durationMinutes: 110,
      intensity: 5,
      medications: [{ name: '布洛芬', reliefMinutes: 35, effective: 'yes' }],
      triggers: ['用眼过度'],
      note: '轻中度胀痛。',
    },
    {
      daysAgo: 40,
      hour: 10,
      painType: '经期痛',
      durationMinutes: 260,
      intensity: 6,
      medications: [{ name: '布洛芬', reliefMinutes: 40, effective: 'yes' }],
      triggers: ['经期前后'],
      note: '经期第一天。',
    },
    {
      daysAgo: 52,
      hour: 19,
      painType: '腰痛',
      durationMinutes: 120,
      intensity: 4,
      medications: [],
      triggers: ['久坐工作'],
      note: '久坐后腰酸，躺下休息缓解。',
    },
    {
      daysAgo: 75,
      hour: 15,
      painType: '头痛',
      durationMinutes: 95,
      intensity: 5,
      medications: [{ name: '布洛芬', reliefMinutes: 30, effective: 'yes' }],
      triggers: ['熬夜 / 缺觉'],
      note: '睡醒后轻微头痛。',
    },
  ];

  return items.map((item, idx) => {
    const start = makeDate(item.daysAgo, item.hour, (idx * 7) % 50);
    const end = new Date(start.getTime() + item.durationMinutes * 60000);
    const iso = start.toISOString();
    return {
      id: `demo_${idx + 1}_${Date.now()}`,
      painType: item.painType,
      status: 'resolved',
      startTime: iso,
      endTime: end.toISOString(),
      durationMinutes: item.durationMinutes,
      intensity: item.intensity,
      medications: item.medications,
      triggers: item.triggers,
      note: item.note,
      createdAt: iso,
      updatedAt: iso,
      isDemo: true,
    };
  });
}
