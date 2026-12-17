import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  FileText,
  ShieldCheck,
} from 'lucide-react';
import { getPainTypeColor, PainRecord, PeriodMode } from '../types';
import { buildDoctorSummaryText, buildPeriodSummary } from '../utils/analytics';
import { formatDuration } from '../utils/date';

interface SummaryViewProps {
  records: PainRecord[];
  onToast: (msg: string) => void;
}

export const SummaryView: React.FC<SummaryViewProps> = ({ records, onToast }) => {
  const [mode, setMode] = useState<PeriodMode>('month');
  const [offset, setOffset] = useState<number>(0);
  const [showDoctorPreview, setShowDoctorPreview] = useState(false);
  const [copied, setCopied] = useState(false);

  const summary = useMemo(
    () => buildPeriodSummary(records, mode, offset),
    [records, mode, offset]
  );

  const doctorText = useMemo(() => buildDoctorSummaryText(summary), [summary]);

  const maxBucketCount = useMemo(
    () => Math.max(1, ...summary.buckets.map((b) => b.count)),
    [summary.buckets]
  );

  const handleModeChange = (nextMode: PeriodMode) => {
    setMode(nextMode);
    setOffset(0);
  };

  const handleCopySummary = async () => {
    try {
      await navigator.clipboard.writeText(doctorText);
      setCopied(true);
      onToast('已复制就诊摘要，可直接发给医生');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setShowDoctorPreview(true);
      onToast('已展开摘要，请长按复制');
    }
  };

  return (
    <>
      {/* 周期切换卡片 */}
      <div className="card">
        <div className="segment">
          {(
            [
              { key: 'month', label: '月度总结' },
              { key: 'quarter', label: '季度总结' },
              { key: 'year', label: '年度总结' },
            ] as Array<{ key: PeriodMode; label: string }>
          ).map((item) => (
            <button
              type="button"
              key={item.key}
              className={mode === item.key ? 'active' : ''}
              onClick={() => handleModeChange(item.key)}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="period-nav">
          <button
            type="button"
            className="icon-btn"
            onClick={() => setOffset((o) => o - 1)}
            aria-label="上一周期"
          >
            <ChevronLeft size={16} /> 上一周期
          </button>
          <span className="period-label">{summary.range.label}</span>
          <button
            type="button"
            className="icon-btn"
            disabled={offset >= 0}
            onClick={() => setOffset((o) => Math.min(0, o + 1))}
            aria-label="下一周期"
            style={{ opacity: offset >= 0 ? 0.4 : 1 }}
          >
            下一周期 <ChevronRight size={16} />
          </button>
        </div>
      </div>

      {/* 核心指标 */}
      <div className="stat-grid">
        <div className="stat-box">
          <div className="stat-label">发作次数</div>
          <div className="stat-value">{summary.totalCount} 次</div>
          <div
            className={`stat-sub ${
              summary.countDeltaPercent !== null
                ? summary.countDeltaPercent > 0
                  ? 'up'
                  : summary.countDeltaPercent < 0
                  ? 'down'
                  : ''
                : ''
            }`}
          >
            {summary.countDeltaPercent !== null
              ? `较${summary.range.prevLabel} ${
                  summary.countDeltaPercent >= 0 ? '+' : ''
                }${summary.countDeltaPercent}%`
              : `${summary.range.prevLabel}无记录`}
          </div>
        </div>

        <div className="stat-box">
          <div className="stat-label">累计疼痛时长</div>
          <div className="stat-value" style={{ fontSize: 18 }}>
            {summary.totalMinutes > 0 ? formatDuration(summary.totalMinutes) : '0 分钟'}
          </div>
          <div className="stat-sub">
            平均单次 {summary.avgMinutes > 0 ? formatDuration(summary.avgMinutes) : '-'}
          </div>
        </div>

        <div className="stat-box">
          <div className="stat-label">平均痛感</div>
          <div className="stat-value">
            {summary.totalCount > 0 ? `${summary.avgIntensity} 分` : '-'}
          </div>
          <div className="stat-sub">
            {summary.totalCount > 0
              ? `最高 ${summary.maxIntensity} 分 · 重度 ${summary.severeCount} 次`
              : '满分 10 分'}
          </div>
        </div>

        <div className="stat-box">
          <div className="stat-label">用药 / 处理天数</div>
          <div className="stat-value">{summary.medicatedDays} 天</div>
          <div className="stat-sub">共 {summary.medicatedCount} 次记录含用药</div>
        </div>
      </div>

      {/* 异常趋势与健康预警 */}
      <div className="card">
        <div className="card-title">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            {summary.alerts.length > 0 ? (
              <AlertTriangle size={16} color="var(--danger)" />
            ) : (
              <ShieldCheck size={16} color="var(--accent)" />
            )}
            趋势与异常提醒
          </span>
        </div>

        {summary.totalCount === 0 ? (
          <div className="muted">本周期暂无记录，累积记录后这里会自动监测频次、时长与用药变化。</div>
        ) : summary.alerts.length === 0 ? (
          <div className="ok-box">
            本周期未检测到频次突增、时长显著拉长或止痛药使用过频的异常信号。
          </div>
        ) : (
          <div className="alert-list">
            {summary.alerts.map((alert) => (
              <div className={`alert-item ${alert.severity}`} key={alert.id}>
                <div className="alert-title">{alert.title}</div>
                <div className="alert-detail">{alert.detail}</div>
              </div>
            ))}
          </div>
        )}
        <div className="small-muted" style={{ marginTop: 10 }}>
          统计与提醒仅供自我观察参考，不能替代医生诊断。如出现突发剧痛、持续加重或伴随麻木、发热、视力异常，请尽快就医。
        </div>
      </div>

      {/* 走势图 */}
      {summary.totalCount > 0 && (
        <div className="card">
          <div className="card-title">
            <span>频次走势</span>
            <span className="small-muted">
              {mode === 'month' ? '按周段分布' : '按月分布'}
            </span>
          </div>
          <div className="bar-chart">
            <svg
              viewBox={`0 0 ${Math.max(320, summary.buckets.length * 42)} 150`}
              width="100%"
              height="150"
              role="img"
              aria-label="疼痛发作频次走势图"
            >
              {summary.buckets.map((bucket, idx) => {
                const slotWidth = Math.max(320, summary.buckets.length * 42) / summary.buckets.length;
                const barWidth = Math.min(26, slotWidth * 0.52);
                const x = idx * slotWidth + (slotWidth - barWidth) / 2;
                const maxBarHeight = 92;
                const barHeight =
                  bucket.count > 0 ? Math.max(8, (bucket.count / maxBucketCount) * maxBarHeight) : 3;
                const y = 114 - barHeight;
                const fill =
                  bucket.count === 0
                    ? 'var(--surface-muted)'
                    : bucket.avgIntensity >= 7
                    ? 'var(--danger)'
                    : 'var(--accent)';

                return (
                  <g key={bucket.label}>
                    {bucket.count > 0 && (
                      <text
                        x={x + barWidth / 2}
                        y={y - 6}
                        textAnchor="middle"
                        fontSize="11"
                        fill="var(--text-secondary)"
                      >
                        {bucket.count}
                      </text>
                    )}
                    <rect
                      x={x}
                      y={y}
                      width={barWidth}
                      height={barHeight}
                      rx="5"
                      fill={fill}
                    />
                    <text
                      x={x + barWidth / 2}
                      y={136}
                      textAnchor="middle"
                      fontSize="11"
                      fill="var(--text-muted)"
                    >
                      {bucket.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
          <div className="small-muted">深色柱表示该时段平均痛感达到 7 分以上（重度）。</div>
        </div>
      )}

      {/* 各部位分布 */}
      {summary.byType.length > 0 && (
        <div className="card">
          <div className="card-title">
            <span>各部位占比与特征</span>
          </div>
          <div className="breakdown-list">
            {summary.byType.map((item) => (
              <div className="breakdown-row" key={item.painType}>
                <div className="breakdown-head">
                  <span style={{ fontWeight: 600 }}>
                    {item.painType} · {item.count} 次（{item.ratio}%）
                  </span>
                  <span className="muted">
                    均 {formatDuration(item.avgDuration)} · {item.avgIntensity} 分
                  </span>
                </div>
                <div className="progress-track">
                  <div
                    className="progress-fill"
                    style={{
                      width: `${Math.max(6, item.ratio)}%`,
                      background: getPainTypeColor(item.painType),
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 用药与缓解效果 */}
      {summary.medications.length > 0 && (
        <div className="card">
          <div className="card-title">
            <span>用药与缓解效果</span>
            <span className="small-muted">帮你看哪种最管用</span>
          </div>
          <div>
            {summary.medications.map((m) => (
              <div className="med-row" key={m.name}>
                <div className="breakdown-head">
                  <span style={{ fontWeight: 600 }}>{m.name}</span>
                  <span className="muted">使用 {m.count} 次</span>
                </div>
                <div className="small-muted">
                  平均缓解时间：{m.avgReliefMinutes !== null ? formatDuration(m.avgReliefMinutes) : '未填'}
                  {' ｜ '}明显缓解 {m.effectiveCount} · 略有缓解 {m.partialCount} · 没起效 {m.noEffectCount}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 常见诱因 */}
      {summary.triggers.length > 0 && (
        <div className="card">
          <div className="card-title">
            <span>常见诱因排行</span>
          </div>
          <div className="chip-wrap">
            {summary.triggers.map((t) => (
              <span className="mini-tag" key={t.name} style={{ padding: '6px 10px', fontSize: 13 }}>
                #{t.name} · {t.count} 次
              </span>
            ))}
          </div>
        </div>
      )}

      {/* 就诊摘要 */}
      <div className="card">
        <div className="card-title">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <FileText size={16} /> 就诊摘要（给医生看）
          </span>
          <button
            type="button"
            className="btn btn-ghost"
            style={{ fontSize: 12 }}
            onClick={() => setShowDoctorPreview((v) => !v)}
          >
            {showDoctorPreview ? '收起预览' : '查看全文'}
          </button>
        </div>
        <div className="muted" style={{ marginBottom: 12 }}>
          把 {summary.range.label} 的频次、部位、时长和用药效果整理成一段简明文字，看病挂号时直接出示或发给医生。
        </div>
        <button type="button" className="btn btn-primary btn-block" onClick={handleCopySummary}>
          {copied ? <Check size={16} /> : <Copy size={16} />}
          {copied ? '已复制到剪贴板' : '一键复制就诊摘要'}
        </button>
        {showDoctorPreview && <div className="summary-preview">{doctorText}</div>}
      </div>
    </>
  );
};
