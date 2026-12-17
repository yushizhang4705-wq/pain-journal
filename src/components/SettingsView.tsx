import React, { useRef, useState } from 'react';
import {
  Cloud,
  CloudOff,
  Download,
  LogOut,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { User } from '@supabase/supabase-js';
import { PainRecord, ThemeMode, UserSettings } from '../types';
import { formatShortDateTime } from '../utils/date';
import { getResolvedSupabaseConfig, signInCloud, signOutCloud, signUpCloud } from '../utils/sync';

interface SettingsViewProps {
  settings: UserSettings;
  records: PainRecord[];
  cloudUser: User | null;
  syncing: boolean;
  onUpdateSettings: (patch: Partial<UserSettings>) => void;
  onSyncNow: () => Promise<void>;
  onCloudUserChange: (user: User | null) => void;
  onExportCsv: () => void;
  onExportJson: () => void;
  onImportJson: (text: string) => void;
  onLoadDemo: () => void;
  onClearDemo: () => void;
  onToast: (msg: string) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  records,
  cloudUser,
  syncing,
  onUpdateSettings,
  onSyncNow,
  onCloudUserChange,
  onExportCsv,
  onExportJson,
  onImportJson,
  onLoadDemo,
  onClearDemo,
  onToast,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const resolved = getResolvedSupabaseConfig(settings);
  const hasConfig = Boolean(resolved.url && resolved.anonKey);

  const [urlInput, setUrlInput] = useState(settings.supabaseUrl);
  const [keyInput, setKeyInput] = useState(settings.supabaseAnonKey);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  const hasDemo = records.some((r) => r.isDemo);

  const handleSaveCloudConfig = () => {
    onUpdateSettings({
      supabaseUrl: urlInput.trim(),
      supabaseAnonKey: keyInput.trim(),
    });
    onToast('云端配置已保存');
  };

  const handleSignIn = async () => {
    if (!email.trim() || !password) {
      onToast('请填写邮箱和密码');
      return;
    }
    setAuthBusy(true);
    try {
      const user = await signInCloud(settings, email.trim(), password);
      onCloudUserChange(user);
      onToast('登录成功，正在同步数据');
      await onSyncNow();
    } catch (err) {
      onToast(err instanceof Error ? err.message : '登录失败');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignUp = async () => {
    if (!email.trim() || password.length < 6) {
      onToast('请填写邮箱，且密码至少 6 位');
      return;
    }
    setAuthBusy(true);
    try {
      const res = await signUpCloud(settings, email.trim(), password);
      if (res.needsEmailConfirm) {
        onToast('注册成功，请去邮箱点击确认链接后再登录');
      } else if (res.user) {
        onCloudUserChange(res.user);
        onToast('注册并登录成功');
        await onSyncNow();
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : '注册失败');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    await signOutCloud(settings);
    onCloudUserChange(null);
    onToast('已退出云同步账号，本地数据仍保留');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onImportJson(reader.result);
      }
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  const removeCustomItem = (
    field: 'customPainTypes' | 'customMedications' | 'customTriggers',
    item: string
  ) => {
    onUpdateSettings({
      [field]: settings[field].filter((x) => x !== item),
    });
  };

  return (
    <>
      {/* 外观与护眼 */}
      <div className="card">
        <div className="card-title">外观与护眼</div>
        <div className="muted" style={{ marginBottom: 10 }}>
          头痛怕强光时，可随时点右上角月亮图标或在这里切到深色低光模式。
        </div>
        <div className="segment">
          {(
            [
              { key: 'eye-care', label: '护眼暖色' },
              { key: 'dark', label: '深色低光' },
              { key: 'light', label: '明亮白' },
            ] as Array<{ key: ThemeMode; label: string }>
          ).map((item) => (
            <button
              type="button"
              key={item.key}
              className={settings.theme === item.key ? 'active' : ''}
              onClick={() => onUpdateSettings({ theme: item.key })}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* 云端同步 */}
      <div className="card">
        <div className="card-title">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            {cloudUser ? <Cloud size={16} color="var(--accent)" /> : <CloudOff size={16} />}
            云端同步（Supabase）
          </span>
          <span className="small-muted">
            {cloudUser ? '已连接' : hasConfig ? '未登录' : '仅本地保存'}
          </span>
        </div>

        <div className="muted" style={{ marginBottom: 12 }}>
          平时没网也能先记在手机里；接上免费的 Supabase 云数据库并登录邮箱账号后，手机和电脑会自动双向同步。
        </div>

        {!resolved.fromEnv && (
          <div className="field" style={{ marginBottom: 12 }}>
            <div className="small-muted">1. 云端项目配置（部署上线后可省去手填）</div>
            <input
              className="input"
              placeholder="Project URL，如 https://xxxx.supabase.co"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
            />
            <input
              className="input"
              placeholder="Anon Public Key"
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
            />
            <button type="button" className="btn btn-soft" onClick={handleSaveCloudConfig}>
              保存云端配置
            </button>
          </div>
        )}

        {hasConfig && !cloudUser && (
          <div className="field">
            <div className="small-muted">2. 登录或注册你的个人同步账号</div>
            <input
              className="input"
              type="email"
              placeholder="你的邮箱"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <input
              className="input"
              type="password"
              placeholder="密码（至少 6 位）"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <div className="two-col">
              <button
                type="button"
                className="btn btn-primary"
                disabled={authBusy}
                onClick={handleSignIn}
              >
                登录同步
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={authBusy}
                onClick={handleSignUp}
              >
                注册新账号
              </button>
            </div>
          </div>
        )}

        {cloudUser && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="ok-box">
              当前账号：{cloudUser.email}
              {settings.lastSyncedAt && (
                <div style={{ marginTop: 4, opacity: 0.85 }}>
                  上次同步：{formatShortDateTime(settings.lastSyncedAt)}
                </div>
              )}
            </div>
            <div className="two-col">
              <button
                type="button"
                className="btn btn-primary"
                disabled={syncing}
                onClick={onSyncNow}
              >
                <RefreshCw size={15} /> {syncing ? '同步中...' : '立即同步'}
              </button>
              <button type="button" className="btn btn-secondary" onClick={handleSignOut}>
                <LogOut size={15} /> 退出登录
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 数据导出与备份 */}
      <div className="card">
        <div className="card-title">数据备份与导出</div>
        <div className="muted" style={{ marginBottom: 12 }}>
          当前共有 {records.length} 条记录。看病前可以导出表格（Excel 直接打开），或导出 JSON 做完整备份。
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <button type="button" className="btn btn-secondary btn-block" onClick={onExportCsv}>
            <Download size={16} /> 导出表格（CSV，Excel 可直接打开）
          </button>
          <div className="two-col">
            <button type="button" className="btn btn-secondary" onClick={onExportJson}>
              <Download size={15} /> 导出备份文件
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={15} /> 导入备份恢复
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              style={{ display: 'none' }}
              onChange={handleFileChange}
            />
          </div>
          {hasDemo ? (
            <button type="button" className="btn btn-ghost" onClick={onClearDemo}>
              <Trash2 size={15} /> 清空示例数据
            </button>
          ) : (
            <button type="button" className="btn btn-soft btn-block" onClick={onLoadDemo}>
              <Sparkles size={15} /> 加载几条示例数据（体验统计和预警）
            </button>
          )}
        </div>
      </div>

      {/* 已记住的自定义标签 */}
      {(settings.customPainTypes.length > 0 ||
        settings.customMedications.length > 0 ||
        settings.customTriggers.length > 0) && (
        <div className="card">
          <div className="card-title">已记住的常用项</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {settings.customPainTypes.length > 0 && (
              <div>
                <div className="small-muted" style={{ marginBottom: 6 }}>
                  自定义部位
                </div>
                <div className="chip-wrap">
                  {settings.customPainTypes.map((item) => (
                    <button
                      type="button"
                      key={item}
                      className="chip"
                      onClick={() => removeCustomItem('customPainTypes', item)}
                    >
                      {item} <X size={13} />
                    </button>
                  ))}
                </div>
              </div>
            )}
            {settings.customMedications.length > 0 && (
              <div>
                <div className="small-muted" style={{ marginBottom: 6 }}>
                  常用药
                </div>
                <div className="chip-wrap">
                  {settings.customMedications.map((item) => (
                    <button
                      type="button"
                      key={item}
                      className="chip"
                      onClick={() => removeCustomItem('customMedications', item)}
                    >
                      {item} <X size={13} />
                    </button>
                  ))}
                </div>
              </div>
            )}
            {settings.customTriggers.length > 0 && (
              <div>
                <div className="small-muted" style={{ marginBottom: 6 }}>
                  自定义诱因
                </div>
                <div className="chip-wrap">
                  {settings.customTriggers.map((item) => (
                    <button
                      type="button"
                      key={item}
                      className="chip"
                      onClick={() => removeCustomItem('customTriggers', item)}
                    >
                      {item} <X size={13} />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};
