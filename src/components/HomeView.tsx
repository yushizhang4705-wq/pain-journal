import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Clock, Pill, PlayCircle, PlusCircle, Sparkles } from 'lucide-react';
import { getIntensityLabel, getPainTypeColor, PainRecord } from '../types';
import { computeElapsedMinutes, formatDuration, formatShortDateTime } from '../utils/date';

interface HomeViewProps {
  records: PainRecord[];
  onQuickStart: () => void;
  onAddPast: () => void;
  onResolveOngoing: (record: PainRecord) => void;
  onEditRecord: (record: PainRecord) => void;
  onLoadDemo: () => void;
  onClearDemo: () => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  records,
  onQuickStart,
  onAddPast,
  onResolveOngoing,
  onEditRecord,
  onLoadDemo,
  onClearDemo,
}) => {
  const [selectedType, setSelectedType] = useState<string>('全部');
  const [, setTick] = useState(0);

  const ongoingRecords = useMemo(() => records.filter((r) => r.status === 'ongoing'), [records]);
  const hasDemo = useMemo(() => records.some((r) => r.isDemo), [records]);

  useEffect(() => {
    if (ongoingRecords.length === 0) return;
    const timer = window.setInterval(() => setTick((t) => t + 1), 30000);
    return () => window.clearInterval(timer);
  }, [ongoingRecords.length]);

  const availableTypes = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of records) {
      counts.set(r.painType, (counts.get(r.painType) || 0) + 1);
    }
    const sorted = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([type]) => type);
    return ['全部', ...sorted];
  }, [records]);

  const filteredRecords = useMemo(() => {
    const history = records.filter((r) => r.status !== 'ongoing');
    if (selectedType === '全部') return history;
    return history.filter((r) => r.painType === selectedType);
  }, [records, selectedType]);

  return (
    <>
      {hasDemo && (
        <div className="banner">
          <span>当前包含示例数据，方便预览统计和预警效果。</span>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ minHeight: 30, padding: '4px 10px', fontSize: 12, flexShrink: 0 }}
            onClick={onClearDemo}
          >
            清空示例
          </button>
        </div>
      )}

      {/* 正在疼的状态卡片 */}
      {ongoingRecords.map((item) => {
        const elapsed = computeElapsedMinutes(item.startTime);
        const level = getIntensityLabel(item.intensity);
        return (
          <div className="ongoing-card" key={item.id}>
            <div className="ongoing-header">
              <span className="ongoing-badge">
                <span className="pulse-dot" />
                正在疼 · {item.painType}
              </span>
              <span className={`intensity-pill ${level.levelClass}`}>
                {item.intensity} 分 · {level.label}
              </span>
            </div>
            <div>
              <div className="small-muted">开始于 {formatShortDateTime(item.startTime)}</div>
              <div className="ongoing-timer">已持续 {formatDuration(elapsed)}</div>
            </div>
            {item.note && <p className="record-note">{item.note}</p>}
            <div style={{ display: 'flex', gap: 10 }}>
              <button
                type="button"
                className="btn btn-danger"
                style={{ flex: 2 }}
                onClick={() => onResolveOngoing(item)}
              >
                <CheckCircle2 size={17} /> 已经缓解，补填用药
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ flex: 1 }}
                onClick={() => onEditRecord(item)}
              >
                修改
              </button>
            </div>
          </div>
        );
      })}

      {/* 快速入口按钮 */}
      <div className="hero-actions">
        <button type="button" className="btn btn-danger hero-btn" onClick={onQuickStart}>
          <span className="hero-btn-title">
            <PlayCircle size={18} /> 现在开始疼了
          </span>
          <span className="hero-btn-sub">2 秒开始计时，缓了再补药</span>
        </button>
        <button type="button" className="btn btn-primary hero-btn" onClick={onAddPast}>
          <span className="hero-btn-title">
            <PlusCircle size={18} /> 补记一次疼痛
          </span>
          <span className="hero-btn-sub">填时间、时长和吃药情况</span>
        </button>
      </div>

      {/* 历史筛选 */}
      {records.length > 0 && (
        <div className="chip-row" aria-label="按疼痛部位筛选">
          {availableTypes.map((type) => (
            <button
              type="button"
              key={type}
              className={`chip ${selectedType === type ? 'active' : ''}`}
              onClick={() => setSelectedType(type)}
            >
              {type !== '全部' && (
                <span
                  className="chip-dot"
                  style={{
                    background: selectedType === type ? 'currentColor' : getPainTypeColor(type),
                  }}
                />
              )}
              {type}
            </button>
          ))}
        </div>
      )}

      {/* 历史列表 */}
      {filteredRecords.length === 0 ? (
        <div className="card empty-state">
          <div style={{ fontSize: 15, fontWeight: 600 }}>
            {records.length === 0 ? '还没有疼痛记录' : `没有「${selectedType}」的历史记录`}
          </div>
          <div className="muted">
            {records.length === 0
              ? '下次头痛、经期痛、腰痛或运动后不舒服时，点上面按钮就能快速记一笔。'
              : '切换其他部位或补记一条新记录。'}
          </div>
          {records.length === 0 && (
            <button type="button" className="btn btn-soft" onClick={onLoadDemo} style={{ marginTop: 4 }}>
              <Sparkles size={15} /> 先填入几条示例数据看看统计效果
            </button>
          )}
        </div>
      ) : (
        <div className="record-list">
          {filteredRecords.map((item) => {
            const level = getIntensityLabel(item.intensity);
            return (
              <div
                className="record-item"
                key={item.id}
                onClick={() => onEditRecord(item)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => e.key === 'Enter' && onEditRecord(item)}
              >
                <div className="record-top">
                  <div className="record-type-wrap">
                    <span
                      className="chip-dot"
                      style={{ background: getPainTypeColor(item.painType), width: 10, height: 10 }}
                    />
                    <span className="record-type">{item.painType}</span>
                  </div>
                  <span className={`intensity-pill ${level.levelClass}`}>
                    {item.intensity} 分 · {level.label}
                  </span>
                </div>

                <div className="record-meta">
                  <span>
                    <Clock size={13} />
                    {formatShortDateTime(item.startTime)}
                  </span>
                  <span>持续 {formatDuration(item.durationMinutes)}</span>
                </div>

                {(item.medications.length > 0 || item.triggers.length > 0) && (
                  <div className="record-meds">
                    {item.medications.map((m) => (
                      <span className="mini-tag" key={m.name}>
                        <Pill size={11} style={{ verticalAlign: -1, marginRight: 3 }} />
                        {m.name}
                        {m.reliefMinutes ? ` · ${formatDuration(m.reliefMinutes)}缓解` : ''}
                      </span>
                    ))}
                    {item.triggers.map((t) => (
                      <span className="mini-tag" key={t}>
                        #{t}
                      </span>
                    ))}
                  </div>
                )}

                {item.note && <p className="record-note">{item.note}</p>}
              </div>
            );
          })}
        </div>
      )}
    </>
  );
};
