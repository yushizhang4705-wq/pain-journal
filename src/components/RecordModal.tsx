import React, { useMemo, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import {
  DEFAULT_MEDICATIONS,
  DEFAULT_PAIN_TYPES,
  DEFAULT_TRIGGERS,
  getIntensityLabel,
  getPainTypeColor,
  MedicationEffect,
  MedicationEntry,
  PainRecord,
  UserSettings,
} from '../types';
import {
  computeElapsedMinutes,
  formatDuration,
  fromLocalDateTimeInput,
  toLocalDateTimeInput,
} from '../utils/date';
import { createId } from '../utils/storage';

export type ModalMode = 'quick-start' | 'resolve' | 'add' | 'edit';

interface RecordModalProps {
  mode: ModalMode;
  initialRecord?: PainRecord | null;
  settings: UserSettings;
  onClose: () => void;
  onSave: (record: PainRecord, newCustom: { painType?: string; meds: string[]; triggers: string[] }) => void;
  onDelete?: (id: string) => void;
}

const DURATION_PRESETS = [
  { label: '30分钟', minutes: 30 },
  { label: '1小时', minutes: 60 },
  { label: '2小时', minutes: 120 },
  { label: '4小时', minutes: 240 },
  { label: '半天', minutes: 480 },
];

const RELIEF_PRESETS = [
  { label: '15分', minutes: 15 },
  { label: '30分', minutes: 30 },
  { label: '1小时', minutes: 60 },
  { label: '2小时', minutes: 120 },
  { label: '3小时+', minutes: 180 },
];

export const RecordModal: React.FC<RecordModalProps> = ({
  mode,
  initialRecord,
  settings,
  onClose,
  onSave,
  onDelete,
}) => {
  const isQuickStart = mode === 'quick-start';
  const isResolve = mode === 'resolve';
  const isEdit = mode === 'edit';

  const allPainTypes = useMemo(
    () => Array.from(new Set([...DEFAULT_PAIN_TYPES, ...settings.customPainTypes])),
    [settings.customPainTypes]
  );
  const allMedOptions = useMemo(
    () => Array.from(new Set([...DEFAULT_MEDICATIONS, ...settings.customMedications])),
    [settings.customMedications]
  );
  const allTriggerOptions = useMemo(
    () => Array.from(new Set([...DEFAULT_TRIGGERS, ...settings.customTriggers])),
    [settings.customTriggers]
  );

  const nowIso = useMemo(() => new Date().toISOString(), []);

  const [painType, setPainType] = useState<string>(initialRecord?.painType || '头痛');
  const [customTypeInput, setCustomTypeInput] = useState('');
  const [showCustomType, setShowCustomType] = useState(false);

  const [startLocal, setStartLocal] = useState<string>(
    toLocalDateTimeInput(initialRecord?.startTime || nowIso)
  );
  const defaultEndIso = isResolve
    ? nowIso
    : initialRecord?.endTime || nowIso;
  const [endLocal, setEndLocal] = useState<string>(toLocalDateTimeInput(defaultEndIso));
  const [durationMinutes, setDurationMinutes] = useState<string>(() => {
    if (isResolve && initialRecord) {
      return String(computeElapsedMinutes(initialRecord.startTime, nowIso));
    }
    if (initialRecord?.durationMinutes) {
      return String(initialRecord.durationMinutes);
    }
    if (mode === 'add') return '60';
    return '';
  });

  const [intensity, setIntensity] = useState<number>(initialRecord?.intensity ?? 5);
  const [medications, setMedications] = useState<MedicationEntry[]>(
    initialRecord?.medications ? initialRecord.medications.map((m) => ({ ...m })) : []
  );
  const [customMedInput, setCustomMedInput] = useState('');

  const [triggers, setTriggers] = useState<string[]>(initialRecord?.triggers ?? []);
  const [customTriggerInput, setCustomTriggerInput] = useState('');
  const [note, setNote] = useState<string>(initialRecord?.note ?? '');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const intensityInfo = getIntensityLabel(intensity);

  const handleDurationPreset = (mins: number) => {
    setDurationMinutes(String(mins));
    const startMs = new Date(fromLocalDateTimeInput(startLocal)).getTime();
    if (!Number.isNaN(startMs)) {
      setEndLocal(toLocalDateTimeInput(new Date(startMs + mins * 60000).toISOString()));
    }
  };

  const handleStartChange = (val: string) => {
    setStartLocal(val);
    const parsedDur = Number(durationMinutes);
    if (!isQuickStart && parsedDur > 0) {
      const startMs = new Date(fromLocalDateTimeInput(val)).getTime();
      if (!Number.isNaN(startMs)) {
        setEndLocal(toLocalDateTimeInput(new Date(startMs + parsedDur * 60000).toISOString()));
      }
    }
  };

  const handleEndChange = (val: string) => {
    setEndLocal(val);
    const startIso = fromLocalDateTimeInput(startLocal);
    const endIso = fromLocalDateTimeInput(val);
    const mins = computeElapsedMinutes(startIso, endIso);
    if (mins > 0) {
      setDurationMinutes(String(mins));
    }
  };

  const handleDurationInput = (val: string) => {
    setDurationMinutes(val);
    const mins = Number(val);
    if (mins > 0) {
      const startMs = new Date(fromLocalDateTimeInput(startLocal)).getTime();
      if (!Number.isNaN(startMs)) {
        setEndLocal(toLocalDateTimeInput(new Date(startMs + mins * 60000).toISOString()));
      }
    }
  };

  const toggleMed = (name: string) => {
    const exists = medications.some((m) => m.name === name);
    if (exists) {
      setMedications(medications.filter((m) => m.name !== name));
    } else {
      setMedications([...medications, { name, reliefMinutes: 30, effective: 'yes' }]);
    }
  };

  const addCustomMed = () => {
    const trimmed = customMedInput.trim();
    if (!trimmed) return;
    if (!medications.some((m) => m.name === trimmed)) {
      setMedications([...medications, { name: trimmed, reliefMinutes: 30, effective: 'yes' }]);
    }
    setCustomMedInput('');
  };

  const updateMed = (name: string, patch: Partial<MedicationEntry>) => {
    setMedications(medications.map((m) => (m.name === name ? { ...m, ...patch } : m)));
  };

  const toggleTrigger = (t: string) => {
    if (triggers.includes(t)) {
      setTriggers(triggers.filter((item) => item !== t));
    } else {
      setTriggers([...triggers, t]);
    }
  };

  const addCustomTrigger = () => {
    const trimmed = customTriggerInput.trim();
    if (!trimmed) return;
    if (!triggers.includes(trimmed)) {
      setTriggers([...triggers, trimmed]);
    }
    setCustomTriggerInput('');
  };

  const addCustomPainType = () => {
    const trimmed = customTypeInput.trim();
    if (!trimmed) return;
    setPainType(trimmed);
    setCustomTypeInput('');
    setShowCustomType(false);
  };

  const handleSubmit = () => {
    const now = new Date().toISOString();
    const startIso = fromLocalDateTimeInput(startLocal);
    const status = isQuickStart ? 'ongoing' : 'resolved';
    const parsedDur = Number(durationMinutes);
    const computedEndIso =
      status === 'ongoing'
        ? undefined
        : endLocal
        ? fromLocalDateTimeInput(endLocal)
        : parsedDur > 0
        ? new Date(new Date(startIso).getTime() + parsedDur * 60000).toISOString()
        : now;

    const finalDuration =
      status === 'ongoing'
        ? undefined
        : parsedDur > 0
        ? Math.round(parsedDur)
        : computeElapsedMinutes(startIso, computedEndIso);

    const record: PainRecord = {
      id: initialRecord?.id || createId(),
      painType,
      status,
      startTime: startIso,
      endTime: computedEndIso,
      durationMinutes: finalDuration,
      intensity,
      medications: isQuickStart ? [] : medications,
      triggers,
      note: note.trim(),
      createdAt: initialRecord?.createdAt || now,
      updatedAt: now,
      deleted: false,
      isDemo: initialRecord?.isDemo,
    };

    const newPainType = !DEFAULT_PAIN_TYPES.includes(painType) ? painType : undefined;
    const newMeds = medications
      .map((m) => m.name)
      .filter((n) => !DEFAULT_MEDICATIONS.includes(n));
    const newTriggers = triggers.filter((t) => !DEFAULT_TRIGGERS.includes(t));

    onSave(record, { painType: newPainType, meds: newMeds, triggers: newTriggers });
  };

  const titleMap: Record<ModalMode, string> = {
    'quick-start': '现在开始疼了',
    resolve: '记录缓解与用药',
    add: '补记一次疼痛',
    edit: '编辑疼痛记录',
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>{titleMap[mode]}</h2>
          <button className="btn btn-ghost" onClick={onClose} aria-label="关闭">
            <X size={20} />
          </button>
        </div>

        <div className="modal-body">
          {/* 疼痛部位 */}
          <div className="field">
            <div className="field-label">
              <span>哪里疼？</span>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ fontSize: 12, padding: '2px 8px', minHeight: 26 }}
                onClick={() => setShowCustomType(!showCustomType)}
              >
                <Plus size={14} /> 自定义部位
              </button>
            </div>
            <div className="chip-wrap">
              {allPainTypes.map((type) => (
                <button
                  type="button"
                  key={type}
                  className={`chip ${painType === type ? 'active' : ''}`}
                  onClick={() => setPainType(type)}
                >
                  <span
                    className="chip-dot"
                    style={{
                      background: painType === type ? 'currentColor' : getPainTypeColor(type),
                    }}
                  />
                  {type}
                </button>
              ))}
              {!allPainTypes.includes(painType) && (
                <button type="button" className="chip active">
                  {painType}
                </button>
              )}
            </div>
            {showCustomType && (
              <div className="inline-add">
                <input
                  className="input"
                  placeholder="例如：胃痛、牙痛、膝盖痛"
                  value={customTypeInput}
                  onChange={(e) => setCustomTypeInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && addCustomPainType()}
                />
                <button type="button" className="btn btn-soft" onClick={addCustomPainType}>
                  确定
                </button>
              </div>
            )}
          </div>

          {/* 痛感程度 */}
          <div className="field">
            <div className="field-label">
              <span>有多疼？（1 到 10 分）</span>
              <span className={`intensity-pill ${intensityInfo.levelClass}`}>
                {intensity} 分 · {intensityInfo.label}
              </span>
            </div>
            <input
              type="range"
              min={1}
              max={10}
              step={1}
              className="slider"
              value={intensity}
              onChange={(e) => setIntensity(Number(e.target.value))}
            />
            <span className="small-muted">{intensityInfo.desc}</span>
          </div>

          {/* 开始时间与持续时长 */}
          <div className="field">
            <div className="field-label">
              <span>{isQuickStart ? '开始时间（默认就是现在）' : '起止时间与持续多久'}</span>
              {!isQuickStart && Number(durationMinutes) > 0 && (
                <span className="muted">约 {formatDuration(Number(durationMinutes))}</span>
              )}
            </div>
            <div className={isQuickStart ? '' : 'two-col'}>
              <div>
                <div className="small-muted" style={{ marginBottom: 4 }}>
                  开始时间
                </div>
                <input
                  type="datetime-local"
                  className="input"
                  value={startLocal}
                  onChange={(e) => handleStartChange(e.target.value)}
                />
              </div>
              {!isQuickStart && (
                <div>
                  <div className="small-muted" style={{ marginBottom: 4 }}>
                    缓解 / 结束时间
                  </div>
                  <input
                    type="datetime-local"
                    className="input"
                    value={endLocal}
                    onChange={(e) => handleEndChange(e.target.value)}
                  />
                </div>
              )}
            </div>

            {!isQuickStart && (
              <>
                <div className="chip-wrap" style={{ marginTop: 4 }}>
                  {DURATION_PRESETS.map((p) => (
                    <button
                      type="button"
                      key={p.minutes}
                      className={`chip ${Number(durationMinutes) === p.minutes ? 'active' : ''}`}
                      onClick={() => handleDurationPreset(p.minutes)}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
                <div className="inline-add" style={{ alignItems: 'center' }}>
                  <span className="small-muted" style={{ flexShrink: 0 }}>
                    或直接填分钟数：
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={10000}
                    className="input"
                    placeholder="分钟"
                    value={durationMinutes}
                    onChange={(e) => handleDurationInput(e.target.value)}
                  />
                </div>
              </>
            )}
          </div>

          {/* 用药与缓解时间（极速开始时隐藏，减少打扰） */}
          {!isQuickStart && (
            <div className="field">
              <div className="field-label">
                <span>吃了什么药或做了什么处理？</span>
                <span className="small-muted">可多选，没吃药可不选</span>
              </div>
              <div className="chip-wrap">
                <button
                  type="button"
                  className={`chip ${medications.length === 0 ? 'active' : ''}`}
                  onClick={() => setMedications([])}
                >
                  没吃药
                </button>
                {allMedOptions.map((med) => {
                  const selected = medications.some((m) => m.name === med);
                  return (
                    <button
                      type="button"
                      key={med}
                      className={`chip ${selected ? 'active' : ''}`}
                      onClick={() => toggleMed(med)}
                    >
                      {med}
                    </button>
                  );
                })}
              </div>
              <div className="inline-add">
                <input
                  className="input"
                  placeholder="输入其他药名（会自动记住）"
                  value={customMedInput}
                  onChange={(e) => setCustomMedInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && addCustomMed()}
                />
                <button type="button" className="btn btn-soft" onClick={addCustomMed}>
                  添加
                </button>
              </div>

              {medications.map((med) => (
                <div className="med-editor-card" key={med.name}>
                  <div className="med-editor-head">
                    <span>{med.name}</span>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ padding: 4, minHeight: 28 }}
                      onClick={() => toggleMed(med.name)}
                    >
                      <X size={15} />
                    </button>
                  </div>
                  <div>
                    <div className="small-muted" style={{ marginBottom: 6 }}>
                      大概多久缓解？
                    </div>
                    <div className="chip-wrap">
                      {RELIEF_PRESETS.map((p) => (
                        <button
                          type="button"
                          key={p.minutes}
                          className={`chip ${med.reliefMinutes === p.minutes ? 'active' : ''}`}
                          onClick={() => updateMed(med.name, { reliefMinutes: p.minutes })}
                        >
                          {p.label}
                        </button>
                      ))}
                      <input
                        type="number"
                        min={1}
                        max={1440}
                        className="input"
                        style={{ width: 92, padding: '6px 8px' }}
                        placeholder="分钟"
                        value={med.reliefMinutes ?? ''}
                        onChange={(e) =>
                          updateMed(med.name, {
                            reliefMinutes: e.target.value ? Number(e.target.value) : undefined,
                          })
                        }
                      />
                    </div>
                  </div>
                  <div>
                    <div className="small-muted" style={{ marginBottom: 6 }}>
                      管用程度
                    </div>
                    <div className="chip-wrap">
                      {(
                        [
                          { val: 'yes', label: '明显缓解' },
                          { val: 'partial', label: '略有缓解' },
                          { val: 'no', label: '没起效' },
                        ] as Array<{ val: MedicationEffect; label: string }>
                      ).map((opt) => (
                        <button
                          type="button"
                          key={opt.val}
                          className={`chip ${med.effective === opt.val ? 'active' : ''}`}
                          onClick={() => updateMed(med.name, { effective: opt.val })}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* 诱因 */}
          <div className="field">
            <div className="field-label">
              <span>可能诱因（选填）</span>
            </div>
            <div className="chip-wrap">
              {allTriggerOptions.map((t) => (
                <button
                  type="button"
                  key={t}
                  className={`chip ${triggers.includes(t) ? 'active' : ''}`}
                  onClick={() => toggleTrigger(t)}
                >
                  {t}
                </button>
              ))}
            </div>
            {!isQuickStart && (
              <div className="inline-add">
                <input
                  className="input"
                  placeholder="补充新诱因（如喝冷饮、加班）"
                  value={customTriggerInput}
                  onChange={(e) => setCustomTriggerInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && addCustomTrigger()}
                />
                <button type="button" className="btn btn-soft" onClick={addCustomTrigger}>
                  添加
                </button>
              </div>
            )}
          </div>

          {/* 备注 */}
          <div className="field">
            <div className="field-label">
              <span>备注（选填）</span>
            </div>
            <textarea
              rows={isQuickStart ? 2 : 3}
              className="textarea"
              placeholder={
                isQuickStart
                  ? '先简单记一句也行，缓过来再补用药和细节'
                  : '比如具体痛的位置（左太阳穴/下腰）、伴随症状等'
              }
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>

          {isEdit && initialRecord && onDelete && (
            <div style={{ paddingTop: 4 }}>
              {!confirmDelete ? (
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ color: 'var(--danger)', paddingLeft: 0 }}
                  onClick={() => setConfirmDelete(true)}
                >
                  <Trash2 size={15} /> 删除这条记录
                </button>
              ) : (
                <div className="banner" style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }}>
                  <span>确定删除这条记录吗？</span>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ minHeight: 32, padding: '4px 10px' }}
                      onClick={() => setConfirmDelete(false)}
                    >
                      取消
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger"
                      style={{ minHeight: 32, padding: '4px 10px' }}
                      onClick={() => onDelete(initialRecord.id)}
                    >
                      确认删除
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={onClose} style={{ flex: 1 }}>
            取消
          </button>
          <button
            type="button"
            className={`btn ${isQuickStart ? 'btn-danger' : 'btn-primary'}`}
            onClick={handleSubmit}
            style={{ flex: 2 }}
          >
            {isQuickStart ? '开始计时记录' : isResolve ? '保存已缓解' : '保存记录'}
          </button>
        </div>
      </div>
    </div>
  );
};
