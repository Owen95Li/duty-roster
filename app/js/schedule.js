(function (global) {
  'use strict';

  var SHIFT = { DUTY: '值班', NIGHT: '下夜班', DAY: '白班', CLINIC: '门诊', REST: '休息' };
  var CANON = [SHIFT.DUTY, SHIFT.NIGHT, SHIFT.DAY, SHIFT.CLINIC, SHIFT.REST];
  var DEFAULT_LABELS = { '值班': '值', '下夜班': '下夜', '白班': '白', '门诊': '门', '休息': '休' };
  var PALETTE = {
    matcha: { name: '抹茶绿', bg: '#E4F5E9', fg: '#2F7D4F' },
    sakura: { name: '樱花粉', bg: '#FBE6E9', fg: '#C0556A' },
    mist: { name: '雾霾蓝', bg: '#E4EDFB', fg: '#3D6FB4' },
    cream: { name: '奶油黄', bg: '#FBF1D6', fg: '#A9803B' },
    taro: { name: '香芋紫', bg: '#EFE6F8', fg: '#7A5AA6' },
    mint: { name: '薄荷青', bg: '#DFF2F1', fg: '#2E8A85' },
    peach: { name: '蜜桃橙', bg: '#FCE9DF', fg: '#B96A3C' },
    gray: { name: '浅灰蓝', bg: '#EEF2F8', fg: '#6B7A90' },
    none: { name: '无底色', bg: null, fg: null }
  };
  var DEFAULT_COLORS = { '值班': 'matcha', '下夜班': 'none', '白班': 'none', '门诊': 'sakura', '休息': 'none' };
  var DEFAULT_DIRECTOR_PATTERN = ['白班', '白班', '白班', '白班', '白班', '白班', '白班'];
  var CONFIG_KEY = 'schedule.config.v3';
  var DIRECTOR_REF = '2024-01-01';

  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  function ymd(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function parseDate(s) { var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function addDays(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); }
  function daysBetween(a, b) {
    return Math.round((new Date(b.getFullYear(), b.getMonth(), b.getDate()) - new Date(a.getFullYear(), a.getMonth(), a.getDate())) / 86400000);
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function defaults() {
    return {
      departmentName: '科室排班',
      avatar: '',
      directors: ['医生A', '医生B'],
      roster: ['医生C', '医生D', '医生E', '医生F', '医生G'],
      direction: 'forward',
      anchorDate: '2026-12-14',
      anchorName: '医生C',
      customPattern: null,
      directorPattern: DEFAULT_DIRECTOR_PATTERN.slice(),
      colors: clone(DEFAULT_COLORS),
      shiftLabels: clone(DEFAULT_LABELS),
      customShifts: [],
      foldDay: true,
      foldClinic: true,
      foldRest: true,
      noticeShown: false
    };
  }

  var config = loadConfig();

  function loadConfig() {
    var base = defaults();
    try {
      var raw = readRaw();
      if (raw) {
        var saved = JSON.parse(raw);
        for (var k in base) { if (saved.hasOwnProperty(k)) { base[k] = saved[k]; } }
      }
    } catch (e) { }
    ensureValid(base);
    return base;
  }
  function readRaw() {
    try {
      if (global.AndroidBridge && global.AndroidBridge.getPref) { return global.AndroidBridge.getPref(CONFIG_KEY) || ''; }
      if (global.localStorage) { return global.localStorage.getItem(CONFIG_KEY) || ''; }
    } catch (e) { }
    return '';
  }
  function saveConfig() {
    var raw = '';
    try { raw = JSON.stringify(config); } catch (e) { return; }
    try {
      if (global.AndroidBridge && global.AndroidBridge.setPref) { global.AndroidBridge.setPref(CONFIG_KEY, raw); return; }
    } catch (e) { }
    try { global.localStorage.setItem(CONFIG_KEY, raw); } catch (e) { }
  }

  function allShiftValues(c) {
    var cfg = c || config || {};
    var arr = CANON.slice();
    for (var i = 0; i < (cfg.customShifts || []).length; i++) { arr.push(cfg.customShifts[i]); }
    return arr;
  }
  function isCanonical(v) { return CANON.indexOf(v) >= 0; }
  function labelOf(v) { return (config.shiftLabels && config.shiftLabels[v]) || v; }

  function ensureValid(c) {
    if (!c.departmentName) { c.departmentName = '科室排班'; }
    if (typeof c.avatar !== 'string') { c.avatar = ''; }
    if (!c.roster || !c.roster.length || c.roster.length < 2) { c.roster = defaults().roster; }
    c.roster = c.roster.slice(0, 12);
    c.directors = (c.directors || []).slice(0, 6);
    if (c.direction !== 'reverse') { c.direction = 'forward'; }
    if (c.roster.indexOf(c.anchorName) < 0) { c.anchorName = c.roster[0]; }
    if (!c.anchorDate || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(c.anchorDate)) { c.anchorDate = '2026-12-14'; }
    if (!c.shiftLabels) { c.shiftLabels = clone(DEFAULT_LABELS); }
    for (var i = 0; i < CANON.length; i++) { if (!c.shiftLabels[CANON[i]]) { c.shiftLabels[CANON[i]] = DEFAULT_LABELS[CANON[i]]; } }
    if (!c.colors) { c.colors = {}; }
    for (var ci = 0; ci < CANON.length; ci++) {
      if (!c.colors[CANON[ci]] || !PALETTE[c.colors[CANON[ci]]]) { c.colors[CANON[ci]] = DEFAULT_COLORS[CANON[ci]]; }
    }
    if (!c.customShifts) { c.customShifts = []; }
    c.customShifts = c.customShifts.filter(function (v) { return v && allShiftValues(c).indexOf(v) >= 0; }).slice(0, 8);
    for (var s = 0; s < c.customShifts.length; s++) {
      if (!c.colors[c.customShifts[s]] || !PALETTE[c.colors[c.customShifts[s]]]) { c.colors[c.customShifts[s]] = 'mist'; }
    }
    if (typeof c.foldDay !== "boolean") { c.foldDay = (c.foldRest !== false); }
    if (typeof c.foldClinic !== "boolean") { c.foldClinic = (c.foldRest !== false); }
    c.foldRest = (c.foldDay && c.foldClinic);
    if (c.noticeShown !== true) { c.noticeShown = false; }
    if (c.customPattern) {
      var ok = c.customPattern.length >= 1 && c.customPattern.length <= 12 && c.customPattern[0] === SHIFT.DUTY;
      var duties = 0;
      for (var p = 0; p < c.customPattern.length; p++) {
        if (c.customPattern[p] === SHIFT.DUTY) { duties++; }
        if (allShiftValues(c).indexOf(c.customPattern[p]) < 0) { ok = false; }
      }
      if (duties !== 1) { ok = false; }
      if (!ok) { c.customPattern = null; }
    }
    if (!c.directorPattern || !c.directorPattern.length) { c.directorPattern = DEFAULT_DIRECTOR_PATTERN.slice(); }
    c.directorPattern = c.directorPattern.slice(0, 14);
    for (var d = 0; d < c.directorPattern.length; d++) {
      if (allShiftValues(c).indexOf(c.directorPattern[d]) < 0) { c.directorPattern[d] = SHIFT.REST; }
    }
  }

  function succession() {
    var arr = config.roster.slice();
    if (config.direction === 'reverse') { arr.reverse(); }
    return arr;
  }

  function patternFor(n) {
    var custom = config.customPattern;
    if (custom && custom.length >= 1 && custom[0] === SHIFT.DUTY) { return custom.slice(); }
    var p = [SHIFT.DUTY, SHIFT.NIGHT, SHIFT.DAY, SHIFT.DAY, SHIFT.CLINIC];
    if (n > 5) { for (var i = 5; i < n; i++) { p.push(SHIFT.REST); } }
    if (n === 4) { p = [SHIFT.DUTY, SHIFT.NIGHT, SHIFT.DAY, SHIFT.CLINIC]; }
    if (n === 3) { p = [SHIFT.DUTY, SHIFT.NIGHT, SHIFT.CLINIC]; }
    if (n === 2) { p = [SHIFT.DUTY, SHIFT.NIGHT]; }
    if (n < 2) { p = [SHIFT.DUTY]; }
    return p;
  }

  function directorPattern() {
    if (config.directorPattern && config.directorPattern.length) { return config.directorPattern.slice(); }
    return DEFAULT_DIRECTOR_PATTERN.slice();
  }

  function holidayInfo(dateKey) {
    var hd = global.HOLIDAY_DATA || { years: {} };
    var data = (hd.years || {})[dateKey.slice(0, 4)];
    if (!data) { return null; }
    if ((data.workdays || []).indexOf(dateKey) >= 0) { return { workdayOverride: true }; }
    var hs = data.holidays || [];
    for (var i = 0; i < hs.length; i++) {
      if (dateKey >= hs[i].start && dateKey <= hs[i].end) { return { isHoliday: true, name: hs[i].name }; }
    }
    return null;
  }
  function isRestDay(dateKey) {
    var hi = holidayInfo(dateKey);
    if (hi && hi.workdayOverride) { return false; }
    if (hi && hi.isHoliday) { return true; }
    var wd = parseDate(dateKey).getDay();
    return wd === 0 || wd === 6;
  }
  function foldShift(shift, dateKey) {
    if (!isRestDay(dateKey)) { return shift; }
    if (shift === SHIFT.DAY && config.foldDay) { return SHIFT.REST; }
    if (shift === SHIFT.CLINIC && config.foldClinic) { return SHIFT.REST; }
    return shift;
  }

  function assignmentFor(dateKey) {
    var S = succession();
    var n = S.length;
    var P = patternFor(n);
    var delta = daysBetween(parseDate(config.anchorDate), parseDate(dateKey));
    var base = S.indexOf(config.anchorName);
    if (base < 0) { base = 0; }
    var idx = (((base + delta) % n) + n) % n;
    var out = { duty: S[idx], holiday: holidayInfo(dateKey), restDay: isRestDay(dateKey), pattern: P, byName: {} };
    for (var i = 0; i < n; i++) {
      var name = S[i];
      var j = (((i - idx) % n) + n) % n;
      var ds = (n - j) % n;
      var shift = (ds < P.length) ? P[ds] : SHIFT.REST;
      out.byName[name] = foldShift(shift, dateKey);
    }
    return out;
  }

  function directorShiftFor(dateKey) {
    var P = directorPattern();
    var M = P.length;
    var off = daysBetween(parseDate(DIRECTOR_REF), parseDate(dateKey));
    var idx = ((off % M) + M) % M;
    return foldShift(P[idx], dateKey);
  }

  function weekStartOf(date) {
    var d = (typeof date === 'string') ? parseDate(date) : new Date(date.getFullYear(), date.getMonth(), date.getDate());
    var off = (d.getDay() + 6) % 7;
    return addDays(d, -off);
  }

  function listOf(section) { return section === 'directors' ? config.directors : config.roster; }
  function allNames() { return config.roster.concat(config.directors); }

  function addDoctor(section, name) {
    name = (name || '').trim();
    if (!name) { return '请填写姓名'; }
    if (name.length > 12) { return '姓名太长了'; }
    var arr = listOf(section);
    var max = section === 'directors' ? 6 : 12;
    if (arr.length >= max) { return '人数已达上限（' + max + ' 人）'; }
    if (allNames().indexOf(name) >= 0) { return '已经有同名医生了'; }
    arr.push(name);
    saveConfig();
    return '';
  }
  function removeDoctor(section, name) {
    var arr = listOf(section);
    if (section === 'roster' && arr.length <= 2) { return '轮班医生至少保留 2 人'; }
    var i = arr.indexOf(name);
    if (i < 0) { return '未找到该医生'; }
    arr.splice(i, 1);
    if (section === 'roster' && config.anchorName === name) { config.anchorName = arr[0]; }
    saveConfig();
    return '';
  }
  function renameDoctor(section, oldName, newName) {
    newName = (newName || '').trim();
    if (!newName) { return '请填写姓名'; }
    if (newName.length > 12) { return '姓名太长了'; }
    if (newName !== oldName && allNames().indexOf(newName) >= 0) { return '已经有同名医生了'; }
    var arr = listOf(section);
    var i = arr.indexOf(oldName);
    if (i < 0) { return '未找到该医生'; }
    arr[i] = newName;
    if (section === 'roster' && config.anchorName === oldName) { config.anchorName = newName; }
    saveConfig();
    return '';
  }
  function reorder(section, names) {
    var arr = listOf(section);
    if (!names || names.length !== arr.length) { return '顺序数据不完整'; }
    var copy = names.slice();
    if (copy.slice().sort().join('|') !== arr.slice().sort().join('|')) { return '顺序数据不一致'; }
    for (var i = 0; i < arr.length; i++) { arr[i] = copy[i]; }
    saveConfig();
    return '';
  }

  function setAnchor(dateKey, name) {
    if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(dateKey || '')) { return '日期格式不正确'; }
    if (config.roster.indexOf(name) < 0) { return '请选择轮班医生'; }
    config.anchorDate = dateKey;
    config.anchorName = name;
    saveConfig();
    return '';
  }
  function setPattern(arr) {
    if (!arr || arr.length < 1) { return '循环模板至少 1 个班次'; }
    if (arr.length > 12) { return '循环模板最多 12 个班次'; }
    if (arr[0] !== SHIFT.DUTY) { return '第 1 位必须是「值」'; }
    var duties = 0;
    var vals = allShiftValues();
    for (var i = 0; i < arr.length; i++) {
      if (vals.indexOf(arr[i]) < 0) { return '存在未知班次'; }
      if (arr[i] === SHIFT.DUTY) { duties++; }
    }
    if (duties !== 1) { return '「值」只能出现一次'; }
    config.customPattern = arr.slice();
    saveConfig();
    return '';
  }
  function resetPattern() { config.customPattern = null; saveConfig(); }
  function hasCustomPattern() { return !!(config.customPattern && config.customPattern[0] === SHIFT.DUTY); }
  function setDirectorPattern(arr) {
    if (!arr || arr.length < 1) { return '至少 1 个班次'; }
    if (arr.length > 14) { return '最多 14 个班次'; }
    var vals = allShiftValues();
    for (var i = 0; i < arr.length; i++) { if (vals.indexOf(arr[i]) < 0) { return '存在未知班次'; } }
    config.directorPattern = arr.slice();
    saveConfig();
    return '';
  }
  function resetDirectorPattern() { config.directorPattern = DEFAULT_DIRECTOR_PATTERN.slice(); saveConfig(); }
  function setColor(shift, key) {
    if (allShiftValues().indexOf(shift) < 0) { return '未知班次'; }
    if (!PALETTE[key]) { return '未知颜色'; }
    config.colors[shift] = key;
    saveConfig();
    return '';
  }
  function colorFor(shift) {
    var key = (config.colors && config.colors[shift]) || 'none';
    var c = PALETTE[key];
    if (!c || c.bg === null) { return null; }
    return { bg: c.bg, fg: c.fg };
  }
  function addCustomShift(label) {
    label = (label || '').trim();
    if (!label) { return '请填写班次名称'; }
    if (label.length > 6) { return '班次名称最多 6 个字'; }
    if (allShiftValues().indexOf(label) >= 0) { return '已有同名班次'; }
    if (labelOf(label) !== label) { return '名称冲突'; }
    if ((config.customShifts || []).length >= 8) { return '自定义班次最多 8 个'; }
    config.customShifts.push(label);
    config.colors[label] = 'mist';
    saveConfig();
    return '';
  }
  function renameShift(value, newLabel) {
    newLabel = (newLabel || '').trim();
    if (!newLabel) { return '请填写名称'; }
    if (newLabel.length > 6) { return '名称最多 6 个字'; }
    if (isCanonical(value)) {
      config.shiftLabels[value] = newLabel;
      saveConfig();
      return '';
    }
    var i = config.customShifts.indexOf(value);
    if (i < 0) { return '未找到班次'; }
    if (newLabel === value) { return ''; }
    if (allShiftValues().indexOf(newLabel) >= 0) { return '已有同名班次'; }
    config.customShifts[i] = newLabel;
    var col = config.colors[value] || 'mist';
    delete config.colors[value];
    config.colors[newLabel] = col;
    function swap(arr) {
      if (!arr) { return;}
      for (var k = 0; k < arr.length; k++) { if (arr[k] === value) { arr[k] = newLabel; } }
    }
    swap(config.customPattern);
    swap(config.directorPattern);
    saveConfig();
    return '';
  }
  function deleteCustomShift(value) {
    var i = (config.customShifts || []).indexOf(value);
    if (i < 0) { return '只能删除自定义班次'; }
    if (config.customPattern && config.customPattern.indexOf(value) >= 0) { return '循环模板正在使用该班次，请先移除'; }
    if (config.directorPattern && config.directorPattern.indexOf(value) >= 0) { return '主任模板正在使用该班次，请先移除'; }
    config.customShifts.splice(i, 1);
    delete config.colors[value];
    saveConfig();
    return '';
  }
  function setDepartmentName(name) {
    name = (name || '').trim();
    if (!name) { return '请填写科室名称'; }
    config.departmentName = name.slice(0, 16);
    saveConfig();
    return '';
  }
  function setAvatar(dataUrl) {
    config.avatar = dataUrl || '';
    saveConfig();
    return '';
  }
  function setFoldDay(on) { config.foldDay = !!on; config.foldRest = (config.foldDay && config.foldClinic); saveConfig(); }
  function setFoldClinic(on) { config.foldClinic = !!on; config.foldRest = (config.foldDay && config.foldClinic); saveConfig(); }
  function setFoldRest(on) { setFoldDay(on); setFoldClinic(on); }
  function setNoticeShown(on) { config.noticeShown = !!on; saveConfig(); }

  function exportJson() {
    return JSON.stringify({
      version: 3,
      departmentName: config.departmentName,
      avatar: config.avatar,
      directors: config.directors,
      roster: config.roster,
      direction: config.direction,
      anchorDate: config.anchorDate,
      anchorName: config.anchorName,
      customPattern: config.customPattern,
      directorPattern: config.directorPattern,
      colors: config.colors,
      shiftLabels: config.shiftLabels,
      customShifts: config.customShifts,
      foldDay: config.foldDay,
      foldClinic: config.foldClinic,
      foldRest: config.foldRest,
      noticeShown: config.noticeShown
    }, null, 2);
  }
  function importJson(text) {
    try {
      var obj = JSON.parse(text);
      if (!obj || !obj.roster || obj.roster.length < 2) { return '配置格式不正确'; }
      config.departmentName = obj.departmentName || config.departmentName;
      config.avatar = obj.avatar || '';
      config.directors = obj.directors || config.directors;
      config.roster = obj.roster;
      config.direction = obj.direction || config.direction;
      config.anchorDate = obj.anchorDate || config.anchorDate;
      config.anchorName = obj.anchorName || obj.roster[0];
      config.customPattern = obj.customPattern || null;
      config.directorPattern = obj.directorPattern || config.directorPattern;
      config.colors = obj.colors || config.colors;
      config.shiftLabels = obj.shiftLabels || config.shiftLabels;
      config.customShifts = obj.customShifts || [];
      config.foldDay = (obj.foldDay !== undefined) ? !!obj.foldDay : (obj.foldRest !== false);
      config.foldClinic = (obj.foldClinic !== undefined) ? !!obj.foldClinic : (obj.foldRest !== false);
      config.foldRest = (config.foldDay && config.foldClinic);
      config.noticeShown = !!obj.noticeShown;
      ensureValid(config);
      saveConfig();
      return '';
    } catch (e) { return '解析失败：' + e.message; }
  }

  global.Schedule = {
    SHIFT: SHIFT,
    SHIFT_KEYS: CANON,
    PALETTE: PALETTE,
    config: config,
    saveConfig: saveConfig,
    ymd: ymd,
    parseDate: parseDate,
    addDays: addDays,
    daysBetween: daysBetween,
    succession: succession,
    patternFor: patternFor,
    directorPattern: directorPattern,
    assignmentFor: assignmentFor,
    directorShiftFor: directorShiftFor,
    holidayInfo: holidayInfo,
    isRestDay: isRestDay,
    weekStartOf: weekStartOf,
    labelOf: labelOf,
    colorFor: colorFor,
    allShiftValues: allShiftValues,
    isCanonical: isCanonical,
    addDoctor: addDoctor,
    removeDoctor: removeDoctor,
    renameDoctor: renameDoctor,
    reorder: reorder,
    setAnchor: setAnchor,
    setPattern: setPattern,
    resetPattern: resetPattern,
    hasCustomPattern: hasCustomPattern,
    setDirectorPattern: setDirectorPattern,
    resetDirectorPattern: resetDirectorPattern,
    setColor: setColor,
    addCustomShift: addCustomShift,
    renameShift: renameShift,
    deleteCustomShift: deleteCustomShift,
    setDepartmentName: setDepartmentName,
    setAvatar: setAvatar,
    setFoldRest: setFoldRest,
    setFoldDay: setFoldDay,
    setFoldClinic: setFoldClinic,
    setNoticeShown: setNoticeShown,
    exportJson: exportJson,
    importJson: importJson
  };
})(window);
