import { PainRecord, PeriodMode } from '../types';
import { computeElapsedMinutes, formatDayKey, formatDuration } from './date';

export interface PeriodRange {
  mode: PeriodMode;
  label: string;
  start: Date;
  end: Date; // exclusive
  prevStart: Date;
  prevEnd: Date; // exclusive
  prevLabel: string;
}

export interface TypeBreakdown {
  painType: string;
  count: number;
  ratio: number;
  avgDuration: number;
  avgIntensity: number;
  totalDuration: number;
}

export interface MedicationStat {
  name: string;
  count: number;
  avgReliefMinutes: number | null;
  effectiveCount: number;
  partialCount: number;
  noEffectCount: number;
}

export interface TriggerStat {
  name: string;
  count: number;
}

export interface ChartBucket {
  label: string;
  count: number;
  avgIntensity: number;
}

export interface HealthAlert {
  id: string;
  severity: 'high' | 'medium';
  title: string;
  detail: string;
}

export interface PeriodSummary {
  range: PeriodRange;
  totalCount: number;
  prevCount: number;
  countDeltaPercent: number | null;
  totalMinutes: number;
  avgMinutes: number;
  avgIntensity: number;
  maxIntensity: number;
  severeCount: number;
  medicatedCount: number;
  medicatedDays: number;
  byType: TypeBreakdown[];
  medications: MedicationStat[];
  triggers: TriggerStat[];
  buckets: ChartBucket[];
  alerts: HealthAlert[];
  records: PainRecord[];
}

export function getPeriodRange(mode: PeriodMode, offset: number, baseDate = new Date()): PeriodRange {
  const year = baseDate.getFullYear();
  const month = baseDate.getMonth();

  if (mode === 'month') {
    const start = new Date(year, month + offset, 1, 0, 0, 0, 0);
    const end = new Date(year, month + offset + 1, 1, 0, 0, 0, 0);
    const prevStart = new Date(year, month + offset - 1, 1, 0, 0, 0, 0);
    const prevEnd = new Date(start);
    return {
      mode,
      label: `${start.getFullYear()}年${start.getMonth() + 1}月`,
      prevLabel: `${prevStart.getFullYear()}年${prevStart.getMonth() + 1}月`,
      start,
      end,
      prevStart,
      prevEnd,
    };
  }

  if (mode === 'quarter') {
    const currentQuarter = Math.floor(month / 3);
    const targetTotalQuarters = year * 4 + currentQuarter + offset;
    const targetYear = Math.floor(targetTotalQuarters / 4);
    const targetQuarter = ((targetTotalQuarters % 4) + 4) % 4;
    const start = new Date(targetYear, targetQuarter * 3, 1, 0, 0, 0, 0);
    const end = new Date(targetYear, targetQuarter * 3 + 3, 1, 0, 0, 0, 0);

    const prevTotal = targetTotalQuarters - 1;
    const prevYear = Math.floor(prevTotal / 4);
    const prevQuarter = ((prevTotal % 4) + 4) % 4;
    const prevStart = new Date(prevYear, prevQuarter * 3, 1, 0, 0, 0, 0);
    const prevEnd = new Date(start);

    return {
      mode,
      label: `${targetYear}年第${targetQuarter + 1}季度`,
      prevLabel: `${prevYear}年第${prevQuarter + 1}季度`,
      start,
      end,
      prevStart,
      prevEnd,
    };
  }

  const targetYear = year + offset;
  const start = new Date(targetYear, 0, 1, 0, 0, 0, 0);
  const end = new Date(targetYear + 1, 0, 1, 0, 0, 0, 0);
  const prevStart = new Date(targetYear - 1, 0, 1, 0, 0, 0, 0);
  const prevEnd = new Date(start);
  return {
    mode,
    label: `${targetYear}年`,
    prevLabel: `${targetYear - 1}年`,
    start,
    end,
    prevStart,
    prevEnd,
  };
}

function getRecordDuration(r: PainRecord): number {
  if (typeof r.durationMinutes === 'number' && r.durationMinutes > 0) {
    return r.durationMinutes;
  }
  if (r.endTime) {
    return computeElapsedMinutes(r.startTime, r.endTime);
  }
  if (r.status === 'ongoing') {
    return computeElapsedMinutes(r.startTime);
  }
  return 0;
}

function buildChartBuckets(records: PainRecord[], range: PeriodRange): ChartBucket[] {
  if (range.mode === 'month') {
    // 按 5 个时间段分组（1-7, 8-14, 15-21, 22-28, 29-月底）在手机上清晰不挤
    const lastDay = new Date(range.end.getTime() - 86400000).getDate();
    const groups = [
      { label: '1-7日', from: 1, to: 7 },
      { label: '8-14日', from: 8, to: 14 },
      { label: '15-21日', from: 15, to: 21 },
      { label: '22-28日', from: 22, to: 28 },
    ];
    if (lastDay >= 29) {
      groups.push({ label: `29-${lastDay}日`, from: 29, to: lastDay });
    }
    return groups.map((g) => {
      const matched = records.filter((r) => {
        const d = new Date(r.startTime).getDate();
        return d >= g.from && d <= g.to;
      });
      const avgIntensity =
        matched.length > 0
          ? matched.reduce((sum, r) => sum + r.intensity, 0) / matched.length
          : 0;
      return { label: g.label, count: matched.length, avgIntensity };
    });
  }

  if (range.mode === 'quarter') {
    const startMonth = range.start.getMonth();
    return [0, 1, 2].map((i) => {
      const m = startMonth + i;
      const matched = records.filter((r) => new Date(r.startTime).getMonth() === m);
      const avgIntensity =
        matched.length > 0
          ? matched.reduce((sum, r) => sum + r.intensity, 0) / matched.length
          : 0;
      return { label: `${m + 1}月`, count: matched.length, avgIntensity };
    });
  }

  return Array.from({ length: 12 }, (_, m) => {
    const matched = records.filter((r) => new Date(r.startTime).getMonth() === m);
    const avgIntensity =
      matched.length > 0
        ? matched.reduce((sum, r) => sum + r.intensity, 0) / matched.length
        : 0;
    return { label: `${m + 1}月`, count: matched.length, avgIntensity };
  });
}

function isOralPainkiller(name: string): boolean {
  const nonOralKeywords = ['热敷', '暖宝宝', '贴膏', '按摩', '冰敷', '拉伸', '休息'];
  return !nonOralKeywords.some((kw) => name.includes(kw));
}

export function buildPeriodSummary(
  allActiveRecords: PainRecord[],
  mode: PeriodMode,
  offset: number
): PeriodSummary {
  const range = getPeriodRange(mode, offset);
  const inRange = (r: PainRecord, start: Date, end: Date) => {
    const t = new Date(r.startTime).getTime();
    return t >= start.getTime() && t < end.getTime();
  };

  const records = allActiveRecords.filter((r) => inRange(r, range.start, range.end));
  const prevRecords = allActiveRecords.filter((r) => inRange(r, range.prevStart, range.prevEnd));

  const totalCount = records.length;
  const prevCount = prevRecords.length;
  const countDeltaPercent =
    prevCount > 0 ? Math.round(((totalCount - prevCount) / prevCount) * 100) : null;

  const durations = records.map(getRecordDuration).filter((d) => d > 0);
  const totalMinutes = durations.reduce((a, b) => a + b, 0);
  const avgMinutes = durations.length > 0 ? Math.round(totalMinutes / durations.length) : 0;

  const avgIntensity =
    totalCount > 0
      ? Number((records.reduce((s, r) => s + r.intensity, 0) / totalCount).toFixed(1))
      : 0;
  const maxIntensity = totalCount > 0 ? Math.max(...records.map((r) => r.intensity)) : 0;
  const severeCount = records.filter((r) => r.intensity >= 7).length;

  const medicatedRecords = records.filter((r) => r.medications.length > 0);
  const medicatedDaysSet = new Set(medicatedRecords.map((r) => formatDayKey(r.startTime)));

  // 部位统计
  const typeMap = new Map<string, PainRecord[]>();
  for (const r of records) {
    const list = typeMap.get(r.painType) || [];
    list.push(r);
    typeMap.set(r.painType, list);
  }
  const byType: TypeBreakdown[] = Array.from(typeMap.entries())
    .map(([painType, list]) => {
      const ds = list.map(getRecordDuration).filter((d) => d > 0);
      const totalDuration = ds.reduce((a, b) => a + b, 0);
      const avgDuration = ds.length > 0 ? Math.round(totalDuration / ds.length) : 0;
      const avgInt = Number((list.reduce((s, r) => s + r.intensity, 0) / list.length).toFixed(1));
      return {
        painType,
        count: list.length,
        ratio: totalCount > 0 ? Math.round((list.length / totalCount) * 100) : 0,
        avgDuration,
        avgIntensity: avgInt,
        totalDuration,
      };
    })
    .sort((a, b) => b.count - a.count);

  // 用药统计
  const medMap = new Map<
    string,
    { count: number; reliefs: number[]; yes: number; partial: number; no: number }
  >();
  for (const r of records) {
    for (const m of r.medications) {
      const name = m.name.trim();
      if (!name) continue;
      const stat = medMap.get(name) || { count: 0, reliefs: [], yes: 0, partial: 0, no: 0 };
      stat.count += 1;
      if (typeof m.reliefMinutes === 'number' && m.reliefMinutes > 0) {
        stat.reliefs.push(m.reliefMinutes);
      }
      if (m.effective === 'yes') stat.yes += 1;
      if (m.effective === 'partial') stat.partial += 1;
      if (m.effective === 'no') stat.no += 1;
      medMap.set(name, stat);
    }
  }
  const medications: MedicationStat[] = Array.from(medMap.entries())
    .map(([name, s]) => ({
      name,
      count: s.count,
      avgReliefMinutes:
        s.reliefs.length > 0
          ? Math.round(s.reliefs.reduce((a, b) => a + b, 0) / s.reliefs.length)
          : null,
      effectiveCount: s.yes,
      partialCount: s.partial,
      noEffectCount: s.no,
    }))
    .sort((a, b) => b.count - a.count);

  // 诱因统计
  const triggerMap = new Map<string, number>();
  for (const r of records) {
    for (const t of r.triggers) {
      triggerMap.set(t, (triggerMap.get(t) || 0) + 1);
    }
  }
  const triggers: TriggerStat[] = Array.from(triggerMap.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);

  const buckets = buildChartBuckets(records, range);

  // 异常与趋势预警规则
  const alerts: HealthAlert[] = [];

  // 1. 整体频次环比显著升高
  if (prevCount >= 2 && totalCount >= 3 && countDeltaPercent !== null && countDeltaPercent >= 50) {
    alerts.push({
      id: 'freq-surge',
      severity: 'high',
      title: '发作频次比上一周期明显上升',
      detail: `${range.label}共记录 ${totalCount} 次，比${range.prevLabel}（${prevCount} 次）增加了 ${countDeltaPercent}%。建议关注近期作息、压力或身体负荷变化。`,
    });
  }

  // 2. 头痛频次或止痛药使用天数偏高（按月换算）
  const monthFactor = mode === 'month' ? 1 : mode === 'quarter' ? 3 : 12;
  const headacheRecords = records.filter(
    (r) => r.painType.includes('头痛') || r.painType.includes('偏头')
  );
  if (headacheRecords.length >= 8 * monthFactor) {
    alerts.push({
      id: 'headache-frequent',
      severity: 'high',
      title: '头痛发作偏频繁',
      detail: `${range.label}头痛/偏头痛共 ${headacheRecords.length} 次（月均约 ${(
        headacheRecords.length / monthFactor
      ).toFixed(1)} 次）。如果连续数月如此，建议去神经内科排查原因。`,
    });
  }

  const oralMedDays = new Set(
    records
      .filter((r) => r.medications.some((m) => isOralPainkiller(m.name)))
      .map((r) => formatDayKey(r.startTime))
  ).size;
  if (oralMedDays >= 10 * monthFactor) {
    alerts.push({
      id: 'med-overuse',
      severity: 'high',
      title: '止痛药服用天数偏多',
      detail: `${range.label}有 ${oralMedDays} 天服用了止痛药（月均约 ${(
        oralMedDays / monthFactor
      ).toFixed(1)} 天）。长期频繁吃止痛药可能引起药物过度使用性头痛或伤胃，建议咨询医生调整方案。`,
    });
  }

  // 3. 重度疼痛（>=7分）增多
  if (severeCount >= 3 * monthFactor) {
    alerts.push({
      id: 'severe-pain',
      severity: 'high',
      title: '重度疼痛次数较多',
      detail: `${range.label}出现 ${severeCount} 次 7 分及以上的重度疼痛（最高 ${maxIntensity} 分）。若伴随恶心、视物模糊、麻木或影响睡眠，请及时就医。`,
    });
  }

  // 4. 某部位平均持续时间较上周期显著拉长
  const prevTypeMap = new Map<string, PainRecord[]>();
  for (const r of prevRecords) {
    const list = prevTypeMap.get(r.painType) || [];
    list.push(r);
    prevTypeMap.set(r.painType, list);
  }
  for (const item of byType) {
    const prevList = prevTypeMap.get(item.painType);
    if (!prevList || prevList.length < 2 || item.count < 2) continue;
    const prevDs = prevList.map(getRecordDuration).filter((d) => d > 0);
    if (prevDs.length === 0) continue;
    const prevAvg = Math.round(prevDs.reduce((a, b) => a + b, 0) / prevDs.length);
    if (prevAvg >= 30 && item.avgDuration >= 120 && item.avgDuration >= prevAvg * 1.4) {
      alerts.push({
        id: `duration-grow-${item.painType}`,
        severity: 'medium',
        title: `${item.painType}单次持续时间变长`,
        detail: `平均每次持续 ${formatDuration(item.avgDuration)}，较上一周期（${formatDuration(
          prevAvg
        )}）延长明显。`,
      });
    }
  }

  // 5. 单一部位在 14 天内密集发作（>= 4 次）
  for (const [painType, list] of typeMap.entries()) {
    if (list.length < 4) continue;
    const sortedTimes = list
      .map((r) => new Date(r.startTime).getTime())
      .sort((a, b) => a - b);
    let hasCluster = false;
    for (let i = 0; i <= sortedTimes.length - 4; i += 1) {
      if (sortedTimes[i + 3] - sortedTimes[i] <= 14 * 86400000) {
        hasCluster = true;
        break;
      }
    }
    if (hasCluster) {
      alerts.push({
        id: `cluster-${painType}`,
        severity: 'medium',
        title: `${painType}存在短期密集发作`,
        detail: `${range.label}内出现过 14 天内连续发作至少 4 次的情况，可结合当时诱因排查是否身体负荷过重。`,
      });
    }
  }

  // 6. 某药物近期效果不佳
  for (const med of medications) {
    if (med.count >= 2 && med.noEffectCount >= Math.ceil(med.count / 2)) {
      alerts.push({
        id: `med-weak-${med.name}`,
        severity: 'medium',
        title: `${med.name}缓解效果偏弱`,
        detail: `本周期使用 ${med.count} 次，其中 ${med.noEffectCount} 次标记为「没起效」。就诊时可告知医生评估是否换药。`,
      });
    }
  }

  return {
    range,
    totalCount,
    prevCount,
    countDeltaPercent,
    totalMinutes,
    avgMinutes,
    avgIntensity,
    maxIntensity,
    severeCount,
    medicatedCount: medicatedRecords.length,
    medicatedDays: medicatedDaysSet.size,
    byType,
    medications,
    triggers,
    buckets,
    alerts,
    records,
  };
}

export function buildDoctorSummaryText(summary: PeriodSummary): string {
  const lines: string[] = [];
  lines.push(`【疼痛自我记录摘要｜${summary.range.label}】`);

  if (summary.totalCount === 0) {
    lines.push('本周期暂无疼痛记录。');
    return lines.join('\n');
  }

  const deltaText =
    summary.countDeltaPercent !== null
      ? `（较${summary.range.prevLabel}${summary.countDeltaPercent >= 0 ? '增加' : '减少'}${Math.abs(
          summary.countDeltaPercent
        )}%）`
      : '';
  lines.push(
    `1. 总体情况：共发作 ${summary.totalCount} 次${deltaText}，累计持续约 ${formatDuration(
      summary.totalMinutes
    )}，平均单次 ${formatDuration(summary.avgMinutes)}，平均痛感 ${summary.avgIntensity}/10 分（最高 ${
      summary.maxIntensity
    } 分，7分以上重度 ${summary.severeCount} 次）。`
  );

  lines.push('2. 部位分布：');
  for (const item of summary.byType) {
    lines.push(
      `   - ${item.painType}：${item.count} 次（占 ${item.ratio}%），平均持续 ${formatDuration(
        item.avgDuration
      )}，平均痛感 ${item.avgIntensity} 分`
    );
  }

  if (summary.medications.length > 0) {
    lines.push(`3. 用药与缓解（共 ${summary.medicatedDays} 天使用过缓解措施/药物）：`);
    for (const m of summary.medications) {
      const reliefText =
        m.avgReliefMinutes !== null ? `，平均约 ${formatDuration(m.avgReliefMinutes)} 缓解` : '';
      lines.push(
        `   - ${m.name}：使用 ${m.count} 次${reliefText}（明显缓解 ${m.effectiveCount} / 略有缓解 ${m.partialCount} / 没起效 ${m.noEffectCount}）`
      );
    }
  } else {
    lines.push('3. 用药与缓解：本周期未记录用药。');
  }

  if (summary.triggers.length > 0) {
    const topTriggers = summary.triggers
      .slice(0, 5)
      .map((t) => `${t.name}(${t.count}次)`)
      .join('、');
    lines.push(`4. 常见伴随诱因：${topTriggers}。`);
  }

  if (summary.alerts.length > 0) {
    lines.push('5. 重点关注变化：');
    for (const alert of summary.alerts) {
      lines.push(`   - ${alert.title}：${alert.detail}`);
    }
  }

  return lines.join('\n');
}
