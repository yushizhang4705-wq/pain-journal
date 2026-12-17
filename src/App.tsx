import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  ClipboardList,
  Cloud,
  Moon,
  Settings,
  Sun,
} from 'lucide-react';
import { User } from '@supabase/supabase-js';
import { PainRecord, UserSettings } from './types';
import {
  exportRecordsToCsv,
  generateDemoRecords,
  getActiveRecords,
  loadRecords,
  loadSettings,
  mergeRecords,
  saveRecords,
  saveSettings,
  triggerFileDownload,
} from './utils/storage';
import { getCurrentCloudUser, syncWithCloud } from './utils/sync';
import { HomeView } from './components/HomeView';
import { SummaryView } from './components/SummaryView';
import { SettingsView } from './components/SettingsView';
import { ModalMode, RecordModal } from './components/RecordModal';

type TabKey = 'home' | 'summary' | 'settings';

export const App: React.FC = () => {
  const [tab, setTab] = useState<TabKey>('home');
  const [allRecords, setAllRecords] = useState<PainRecord[]>(() => loadRecords());
  const [settings, setSettings] = useState<UserSettings>(() => loadSettings());
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [syncing, setSyncing] = useState(false);

  const [modalState, setModalState] = useState<{
    open: boolean;
    mode: ModalMode;
    record: PainRecord | null;
  }>({ open: false, mode: 'add', record: null });

  const [toast, setToast] = useState<string>('');
  const toastTimer = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(''), 2600);
  }, []);

  const activeRecords = useMemo(() => getActiveRecords(allRecords), [allRecords]);

  // 主题同步到 DOM 与状态栏颜色
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.theme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      const colorMap = {
        'eye-care': '#f5f3ef',
        dark: '#141615',
        light: '#f7f8fa',
      };
      metaTheme.setAttribute('content', colorMap[settings.theme]);
    }
  }, [settings.theme]);

  // 启动时检查云端登录状态并静默拉取一次
  useEffect(() => {
    let active = true;
    getCurrentCloudUser(settings)
      .then((user) => {
        if (!active) return;
        setCloudUser(user);
      })
      .catch(() => {
        // 离线时忽略
      });
    return () => {
      active = false;
    };
  }, [settings.supabaseUrl, settings.supabaseAnonKey]);

  const persistRecords = useCallback((next: PainRecord[]) => {
    setAllRecords(next);
    saveRecords(next);
  }, []);

  const updateSettings = useCallback((patch: Partial<UserSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveSettings(next);
      return next;
    });
  }, []);

  const triggerSync = useCallback(
    async (recordsToSync?: PainRecord[], silent = false) => {
      if (!cloudUser) return;
      setSyncing(true);
      try {
        const { merged, syncedAt } = await syncWithCloud(
          settings,
          recordsToSync ?? allRecords
        );
        persistRecords(merged);
        updateSettings({ lastSyncedAt: syncedAt });
        if (!silent) showToast('云端同步完成');
      } catch (err) {
        if (!silent) {
          showToast(err instanceof Error ? err.message : '同步失败，已先保存在本机');
        }
      } finally {
        setSyncing(false);
      }
    },
    [cloudUser, settings, allRecords, persistRecords, updateSettings, showToast]
  );

  const handleSaveRecord = (
    record: PainRecord,
    newCustom: { painType?: string; meds: string[]; triggers: string[] }
  ) => {
    const exists = allRecords.some((r) => r.id === record.id);
    const nextRecords = exists
      ? allRecords.map((r) => (r.id === record.id ? record : r))
      : [record, ...allRecords];

    persistRecords(nextRecords);

    // 记住用户新增的部位、药名和诱因
    const nextCustomTypes = newCustom.painType
      ? Array.from(new Set([...settings.customPainTypes, newCustom.painType]))
      : settings.customPainTypes;
    const nextCustomMeds =
      newCustom.meds.length > 0
        ? Array.from(new Set([...settings.customMedications, ...newCustom.meds]))
        : settings.customMedications;
    const nextCustomTriggers =
      newCustom.triggers.length > 0
        ? Array.from(new Set([...settings.customTriggers, ...newCustom.triggers]))
        : settings.customTriggers;

    if (
      nextCustomTypes.length !== settings.customPainTypes.length ||
      nextCustomMeds.length !== settings.customMedications.length ||
      nextCustomTriggers.length !== settings.customTriggers.length
    ) {
      updateSettings({
        customPainTypes: nextCustomTypes,
        customMedications: nextCustomMeds,
        customTriggers: nextCustomTriggers,
      });
    }

    setModalState({ open: false, mode: 'add', record: null });
    showToast(record.status === 'ongoing' ? '已开始计时，缓过来后再来补用药' : '记录已保存');

    if (cloudUser) {
      void triggerSync(nextRecords, true);
    }
  };

  const handleDeleteRecord = (id: string) => {
    const now = new Date().toISOString();
    const nextRecords = allRecords.map((r) =>
      r.id === id ? { ...r, deleted: true, updatedAt: now } : r
    );
    persistRecords(nextRecords);
    setModalState({ open: false, mode: 'add', record: null });
    showToast('已删除该条记录');

    if (cloudUser) {
      void triggerSync(nextRecords, true);
    }
  };

  const handleLoadDemo = () => {
    const demo = generateDemoRecords();
    const next = mergeRecords(allRecords, demo);
    persistRecords(next);
    showToast('已填入示例记录，可切换到「总结」查看图表和提醒');
  };

  const handleClearDemo = () => {
    const next = allRecords.filter((r) => !r.isDemo);
    persistRecords(next);
    showToast('已清空示例数据');
  };

  const handleExportCsv = () => {
    if (activeRecords.length === 0) {
      showToast('还没有可导出的记录');
      return;
    }
    const csv = exportRecordsToCsv(allRecords);
    const dateStr = new Date().toISOString().slice(0, 10);
    triggerFileDownload(`疼痛记录_${dateStr}.csv`, csv, 'text/csv;charset=utf-8');
    showToast('表格已开始下载');
  };

  const handleExportJson = () => {
    const dateStr = new Date().toISOString().slice(0, 10);
    const payload = JSON.stringify(
      {
        version: 1,
        exportedAt: new Date().toISOString(),
        records: activeRecords,
      },
      null,
      2
    );
    triggerFileDownload(`疼痛记录备份_${dateStr}.json`, payload, 'application/json');
    showToast('备份文件已开始下载');
  };

  const handleImportJson = (text: string) => {
    try {
      const parsed = JSON.parse(text);
      const list = Array.isArray(parsed) ? parsed : parsed?.records;
      if (!Array.isArray(list)) {
        showToast('备份文件格式不对');
        return;
      }
      const valid = list.filter(
        (item) => item && typeof item.id === 'string' && typeof item.startTime === 'string'
      ) as PainRecord[];
      const merged = mergeRecords(allRecords, valid);
      persistRecords(merged);
      showToast(`已导入并合并 ${valid.length} 条记录`);
      if (cloudUser) {
        void triggerSync(merged, true);
      }
    } catch {
      showToast('文件解析失败，请确认选择的是本工具导出的 JSON 备份');
    }
  };

  const toggleDarkQuick = () => {
    updateSettings({
      theme: settings.theme === 'dark' ? 'eye-care' : 'dark',
    });
  };

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div className="top-brand">
          <Activity size={20} color="var(--accent)" />
          <h1>疼痛记事本</h1>
        </div>
        <div className="top-actions">
          {cloudUser && (
            <button
              type="button"
              className="icon-btn sync-ok"
              onClick={() => void triggerSync(undefined, false)}
              disabled={syncing}
              title="立即同步云端"
            >
              <Cloud size={15} />
              {syncing ? '同步中' : '已同步'}
            </button>
          )}
          <button
            type="button"
            className="icon-btn"
            onClick={toggleDarkQuick}
            aria-label="切换深色护眼模式"
            title="切换深色低光模式"
          >
            {settings.theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            {settings.theme === 'dark' ? '护眼浅色' : '深色低光'}
          </button>
        </div>
      </header>

      <main className="main-content">
        {tab === 'home' && (
          <HomeView
            records={activeRecords}
            onQuickStart={() =>
              setModalState({ open: true, mode: 'quick-start', record: null })
            }
            onAddPast={() => setModalState({ open: true, mode: 'add', record: null })}
            onResolveOngoing={(record) =>
              setModalState({ open: true, mode: 'resolve', record })
            }
            onEditRecord={(record) =>
              setModalState({ open: true, mode: 'edit', record })
            }
            onLoadDemo={handleLoadDemo}
            onClearDemo={handleClearDemo}
          />
        )}

        {tab === 'summary' && <SummaryView records={activeRecords} onToast={showToast} />}

        {tab === 'settings' && (
          <SettingsView
            settings={settings}
            records={activeRecords}
            cloudUser={cloudUser}
            syncing={syncing}
            onUpdateSettings={updateSettings}
            onSyncNow={() => triggerSync(undefined, false)}
            onCloudUserChange={setCloudUser}
            onExportCsv={handleExportCsv}
            onExportJson={handleExportJson}
            onImportJson={handleImportJson}
            onLoadDemo={handleLoadDemo}
            onClearDemo={handleClearDemo}
            onToast={showToast}
          />
        )}
      </main>

      <nav className="bottom-nav" aria-label="主导航">
        <button
          type="button"
          className={`nav-item ${tab === 'home' ? 'active' : ''}`}
          onClick={() => setTab('home')}
        >
          <ClipboardList size={21} />
          <span>记录</span>
        </button>
        <button
          type="button"
          className={`nav-item ${tab === 'summary' ? 'active' : ''}`}
          onClick={() => setTab('summary')}
        >
          <BarChart3 size={21} />
          <span>总结</span>
        </button>
        <button
          type="button"
          className={`nav-item ${tab === 'settings' ? 'active' : ''}`}
          onClick={() => setTab('settings')}
        >
          <Settings size={21} />
          <span>设置</span>
        </button>
      </nav>

      {modalState.open && (
        <RecordModal
          mode={modalState.mode}
          initialRecord={modalState.record}
          settings={settings}
          onClose={() => setModalState({ open: false, mode: 'add', record: null })}
          onSave={handleSaveRecord}
          onDelete={handleDeleteRecord}
        />
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
};
