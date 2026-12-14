(function (global) {
  'use strict';
  var S = global.Schedule;
  var SHIFT = S.SHIFT;
  var WEEK_CN = ['日', '一', '二', '三', '四', '五', '六'];
  var FG_NONE = { '值班': '#2F7D4F', '下夜班': '#6f7d95', '白班': '#51627c', '门诊': '#C0556A', '休息': '#c7d1e1' };
  var WEEKEND_RED = '#C0392B';
  var COL = {
    card: '#ffffff', text: '#1e2b45', text2: '#55647d', muted: '#8f9db5',
    primary: '#2563eb', primaryWeak: '#eaf2ff',
    bgTop: '#f7fbff', bgBottom: '#e9f2fe'
  };
  var FONT = '"PingFang SC","HarmonyOS Sans SC","Noto Sans CJK SC","Microsoft YaHei",sans-serif';

  function lbl(v) { return (S.labelOf ? S.labelOf(v) : v); }
  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  function ymd(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function sc(v, s) { return Math.round(v * s); }
  function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function text(ctx, t, x, y, size, color, align, weight) {
    ctx.font = (weight || 'normal') + ' ' + Math.max(8, Math.round(size)) + 'px ' + FONT;
    ctx.fillStyle = color;
    ctx.textAlign = align || 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(t, x, y);
  }
  function styleFor(sh) {
    var c = S.colorFor ? S.colorFor(sh) : null;
    if (c) { return { bg: c.bg, fg: c.fg }; }
    return { bg: null, fg: FG_NONE[sh] || '#6b7a92' };
  }
  function makeCanvas(w, h) {
    var c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }
  function paintBg(ctx, w, h) {
    var g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, COL.bgTop);
    g.addColorStop(1, COL.bgBottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
  function people() {
    var arr = [];
    var i;
    for (i = 0; i < S.config.directors.length; i++) { arr.push({ name: S.config.directors[i], director: true }); }
    for (i = 0; i < S.config.roster.length; i++) { arr.push({ name: S.config.roster[i], director: false }); }
    return arr;
  }
  function legendItems() {
    return [
      { sw: styleFor(SHIFT.DUTY), label: lbl(SHIFT.DUTY) },
      { sw: styleFor(SHIFT.CLINIC), label: lbl(SHIFT.CLINIC) },
      { sw: styleFor(SHIFT.NIGHT), label: lbl(SHIFT.NIGHT) },
      { sw: styleFor(SHIFT.DAY), label: lbl(SHIFT.DAY) },
      { sw: styleFor(SHIFT.REST), label: lbl(SHIFT.REST) }
    ];
  }
  function drawLegend(ctx, x, y, size) {
    var gap = size * 1.5;
    var cx = x;
    var items = legendItems();
    for (var i = 0; i < items.length; i++) {
      if (items[i].sw.bg) {
        roundRect(ctx, cx, y - size * 0.5, size * 1.6, size * 1.1, size * 0.28);
        ctx.fillStyle = items[i].sw.bg;
        ctx.fill();
        cx += size * 2.1;
      }
      text(ctx, items[i].label, cx, y, size, items[i].sw.fg, 'left', '500');
      ctx.font = '500 ' + Math.round(size) + 'px ' + FONT;
      cx += ctx.measureText(items[i].label).width + gap;
    }
  }
  function legendNote(ctx, x, y, size, align) {
    text(ctx, '值=值班　门=门诊　下夜=下夜班　白=白班　休=休息', x, y, size, COL.muted, align || 'left', '400');
  }
  function headerNote(ctx, x, y, size, align) {
    text(ctx, '周末/节假日仅保留「' + lbl(SHIFT.DUTY) + '」与「' + lbl(SHIFT.NIGHT) + '」', x, y, size, COL.muted, align || 'right', '400');
  }
  function exportTime() {
    return '导出时间 ' + new Date().toLocaleString('zh-CN') + ' · ' + (S.config.departmentName || '科室排班');
  }

  function wp(s) {
    return {
      pad: 11 * s, titleH: 28 * s, headH: 50 * s, rowH: 45 * s, nameW: 124 * s,
      gap: Math.max(2, Math.round(2 * s)),
      fsTitle: 14 * s, fsDow: 17 * s, fsDate: 18 * s, fsHoliday: 11 * s,
      fsName: 16 * s, fsShift: 17 * s,
      radius: 8 * s, cardRadius: 13 * s
    };
  }
  function cardHeight(s) {
    var p = wp(s);
    var rows = people().length;
    return p.pad * 2 + p.titleH + p.headH + rows * p.rowH + (rows - 1) * p.gap;
  }
  function drawWeekCard(ctx, x, y, w, ws, s, todayKey) {
    var p = wp(s);
    var rows = people();
    var h = cardHeight(s);
    ctx.save();
    ctx.shadowColor = 'rgba(43,92,168,0.09)';
    ctx.shadowBlur = sc(14, s);
    ctx.shadowOffsetY = sc(5, s);
    roundRect(ctx, x, y, w, h, p.cardRadius);
    ctx.fillStyle = COL.card;
    ctx.fill();
    ctx.restore();

    var we = S.addDays(ws, 6);
    text(ctx, (ws.getMonth() + 1) + '月' + ws.getDate() + '日 — ' + (we.getMonth() + 1) + '月' + we.getDate() + '日', x + p.pad, y + p.pad + p.titleH / 2, p.fsTitle, COL.text2, 'left', '600');
    var days = [];
    var i;
    for (i = 0; i < 7; i++) { days.push(S.addDays(ws, i)); }
    if (todayKey && todayKey >= ymd(ws) && todayKey <= ymd(we)) {
      var bw = p.pad * 2 + sc(32, s);
      roundRect(ctx, x + w - p.pad - bw, y + p.pad + (p.titleH - sc(20, s)) / 2, bw, sc(20, s), sc(10, s));
      ctx.fillStyle = COL.primaryWeak;
      ctx.fill();
      text(ctx, '本周', x + w - p.pad - bw / 2, y + p.pad + p.titleH / 2, sc(11, s), COL.primary, 'center', '600');
    }
    var contentW = w - p.pad * 2;
    var cellW = (contentW - p.nameW - p.gap * 7) / 7;
    var headTop = y + p.pad + p.titleH;
    for (i = 0; i < 7; i++) {
      var day = days[i];
      var key = ymd(day);
      var cx = x + p.pad + p.nameW + p.gap + i * (cellW + p.gap) + cellW / 2;
      var hi = S.holidayInfo(key);
      var isWeekend = (day.getDay() === 0 || day.getDay() === 6);
      var dowColor = (hi && hi.isHoliday) ? COL.text : (isWeekend ? WEEKEND_RED : COL.muted);
      text(ctx, '周' + WEEK_CN[day.getDay()], cx, headTop + sc(14, s), p.fsDow, dowColor, 'center', '600');
      text(ctx, '' + day.getDate(), cx, headTop + sc(34, s), p.fsDate, (hi && hi.isHoliday) ? WEEKEND_RED : COL.text2, 'center', '700');
      var ltag = (global.LunarUtil ? global.LunarUtil.tag(key, hi && hi.isHoliday ? hi.name : '') : '');
      var subLine = (hi && hi.isHoliday) ? hi.name : '';
      if (ltag) { subLine = subLine ? (subLine + ' ' + ltag) : ltag; }
      if (subLine) { text(ctx, subLine, cx, headTop + sc(50, s), p.fsHoliday, (hi && hi.isHoliday) ? WEEKEND_RED : COL.muted, 'center', '500'); }
    }
    var assign = {};
    for (i = 0; i < 7; i++) { assign[ymd(days[i])] = S.assignmentFor(ymd(days[i])); }
    for (var r = 0; r < rows.length; r++) {
      var rowY = headTop + p.headH + r * (p.rowH + p.gap);
      text(ctx, rows[r].name, x + p.pad + sc(2, s), rowY + p.rowH / 2, p.fsName, rows[r].director ? COL.text2 : COL.text, 'left', '600');
      for (i = 0; i < 7; i++) {
        var k = ymd(days[i]);
        var shift = rows[r].director ? S.directorShiftFor(k) : assign[k].byName[rows[r].name];
        var st = styleFor(shift);
        var cellX = x + p.pad + p.nameW + p.gap + i * (cellW + p.gap);
        if (st.bg) {
          roundRect(ctx, cellX, rowY + sc(1, s), cellW, p.rowH - sc(2, s), p.radius);
          ctx.fillStyle = st.bg;
          ctx.fill();
        }
        text(ctx, lbl(shift), cellX + cellW / 2, rowY + p.rowH / 2, p.fsShift, st.fg, 'center', '600');
      }
    }
    return h;
  }

  function monthImage(date) {
    var s = 1.35;
    var W = 1080;
    var weeks = [];
    var first = new Date(date.getFullYear(), date.getMonth(), 1);
    var last = new Date(date.getFullYear(), date.getMonth() + 1, 0);
    var ws = S.weekStartOf(first);
    while (ws.getTime() <= last.getTime()) { weeks.push(ws); ws = S.addDays(ws, 7); }
    var headerH = 124;
    var gap = 12;
    var H = headerH + weeks.length * (cardHeight(s) + gap) + 72;
    var c = makeCanvas(W, H);
    var ctx = c.getContext('2d');
    paintBg(ctx, W, H);
    text(ctx, (S.config.departmentName || '科室排班'), 24, 38, 32, COL.text, 'left', '700');
    text(ctx, date.getFullYear() + '年' + (date.getMonth() + 1) + '月', 24, 72, 19, COL.text2, 'left', '500');
    text(ctx, '值班接力：' + S.succession().join(' → '), W - 24, 32, 13, COL.muted, 'right', '400');
    headerNote(ctx, W - 24, 58, 12, 'right');
    var y = headerH;
    var todayKey = ymd(new Date());
    for (var i = 0; i < weeks.length; i++) {
      y += drawWeekCard(ctx, 20, y, W - 40, weeks[i], s, todayKey) + gap;
    }
    drawLegend(ctx, 28, y + 20, 13);
    legendNote(ctx, W - 24, y + 20, 11, 'right');
    text(ctx, exportTime(), W - 24, H - 14, 11, COL.muted, 'right', '400');
    return c.toDataURL('image/png');
  }

  function weekImage(date) {
    var W = 1920;
    var H = 1080;
    var s = (H - 140 - 64) / cardHeight(1);
    var ws = S.weekStartOf(date);
    var c = makeCanvas(W, H);
    var ctx = c.getContext('2d');
    paintBg(ctx, W, H);
    text(ctx, (S.config.departmentName || '科室排班'), 44, 46, 38, COL.text, 'left', '700');
    text(ctx, '单周排班 · ' + ws.getFullYear() + '年' + (ws.getMonth() + 1) + '月', 44, 84, 20, COL.text2, 'left', '500');
    text(ctx, '值班接力：' + S.succession().join(' → '), W - 44, 44, 16, COL.muted, 'right', '400');
    headerNote(ctx, W - 44, 70, 14, 'right');
    drawWeekCard(ctx, 40, 112, W - 80, ws, s, ymd(new Date()));
    drawLegend(ctx, 48, H - 32, 16);
    legendNote(ctx, W - 44, H - 32, 13, 'right');
    return c.toDataURL('image/png');
  }

  function landscapeImage(date) {
    var year = date.getFullYear();
    var mon = date.getMonth();
    var daysInMonth = new Date(year, mon + 1, 0).getDate();
    var W = 1920;
    var margin = 28;
    var titleH = 82;
    var nameW = 140;
    var gap = 3;
    var rowH = 50;
    var headH = 46;
    var blockGap = 12;
    var legendH = 38;
    var rows = people();
    var blocks = [];
    for (var start = 1; start <= daysInMonth; start += 16) {
      blocks.push({ start: start, end: Math.min(daysInMonth, start + 15) });
    }
    var blockH = headH + rows.length * rowH + (rows.length - 1) * gap;
    var H = titleH + blocks.length * blockH + (blocks.length - 1) * blockGap + legendH + 16;
    var c = makeCanvas(W, H);
    var ctx = c.getContext('2d');
    paintBg(ctx, W, H);
    text(ctx, (S.config.departmentName || '科室排班'), margin, 32, 30, COL.text, 'left', '700');
    text(ctx, year + '年' + (mon + 1) + '月 · 横屏', margin, 64, 18, COL.text2, 'left', '500');
    text(ctx, '值班接力：' + S.succession().join(' → '), W - margin, 30, 14, COL.muted, 'right', '400');
    headerNote(ctx, W - margin, 56, 13, 'right');

    var todayKey = ymd(new Date());
    for (var bi = 0; bi < blocks.length; bi++) {
      var b = blocks[bi];
      var cols = b.end - b.start + 1;
      var dayW = Math.floor((W - margin * 2 - nameW - gap * cols) / cols);
      var top = titleH + bi * (blockH + blockGap);
      var d;
      for (d = b.start; d <= b.end; d++) {
        var dt = new Date(year, mon, d);
        var key = ymd(dt);
        var hi = S.holidayInfo(key);
        var isWeekend = (dt.getDay() === 0 || dt.getDay() === 6);
        var cx = margin + nameW + gap + (d - b.start) * (dayW + gap) + dayW / 2;
        var dowColor = (hi && hi.isHoliday) ? WEEKEND_RED : (isWeekend ? WEEKEND_RED : COL.muted);
        text(ctx, '周' + WEEK_CN[dt.getDay()], cx, top + 12, 20, dowColor, 'center', '600');
        text(ctx, '' + d, cx, top + 32, 22, (hi && hi.isHoliday) ? WEEKEND_RED : COL.text2, 'center', '700');
        var ltag3 = (global.LunarUtil ? global.LunarUtil.tag(key, hi && hi.isHoliday ? hi.name : '') : '');
        var sub3 = (hi && hi.isHoliday) ? hi.name : '';
        if (ltag3) { sub3 = sub3 ? (sub3 + ' ' + ltag3) : ltag3; }
        if (sub3) { text(ctx, sub3, cx, top + 42, 10, (hi && hi.isHoliday) ? WEEKEND_RED : COL.muted, 'center', '500'); }
      }
      for (var r = 0; r < rows.length; r++) {
        var rowY = top + headH + r * (rowH + gap);
        text(ctx, rows[r].name, margin, rowY + rowH / 2, 20, rows[r].director ? COL.text2 : COL.text, 'left', '600');
        for (d = b.start; d <= b.end; d++) {
          var key2 = ymd(new Date(year, mon, d));
          var shift = rows[r].director ? S.directorShiftFor(key2) : S.assignmentFor(key2).byName[rows[r].name];
          var st = styleFor(shift);
          var cellX = margin + nameW + gap + (d - b.start) * (dayW + gap);
          if (st.bg) {
            roundRect(ctx, cellX, rowY + 2, dayW, rowH - 4, 9);
            ctx.fillStyle = st.bg;
            ctx.fill();
          }
          text(ctx, lbl(shift), cellX + dayW / 2, rowY + rowH / 2, 20, st.fg, 'center', '600');
        }
      }
    }
    drawLegend(ctx, margin, H - 18, 15);
    legendNote(ctx, W - margin, H - 18, 12, 'right');
    return c.toDataURL('image/png');
  }

  global.ExportImage = { monthImage: monthImage, weekImage: weekImage, landscapeImage: landscapeImage };
})(window);
