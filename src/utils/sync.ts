import { createClient, SupabaseClient, User } from '@supabase/supabase-js';
import { PainRecord, UserSettings } from '../types';
import { mergeRecords } from './storage';

interface DbPainRecord {
  id: string;
  user_id: string;
  pain_type: string;
  status: 'ongoing' | 'resolved';
  start_time: string;
  end_time: string | null;
  duration_minutes: number | null;
  intensity: number;
  medications: PainRecord['medications'];
  triggers: string[];
  note: string;
  created_at: string;
  updated_at: string;
  deleted: boolean;
}

let cachedClient: SupabaseClient | null = null;
let cachedKey = '';

export function getResolvedSupabaseConfig(settings: UserSettings): { url: string; anonKey: string; fromEnv: boolean } {
  const envUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
  const envKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';
  if (envUrl && envKey) {
    return { url: envUrl, anonKey: envKey, fromEnv: true };
  }
  return {
    url: settings.supabaseUrl.trim(),
    anonKey: settings.supabaseAnonKey.trim(),
    fromEnv: false,
  };
}

export function getSupabaseClient(settings: UserSettings): SupabaseClient | null {
  const { url, anonKey } = getResolvedSupabaseConfig(settings);
  if (!url || !anonKey) return null;
  const key = `${url}|${anonKey}`;
  if (cachedClient && cachedKey === key) return cachedClient;
  cachedClient = createClient(url, anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
    },
  });
  cachedKey = key;
  return cachedClient;
}

export async function getCurrentCloudUser(settings: UserSettings): Promise<User | null> {
  const client = getSupabaseClient(settings);
  if (!client) return null;
  const { data } = await client.auth.getUser();
  return data.user ?? null;
}

export async function signInCloud(settings: UserSettings, email: string, password: string): Promise<User> {
  const client = getSupabaseClient(settings);
  if (!client) throw new Error('尚未填写云端配置');
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw new Error(error.message);
  if (!data.user) throw new Error('登录未返回用户信息');
  return data.user;
}

export async function signUpCloud(settings: UserSettings, email: string, password: string): Promise<{ user: User | null; needsEmailConfirm: boolean }> {
  const client = getSupabaseClient(settings);
  if (!client) throw new Error('尚未填写云端配置');
  const { data, error } = await client.auth.signUp({ email, password });
  if (error) throw new Error(error.message);
  return {
    user: data.user ?? null,
    needsEmailConfirm: !data.session,
  };
}

export async function signOutCloud(settings: UserSettings): Promise<void> {
  const client = getSupabaseClient(settings);
  if (!client) return;
  await client.auth.signOut();
}

function toDbRecord(r: PainRecord, userId: string): DbPainRecord {
  return {
    id: r.id,
    user_id: userId,
    pain_type: r.painType,
    status: r.status,
    start_time: r.startTime,
    end_time: r.endTime ?? null,
    duration_minutes: r.durationMinutes ?? null,
    intensity: r.intensity,
    medications: r.medications ?? [],
    triggers: r.triggers ?? [],
    note: r.note ?? '',
    created_at: r.createdAt,
    updated_at: r.updatedAt,
    deleted: Boolean(r.deleted),
  };
}

function fromDbRecord(row: DbPainRecord): PainRecord {
  return {
    id: row.id,
    painType: row.pain_type,
    status: row.status,
    startTime: row.start_time,
    endTime: row.end_time ?? undefined,
    durationMinutes: row.duration_minutes ?? undefined,
    intensity: row.intensity,
    medications: Array.isArray(row.medications) ? row.medications : [],
    triggers: Array.isArray(row.triggers) ? row.triggers : [],
    note: row.note ?? '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deleted: Boolean(row.deleted),
  };
}

export async function syncWithCloud(
  settings: UserSettings,
  localRecords: PainRecord[]
): Promise<{ merged: PainRecord[]; syncedAt: string }> {
  const client = getSupabaseClient(settings);
  if (!client) throw new Error('尚未配置云端同步');

  const { data: userData, error: userError } = await client.auth.getUser();
  if (userError || !userData.user) {
    throw new Error('请先登录云同步账号');
  }
  const userId = userData.user.id;

  // 1. 拉取云端记录
  const { data: remoteRows, error: fetchError } = await client
    .from('pain_records')
    .select('*')
    .eq('user_id', userId);

  if (fetchError) {
    throw new Error(`拉取云端数据失败：${fetchError.message}`);
  }

  const remoteRecords = ((remoteRows ?? []) as DbPainRecord[]).map(fromDbRecord);
  // 示例数据不上传云端
  const realLocalRecords = localRecords.filter((r) => !r.isDemo);
  const mergedReal = mergeRecords(realLocalRecords, remoteRecords);

  // 2. 将合并后的数据批量 upsert 回云端
  if (mergedReal.length > 0) {
    const payload = mergedReal.map((r) => toDbRecord(r, userId));
    const { error: upsertError } = await client
      .from('pain_records')
      .upsert(payload, { onConflict: 'user_id,id' });
    if (upsertError) {
      throw new Error(`上传云端数据失败：${upsertError.message}`);
    }
  }

  // 保留本地未清理的 demo 数据（如果有）
  const demoRecords = localRecords.filter((r) => r.isDemo);
  const merged = mergeRecords(mergedReal, demoRecords);

  return {
    merged,
    syncedAt: new Date().toISOString(),
  };
}
