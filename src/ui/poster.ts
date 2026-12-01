import type { Lang } from './i18n';

export interface CyberPosterInput {
  lang: Lang;
  rangeLabel: string;
  metricLabel: string;
  metricValueText: string;
  totalTokensText: string;
  cacheRatePct: number;
  savedMoneyText: string;
  costMoneyText: string;
  callsCountText: string;
  activeDaysText: string;
  streakText: string;
  peakHourText: string;
  hourTotals: number[];
  topModels: Array<{ name: string; pool: string; valueText: string; sharePct: number }>;
  topScenarios: Array<{ label: string; sharePct: number; color: string }>;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function truncateFit(ctx: CanvasRenderingContext2D, text: string, maxW: number): string {
  if (ctx.measureText(text).width <= maxW) return text;
  let out = text;
  while (out.length > 2 && ctx.measureText(out + '…').width > maxW) {
    out = out.slice(0, -1);
  }
  return out + '…';
}

export function renderCyberPosterDataUrl(input: CyberPosterInput): string {
  const W = 1080;
  const H = 1440;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  const isEn = input.lang === 'en';
  const fontSans = '"Segoe UI", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
  const fontMono = '"Cascadia Code", "JetBrains Mono", Consolas, monospace';

  // 1. Background gradient + subtle cyber grid + neon radial glows
  const bgGrad = ctx.createLinearGradient(0, 0, W, H);
  bgGrad.addColorStop(0, '#050311');
  bgGrad.addColorStop(0.5, '#09071e');
  bgGrad.addColorStop(1, '#04020d');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  const glow1 = ctx.createRadialGradient(180, 180, 10, 180, 180, 520);
  glow1.addColorStop(0, 'rgba(0, 240, 255, 0.16)');
  glow1.addColorStop(1, 'rgba(0, 240, 255, 0)');
  ctx.fillStyle = glow1;
  ctx.fillRect(0, 0, W, H);

  const glow2 = ctx.createRadialGradient(920, 1180, 10, 920, 1180, 560);
  glow2.addColorStop(0, 'rgba(255, 46, 147, 0.16)');
  glow2.addColorStop(1, 'rgba(255, 46, 147, 0)');
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = 'rgba(0, 240, 255, 0.045)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= W; x += 40) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
  }
  for (let y = 0; y <= H; y += 40) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
  }

  // Outer HUD frame
  drawRoundedRect(ctx, 32, 32, W - 64, H - 64, 24);
  ctx.strokeStyle = 'rgba(0, 240, 255, 0.28)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Top laser bar
  const topLaser = ctx.createLinearGradient(60, 32, W - 60, 32);
  topLaser.addColorStop(0, '#00f0ff');
  topLaser.addColorStop(0.5, '#b16dff');
  topLaser.addColorStop(1, '#ff2e93');
  ctx.fillStyle = topLaser;
  drawRoundedRect(ctx, 64, 30, W - 128, 5, 3);
  ctx.fill();

  // 2. Header + Vector Antigravity Emblem
  drawRoundedRect(ctx, 68, 72, 64, 64, 16);
  ctx.fillStyle = 'rgba(13, 12, 34, 0.9)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(0, 240, 255, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.save();
  ctx.translate(76, 80);
  ctx.scale(2, 2);
  const logoGrad = ctx.createLinearGradient(2, 21, 22, 3);
  logoGrad.addColorStop(0, '#00f0ff');
  logoGrad.addColorStop(0.48, '#60a5fa');
  logoGrad.addColorStop(1, '#ff2e93');
  ctx.fillStyle = logoGrad;
  const agPath = new Path2D('M19.94 20.59c1.09.82 2.73.27 1.23-1.23C16.67 15 17.62 3 12.03 3S7.39 15 2.89 19.36c-1.64 1.64.14 2.05 1.23 1.23c4.23-2.86 3.95-7.91 7.91-7.91s3.68 5.05 7.91 7.91');
  ctx.fill(agPath);
  ctx.restore();

  ctx.fillStyle = '#00f0ff';
  ctx.font = `700 18px ${fontMono}`;
  ctx.fillText('ANTIGRAVITY TOKENPANEL · CYBER TELEMETRY', 152, 95);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `800 40px ${fontSans}`;
  ctx.fillText(isEn ? 'CYBER AI CODING REPORT' : '赛博 AI 编程战报', 152, 137);

  // Pills under header
  const tagRange = `${isEn ? 'WINDOW' : '周期'}: ${input.rangeLabel}`;
  const tagLocal = isEn ? '100% LOCAL READ-ONLY' : '100% 本机只读实测 · 隐私脱敏';
  let pillX = 68;
  for (const [txt, color, bg] of [
    [tagRange, '#00f0ff', 'rgba(0, 240, 255, 0.12)'],
    [tagLocal, '#00f5a0', 'rgba(0, 245, 160, 0.12)']
  ] as const) {
    ctx.font = `600 17px ${fontMono}`;
    const pw = ctx.measureText(txt).width + 28;
    drawRoundedRect(ctx, pillX, 164, pw, 34, 8);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.fillText(txt, pillX + 14, 187);
    pillX += pw + 12;
  }

  // 3. Hero Big KPI Cards (2x2 Grid + 1 Highlight Banner)
  const kpiCards = [
    {
      code: 'TOKEN_01',
      title: input.metricLabel,
      val: input.metricValueText,
      sub: `${isEn ? 'Total Raw' : '总消耗'}: ${input.totalTokensText}`,
      color: '#ff2e93',
      border: 'rgba(255, 46, 147, 0.45)'
    },
    {
      code: 'CACHE_02',
      title: isEn ? 'Cache Hit Rate' : '平均缓存命中率',
      val: `${input.cacheRatePct.toFixed(1)}%`,
      sub: isEn ? 'Prompt Cache Efficiency' : '提示词缓存复用效率',
      color: '#00f0ff',
      border: 'rgba(0, 240, 255, 0.45)'
    },
    {
      code: 'SAVED_03',
      title: isEn ? 'Est. Cache Savings' : '缓存预估已节省',
      val: input.savedMoneyText,
      sub: `${isEn ? 'Est. API Cost' : 'API 参考费用'}: ${input.costMoneyText}`,
      color: '#00f5a0',
      border: 'rgba(0, 245, 160, 0.5)'
    },
    {
      code: 'CADENCE_04',
      title: isEn ? 'Calls & Active Days' : '调用频次 & 活跃天数',
      val: input.callsCountText,
      sub: `${input.activeDaysText} · ${input.streakText}`,
      color: '#ffd23f',
      border: 'rgba(255, 210, 63, 0.45)'
    }
  ];

  const cardW = 458;
  const cardH = 176;
  kpiCards.forEach((c, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = 68 + col * (cardW + 28);
    const y = 228 + row * (cardH + 22);

    drawRoundedRect(ctx, x, y, cardW, cardH, 16);
    ctx.fillStyle = 'rgba(13, 12, 34, 0.92)';
    ctx.fill();
    ctx.strokeStyle = c.border;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Top accent bar inside card
    ctx.fillStyle = c.color;
    drawRoundedRect(ctx, x + 22, y + 18, 42, 4, 2);
    ctx.fill();

    ctx.fillStyle = '#94a3b8';
    ctx.font = `700 15px ${fontMono}`;
    ctx.fillText(c.code, x + 76, y + 26);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = `600 20px ${fontSans}`;
    ctx.fillText(c.title, x + 24, y + 60);

    ctx.fillStyle = c.color;
    ctx.font = `800 50px ${fontMono}`;
    ctx.fillText(truncateFit(ctx, c.val, cardW - 48), x + 24, y + 120);

    ctx.fillStyle = '#94a3b8';
    ctx.font = `500 17px ${fontMono}`;
    ctx.fillText(truncateFit(ctx, c.sub, cardW - 48), x + 24, y + 154);
  });

  // 4. Top 3 Models Panel
  const modelY = 632;
  drawRoundedRect(ctx, 68, modelY, W - 136, 266, 16);
  ctx.fillStyle = 'rgba(13, 12, 34, 0.9)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(0, 240, 255, 0.25)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 23px ${fontSans}`;
  ctx.fillText(isEn ? 'TOP MODELS' : '主力模型分布 TOP 3', 96, modelY + 42);

  const modelsToDraw = input.topModels.slice(0, 3);
  if (modelsToDraw.length === 0) {
    ctx.fillStyle = '#64748b';
    ctx.font = `500 18px ${fontSans}`;
    ctx.fillText(isEn ? 'No model records in window' : '当前时间窗暂无模型记录', 96, modelY + 120);
  } else {
    modelsToDraw.forEach((m, i) => {
      const ry = modelY + 76 + i * 58;
      ctx.fillStyle = '#e2e8f0';
      ctx.font = `600 19px ${fontSans}`;
      ctx.fillText(truncateFit(ctx, m.name, 480), 96, ry);

      ctx.fillStyle = '#00f0ff';
      ctx.font = `700 19px ${fontMono}`;
      const statStr = `${m.valueText}  (${m.sharePct.toFixed(1)}%)`;
      const sw = ctx.measureText(statStr).width;
      ctx.fillText(statStr, W - 96 - sw, ry);

      const trackX = 96;
      const trackY = ry + 14;
      const trackW = W - 192;
      drawRoundedRect(ctx, trackX, trackY, trackW, 10, 5);
      ctx.fillStyle = 'rgba(148, 163, 184, 0.16)';
      ctx.fill();

      const fillW = Math.max(12, (Math.min(100, Math.max(0, m.sharePct)) / 100) * trackW);
      const mg = ctx.createLinearGradient(trackX, trackY, trackX + fillW, trackY);
      if (m.pool === 'Claude & GPT') {
        mg.addColorStop(0, '#ff2e93');
        mg.addColorStop(1, '#b16dff');
      } else {
        mg.addColorStop(0, '#00f0ff');
        mg.addColorStop(1, '#00f5a0');
      }
      drawRoundedRect(ctx, trackX, trackY, fillW, 10, 5);
      ctx.fillStyle = mg;
      ctx.fill();
    });
  }

  // 5. 24-Hour Coding Rhythm Bars
  const hourY = 924;
  drawRoundedRect(ctx, 68, hourY, W - 136, 260, 16);
  ctx.fillStyle = 'rgba(13, 12, 34, 0.9)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(177, 109, 255, 0.3)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 23px ${fontSans}`;
  ctx.fillText(isEn ? '24H CODING RHYTHM' : '24 小时时段节律', 96, hourY + 42);

  ctx.fillStyle = '#ffd23f';
  ctx.font = `700 18px ${fontMono}`;
  const peakStr = `${isEn ? 'PEAK' : '高峰'}: ${input.peakHourText}`;
  ctx.fillText(peakStr, W - 96 - ctx.measureText(peakStr).width, hourY + 42);

  const hMax = Math.max(...input.hourTotals, 1);
  let hPeakIdx = 0;
  input.hourTotals.forEach((v, idx) => {
    if (v > (input.hourTotals[hPeakIdx] || 0)) hPeakIdx = idx;
  });
  const chartX = 96;
  const chartBottom = hourY + 212;
  const chartMaxH = 128;
  const slotW = (W - 192) / 24;
  const bW = slotW * 0.62;

  for (let h = 0; h < 24; h++) {
    const val = input.hourTotals[h] || 0;
    const bh = val > 0 ? Math.max(8, (val / hMax) * chartMaxH) : 4;
    const bx = chartX + h * slotW + (slotW - bW) / 2;
    const by = chartBottom - bh;
    const isPeak = val > 0 && h === hPeakIdx;

    if (val <= 0) {
      ctx.fillStyle = 'rgba(148, 163, 184, 0.16)';
    } else if (isPeak) {
      const hg = ctx.createLinearGradient(0, by, 0, chartBottom);
      hg.addColorStop(0, '#ffd23f');
      hg.addColorStop(1, '#ff2e93');
      ctx.fillStyle = hg;
    } else {
      const hg = ctx.createLinearGradient(0, by, 0, chartBottom);
      hg.addColorStop(0, '#00f0ff');
      hg.addColorStop(1, 'rgba(177, 109, 255, 0.55)');
      ctx.fillStyle = hg;
    }
    drawRoundedRect(ctx, bx, by, bW, bh, 4);
    ctx.fill();

    if (h % 3 === 0 || isPeak) {
      ctx.fillStyle = isPeak ? '#ffd23f' : '#64748b';
      ctx.font = `600 14px ${fontMono}`;
      const lbl = String(h).padStart(2, '0');
      const lw = ctx.measureText(lbl).width;
      ctx.fillText(lbl, bx + bW / 2 - lw / 2, chartBottom + 24);
    }
  }

  // 6. Scenarios + Open-Source Watermark Footer
  const scenY = 1208;
  drawRoundedRect(ctx, 68, scenY, W - 136, 102, 16);
  ctx.fillStyle = 'rgba(13, 12, 34, 0.88)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(0, 245, 160, 0.28)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#94a3b8';
  ctx.font = `700 16px ${fontMono}`;
  ctx.fillText(isEn ? 'SCENARIO MIX' : '使用场景分布', 96, scenY + 34);

  let sx = 96;
  input.topScenarios.slice(0, 3).forEach((s) => {
    const labelTxt = `${s.label} ${s.sharePct.toFixed(1)}%`;
    ctx.font = `600 17px ${fontSans}`;
    const sw = ctx.measureText(labelTxt).width + 32;
    if (sx + sw > W - 90) return;
    drawRoundedRect(ctx, sx, scenY + 48, sw, 36, 8);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
    ctx.fill();
    ctx.strokeStyle = s.color;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(labelTxt, sx + 16, scenY + 72);
    sx += sw + 14;
  });

  // Footer
  ctx.fillStyle = '#94a3b8';
  ctx.font = `600 17px ${fontMono}`;
  ctx.fillText('github.com/zhanglitai007-lang/antigravity-tokenpanel', 68, 1362);

  const dateTag = new Date().toISOString().slice(0, 10);
  const footRight = `MIT Open Source · Zero-Dep MCP App · ${dateTag}`;
  ctx.fillStyle = '#00f0ff';
  ctx.fillText(footRight, W - 68 - ctx.measureText(footRight).width, 1362);

  return canvas.toDataURL('image/png');
}
