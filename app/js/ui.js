(function () {
  'use strict';

  var S = window.Schedule;
  var SHIFT = S.SHIFT;
  var WEEK_CN = ['日', '一', '二', '三', '四', '五', '六'];
  var FG_NONE = { '值班': '#2F7D4F', '下夜班': '#7d8aa2', '白班': '#51627c', '门诊': '#C0556A', '休息': '#c7d1e1' };

  var ui = { tab: 'schedule', month: null, today: new Date(), landscape: false, holidayOpen: false };
  ui.month = new Date(ui.today.getFullYear(), ui.today.getMonth(), 1);

  function $(id) { return document.getElementById(id); }
  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  function lbl(v) { return S.labelOf ? S.labelOf(v) : v; }
  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) { node.className = cls; }
    if (text !== undefined && text !== null) { node.textContent = text; }
    return node;
  }
  function paintShift(node, shift) {
    var c = S.colorFor ? S.colorFor(shift) : null;
    if (c) {
      node.style.background = c.bg;
      node.style.color = c.fg;
    } else {
      node.style.background = 'transparent';
      node.style.color = FG_NONE[shift] || '#6b7a92';
    }
  }
  function toast(msg) {
    var t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.classList.remove('show'); }, 2000);
  }
  function closeModal() {
    $('modal').classList.remove('show');
    document.body.classList.remove('modal-open');
  }
  function openDialog(opts) {
    var card = $('modalCard');
    while (card.firstChild) { card.removeChild(card.firstChild); }
    card.appendChild(el('div', 'modal-title', opts.title));
    if (opts.body) { card.appendChild(opts.body); }
    var bar = el('div', 'modal-actions');
    (opts.actions || []).forEach(function (a) {
      var b = el('button', 'm-btn ' + (a.kind || 'ghost'), a.label);
      b.addEventListener('click', function () {
        var keep = a.onClick ? a.onClick() : false;
        if (!keep) { closeModal(); }
      });
      bar.appendChild(b);
    });
    card.appendChild(bar);
    $('modal').classList.add('show');
    document.body.classList.add('modal-open');
  }
  function inputEl(value, placeholder, type) {
    var i = document.createElement('input');
    i.className = 'field-input';
    i.type = type || 'text';
    if (value) { i.value = value; }
    if (placeholder) { i.placeholder = placeholder; }
    return i;
  }
  function field(labelText, inputNode) {
    var f = el('div', 'field');
    f.appendChild(el('div', 'field-label', labelText));
    f.appendChild(inputNode);
    return f;
  }
  function selectEl(options, value) {
    var s = document.createElement('select');
    s.className = 'field-input';
    options.forEach(function (o) {
      var op = document.createElement('option');
      op.value = o;
      op.textContent = o;
      s.appendChild(op);
    });
    if (value) { s.value = value; }
    return s;
  }

  function dialogText(title, label, initial, onSubmit) {
    var input = inputEl(initial || '', '');
    var err = el('div', 'dialog-hint', '');
    var body = el('div');
    body.appendChild(field(label, input));
    body.appendChild(err);
    openDialog({
      title: title,
      body: body,
      actions: [
        { label: '取消', kind: 'ghost' },
        { label: '保存', kind: 'primary', onClick: function () {
            var e = onSubmit(input.value);
            if (e) { err.textContent = e; return true; }
            render();
            return false;
          } }
      ]
    });
    setTimeout(function () { input.focus(); }, 60);
  }

  function dialogColor(shift) {
    var current = (S.config.colors && S.config.colors[shift]) || 'none';
    var body = el('div');
    body.appendChild(el('div', 'dialog-hint', '为「' + lbl(shift) + '」选择颜色，排班表与导出图片同步更新。'));
    var grid = el('div', 'color-grid');
    Object.keys(S.PALETTE).forEach(function (key) {
      var c = S.PALETTE[key];
      var btn = el('button', 'color-cell' + (key === current ? ' on' : ''));
      var dot = el('span', 'color-dot');
      if (c.bg) {
        dot.style.background = c.bg;
        dot.style.borderColor = c.fg;
      }
      btn.appendChild(dot);
      btn.appendChild(el('span', 'color-name', c.name));
      btn.addEventListener('click', function () {
        var e = S.setColor(shift, key);
        if (e) { toast(e); return; }
        closeModal();
        render();
        toast('已更新颜色');
      });
      grid.appendChild(btn);
    });
    body.appendChild(grid);
    openDialog({ title: '颜色 · ' + lbl(shift), body: body, actions: [{ label: '关闭', kind: 'ghost' }] });
  }

  function dialogAdd(section) {
    dialogText(section === 'directors' ? '添加主任' : '添加轮班医生', '姓名', '', function (v) {
      var e = S.addDoctor(section, v);
      if (e) { return e; }
      toast('已添加');
      return '';
    });
  }
  function dialogRename(section, oldName) {
    dialogText('修改姓名', '姓名', oldName, function (v) {
      var e = S.renameDoctor(section, oldName, v);
      if (e) { return e; }
      toast('已修改姓名');
      return '';
    });
  }
  function dialogDeleteDoctor(section, name) {
    var body = el('div', 'modal-text', '确定删除「' + name + '」吗？删除后会立即按新人数重排循环。');
    openDialog({
      title: '删除医生',
      body: body,
      actions: [
        { label: '取消', kind: 'ghost' },
        { label: '删除', kind: 'danger', onClick: function () {
            var e = S.removeDoctor(section, name);
            if (e) { toast(e); return true; }
            render();
            toast('已删除');
            return false;
          } }
      ]
    });
  }
  function dialogCalibrate() {
    var dateIn = inputEl(S.config.anchorDate, '', 'date');
    var sel = selectEl(S.config.roster, S.config.anchorName);
    var body = el('div');
    body.appendChild(field('基准日期', dateIn));
    body.appendChild(field('当天值班医生', sel));
    body.appendChild(el('div', 'dialog-hint', '之后所有日期都按这天推算；更换人员或顺序后，仍以这组基准为准。'));
    openDialog({
      title: '校准基准',
      body: body,
      actions: [
        { label: '取消', kind: 'ghost' },
        { label: '保存', kind: 'primary', onClick: function () {
            var e = S.setAnchor(dateIn.value, sel.value);
            if (e) { toast(e); return true; }
            render();
            toast('已校准');
            return false;
          } }
      ]
    });
  }

  function pickAvatar() {
    try { if (window.AndroidBridge && window.AndroidBridge.requestGalleryPermission) { window.AndroidBridge.requestGalleryPermission(); } } catch (e) { }

    var input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.style.display = 'none';
    document.body.appendChild(input);
    input.addEventListener('change', function () {
      var f = input.files && input.files[0];
      if (!f) { return; }
      var fr = new FileReader();
      fr.onload = function () {
        var img = new Image();
        img.onload = function () {
          try {
            var size = 128;
            var c = document.createElement('canvas');
            c.width = size; c.height = size;
            var ctx = c.getContext('2d');
            var s = Math.min(img.width, img.height);
            ctx.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
            S.setAvatar(c.toDataURL('image/png'));
          } catch (e) { S.setAvatar(String(fr.result || '')); }
          document.body.removeChild(input);
          render();
          toast('科室头像已更新');
        };
        img.onerror = function () {
          S.setAvatar(String(fr.result || ''));
          document.body.removeChild(input);
          render();
        };
        img.src = String(fr.result || '');
      };
      fr.readAsDataURL(f);
    });
    setTimeout(function () { input.click(); }, 350);
  }

  function dialogTemplate(kind) {
    var isDir = (kind === 'director');
    var arr = isDir ? S.directorPattern() : S.patternFor(S.config.roster.length);
    var limit = isDir ? 14 : 12;
    var card = $('modalCard');

    function addPicker() {
      var body = el('div');
      body.appendChild(el('div', 'dialog-hint', '选择要加入循环的班次。'));
      var grid = el('div', 'color-grid');
      S.allShiftValues().forEach(function (v) {
        var btn = el('button', 'color-cell');
        var chip = el('span', 'chip');
        paintShift(chip, v);
        chip.textContent = lbl(v);
        btn.appendChild(chip);
        btn.appendChild(el('span', 'color-name', v));
        btn.addEventListener('click', function () {
          if (arr.length >= limit) { toast('最多 ' + limit + ' 个班次'); return; }
          arr.push(v);
          paint();
        });
        grid.appendChild(btn);
      });
      body.appendChild(grid);
      openDialog({ title: '添加班次', body: body, actions: [{ label: '取消', kind: 'ghost' }] });
    }

    function paint() {
      while (card.firstChild) { card.removeChild(card.firstChild); }
      card.appendChild(el('div', 'modal-title', isDir ? '编辑主任循环模板' : '编辑轮班循环模板'));
      var body = el('div');
      body.appendChild(el('div', 'dialog-hint', isDir ? '主任按这个循环每天轮换；可增删、调序、点班次改颜色。' : '第 1 位固定为「值」；可增删、调序、点班次改颜色。'));
      var list = el('div', 'tpl-list');
      arr.forEach(function (v, i) {
        var row = el('div', 'tpl-row');
        row.appendChild(el('span', 'tpl-idx', '' + (i + 1)));
        var chip = el('span', 'chip');
        paintShift(chip, v);
        chip.textContent = lbl(v);
        chip.addEventListener('click', function () { dialogColor(v); });
        row.appendChild(chip);
        if (!isDir && i === 0) {
          row.appendChild(el('span', 'tpl-lock', '固定'));
        } else {
          var up = el('button', 'p-move', '↑');
          up.disabled = (i === 0);
          up.addEventListener('click', function () { var t = arr[i]; arr[i] = arr[i - 1]; arr[i - 1] = t; paint(); });
          var down = el('button', 'p-move', '↓');
          down.disabled = (i === arr.length - 1);
          down.addEventListener('click', function () { var t = arr[i]; arr[i] = arr[i + 1]; arr[i + 1] = t; paint(); });
          var del = el('button', 'p-move p-del', '✕');
          del.addEventListener('click', function () { arr.splice(i, 1); paint(); });
          row.appendChild(up);
          row.appendChild(down);
          row.appendChild(del);
        }
        list.appendChild(row);
      });
      body.appendChild(list);
      var add = el('div', 'add-row', '＋ 添加班次');
      add.addEventListener('click', addPicker);
      body.appendChild(add);
      card.appendChild(body);
      var bar = el('div', 'modal-actions');
      var reset = el('button', 'm-btn ghost', '恢复默认');
      reset.addEventListener('click', function () {
        if (isDir) { S.resetDirectorPattern(); } else { S.resetPattern(); }
        closeModal();
        render();
        toast('已恢复默认模板');
      });
      var cancel = el('button', 'm-btn ghost', '取消');
      cancel.addEventListener('click', closeModal);
      var save = el('button', 'm-btn primary', '保存');
      save.addEventListener('click', function () {
        var e = isDir ? S.setDirectorPattern(arr) : S.setPattern(arr);
        if (e) { toast(e); return; }
        closeModal();
        render();
        toast('模板已保存');
      });
      bar.appendChild(reset);
      bar.appendChild(cancel);
      bar.appendChild(save);
      card.appendChild(bar);
    }
    paint();
    $('modal').classList.add('show');
    document.body.classList.add('modal-open');
  }

  function dialogRenameShift(value) {
    dialogText('修改班次名称', '显示名称（最多 6 字）', lbl(value), function (v) {
      var e = S.renameShift(value, v);
      if (e) { return e; }
      toast('已修改班次名称');
      return '';
    });
  }
  function dialogAddShift() {
    dialogText('自定义班次', '班次名称（最多 6 字）', '', function (v) {
      var e = S.addCustomShift(v);
      if (e) { return e; }
      toast('已添加');
      return '';
    });
  }
  function dialogDeleteShift(value) {
    var body = el('div', 'modal-text', '确定删除自定义班次「' + value + '」吗？');
    openDialog({
      title: '删除班次',
      body: body,
      actions: [
        { label: '取消', kind: 'ghost' },
        { label: '删除', kind: 'danger', onClick: function () {
            var e = S.deleteCustomShift(value);
            if (e) { toast(e); return true; }
            render();
            toast('已删除');
            return false;
          } }
      ]
    });
  }

  function saveImage(dataUrl, filename) {
    if (window.AndroidBridge && window.AndroidBridge.saveImage) {
      try {
        var res = window.AndroidBridge.saveImage(dataUrl, filename);
        toast(res ? String(res) : '已保存到相册');
      } catch (e) { toast('保存失败：' + e.message); }
      return;
    }
    var a = document.createElement('a');
    a.href = dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    toast('图片已生成，浏览器会下载保存');
  }
  function exportImage(mode) {
    if (!window.ExportImage) { toast('导出模块未加载'); return; }
    var suffix = mode === 'week' ? '_单周' : (mode === 'landscape' ? '_横屏' : '');
    var name = '排班表_' + ui.month.getFullYear() + '-' + pad2(ui.month.getMonth() + 1) + suffix + '.png';
    toast('正在生成图片…');
    setTimeout(function () {
      try {
        var dataUrl;
        if (mode === 'week') { dataUrl = window.ExportImage.weekImage(ui.today); }
        else if (mode === 'landscape') { dataUrl = window.ExportImage.landscapeImage(ui.month); }
        else { dataUrl = window.ExportImage.monthImage(ui.month); }
        saveImage(dataUrl, name);
      } catch (e) { toast('生成失败：' + e.message); }
    }, 50);
  }
  function shareConfig() {
    var json = S.exportJson();
    var name = "科室排班配置.json";
    if (window.AndroidBridge && window.AndroidBridge.shareJsonFile) {
      try {
        window.AndroidBridge.shareJsonFile(json, name);
        toast("请在系统分享面板中选择微信/QQ");
        return;
      } catch (e) { }
    }
    try {
      if (navigator.share) { navigator.share({ title: "科室排班配置", text: json }); return; }
    } catch (e) { }
    downloadText(name, json);
  }

  function exportConfig() {
    var json = S.exportJson();
    var name = "科室排班配置.json";
    if (window.AndroidBridge && window.AndroidBridge.exportJsonFile) {
      try {
        window.AndroidBridge.exportJsonFile(json, name);
        toast("请在文件管理中选择保存位置");
        return;
      } catch (e) { }
    }
    downloadText(name, json);
  }

  function downloadText(filename, text) {
    var blob = new Blob([text], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1500);
    toast('配置已导出');
  }
  function importConfig() {
    var input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.style.display = 'none';
    document.body.appendChild(input);
    input.addEventListener('change', function () {
      var f = input.files && input.files[0];
      if (!f) { return; }
      var fr = new FileReader();
      fr.onload = function () {
        var e = S.importJson(String(fr.result || ''));
        document.body.removeChild(input);
        if (e) { toast(e); return; }
        render();
        toast('配置已导入');
      };
      fr.readAsText(f);
    });
    input.click();
  }

  function applyOrientation() {
    var on = !!ui.landscape;
    var mode = on ? 'landscape' : 'portrait';
    try {
      if (window.AndroidBridge && window.AndroidBridge.setOrientation) { window.AndroidBridge.setOrientation(mode); }
    } catch (e) { }
    try {
      if (window.AndroidBridge && window.AndroidBridge.setFullscreen) { window.AndroidBridge.setFullscreen(on); }
    } catch (e) { }
    try {
      if (window.screen && screen.orientation) {
        if (on && screen.orientation.lock) { screen.orientation.lock('landscape').catch(function () { }); }
        else if (!on && screen.orientation.unlock) { screen.orientation.unlock(); }
      }
    } catch (e) { }
  }

  function scrollToToday() {
    try {
      var todayKey = S.ymd(ui.today);
      var appbar = document.querySelector('.appbar');
      var off = (appbar ? appbar.getBoundingClientRect().height : 150) + 10;
      var cards = document.querySelectorAll('.week-card');
      for (var k = 0; k < cards.length; k++) {
        var s = cards[k].getAttribute('data-start');
        var e = cards[k].getAttribute('data-end');
        if (todayKey >= s && todayKey <= e) {
          var top = cards[k].getBoundingClientRect().top + window.scrollY - off;
          if (top > 0) { window.scrollTo(0, top); }
          return;
        }
      }
    } catch (e) { }
  }
  function scrollToTodayColumn() {
    try {
      var cell = document.querySelector('.ls-grid .today-col');
      if (cell && cell.scrollIntoView) { cell.scrollIntoView({ block: 'nearest', inline: 'center' }); }
    } catch (e) { }
  }

  function legend() {
    var box = el('div', 'legend');
    var items = el('div', 'legend-items');
    S.allShiftValues().forEach(function (v) {
      var item = el('span', 'legend-item');
      var c = S.colorFor ? S.colorFor(v) : null;
      if (c) {
        var sw = el('span', 'swatch');
        sw.style.background = c.bg;
        sw.style.borderColor = c.fg;
        item.appendChild(sw);
      }
      var t = el('span', '', lbl(v));
      if (c) { t.style.color = c.fg; }
      item.appendChild(t);
      items.appendChild(item);
    });
    box.appendChild(items);
    box.appendChild(el('div', 'legend-note', '周末与法定节假日是否把「白班、门诊」改为休息，可在设置里切换。'));
    return box;
  }

  function weekCard(ws, todayKey) {
    var card = el('section', 'week-card');
    var we = S.addDays(ws, 6);
    var startKey = S.ymd(ws);
    var endKey = S.ymd(we);
    card.setAttribute('data-start', startKey);
    card.setAttribute('data-end', endKey);
    var head = el('div', 'week-head');
    head.appendChild(el('span', 'week-range', (ws.getMonth() + 1) + '月' + ws.getDate() + '日 — ' + (we.getMonth() + 1) + '月' + we.getDate() + '日'));
    if (todayKey >= startKey && todayKey <= endKey) { head.appendChild(el('span', 'week-badge', '本周')); }
    card.appendChild(head);

    var grid = el('div', 'grid');
    grid.appendChild(el('div', 'corner'));
    var days = [];
    var i;
    for (i = 0; i < 7; i++) { days.push(S.addDays(ws, i)); }
    var monthPrefix = S.ymd(ui.month).slice(0, 7);
    var todayCol = -1;
    for (i = 0; i < 7; i++) {
      var d = days[i];
      var key = S.ymd(d);
      var hi = S.holidayInfo(key);
      if (key === todayKey) { todayCol = i; }
      var h = el('div', 'day-head');
      if (key === todayKey) { h.classList.add('today'); }
      var wd = d.getDay();
      if (wd === 0 || wd === 6) { h.classList.add('weekend'); }
      if (hi && hi.isHoliday) { h.classList.add('holiday'); }
      if (key.slice(0, 7) !== monthPrefix) { h.classList.add('dim'); }
      h.appendChild(el('span', 'dow', '周' + WEEK_CN[wd]));
      h.appendChild(el('span', 'dom', '' + d.getDate()));
      if (hi && hi.isHoliday) { h.appendChild(el('span', 'hname', hi.name)); }
      var ltag = (window.LunarUtil ? window.LunarUtil.tag(key, hi && hi.isHoliday ? hi.name : '') : '');
      if (ltag) { h.appendChild(el('span', 'lunar', ltag)); }
      grid.appendChild(h);
    }
    var rows = [];
    for (i = 0; i < S.config.directors.length; i++) { rows.push({ name: S.config.directors[i], director: true }); }
    for (i = 0; i < S.config.roster.length; i++) { rows.push({ name: S.config.roster[i], director: false }); }
    var assign = {};
    for (i = 0; i < 7; i++) { assign[S.ymd(days[i])] = S.assignmentFor(S.ymd(days[i])); }
    for (var r = 0; r < rows.length; r++) {
      grid.appendChild(el('div', 'name' + (rows[r].director ? ' director' : ''), rows[r].name));
      for (var c = 0; c < 7; c++) {
        var key2 = S.ymd(days[c]);
        var shift = rows[r].director ? S.directorShiftFor(key2) : assign[key2].byName[rows[r].name];
        var cell = el('div', 'cell', lbl(shift));
        paintShift(cell, shift);
        if (c === todayCol) { cell.classList.add('today-col'); }
        if (key2.slice(0, 7) !== monthPrefix) { cell.classList.add('dim'); }
        grid.appendChild(cell);
      }
    }
    card.appendChild(grid);
    return card;
  }

  function renderSchedule() {
    var frag = document.createDocumentFragment();
    var first = new Date(ui.month.getFullYear(), ui.month.getMonth(), 1);
    var last = new Date(ui.month.getFullYear(), ui.month.getMonth() + 1, 0);
    var ws = S.weekStartOf(first);
    var todayKey = S.ymd(ui.today);
    while (ws.getTime() <= last.getTime()) {
      frag.appendChild(weekCard(ws, todayKey));
      ws = S.addDays(ws, 7);
    }
    frag.appendChild(legend());
    return frag;
  }

  function renderLandscape() {
    var frag = document.createDocumentFragment();
    var year = ui.month.getFullYear();
    var mon = ui.month.getMonth();
    var daysInMonth = new Date(year, mon + 1, 0).getDate();
    var card = el('section', 'month-card');
    var head = el('div', 'month-card-head');
    head.appendChild(el('div', 'month-card-title', year + '年' + (mon + 1) + '月 · 整月'));
    head.appendChild(el('div', 'month-card-note', '左右滑动查看'));
    card.appendChild(head);

    var fit = window.innerWidth >= 720;
    var rowH = fit ? 36 : 26;
    var cellFont = fit ? '11px' : '9.5px';
    var todayKey = S.ymd(ui.today);
    var todayCol = -1;
    var d;

    var wrap = el('div', 'ls-wrap');
    var left = el('div', 'ls-left');
    left.appendChild(el('div', 'ls-corner', ''));

    var scroll = el('div', 'ls-scroll');
    var grid = el('div', 'ls-grid');
    if (fit) { grid.classList.add('fit'); }
    grid.style.gridTemplateColumns = 'repeat(' + daysInMonth + ', ' + (fit ? 'minmax(0, 1fr)' : '34px') + ')';
    grid.style.gridTemplateRows = '38px repeat(' + (S.config.directors.length + S.config.roster.length) + ', ' + rowH + 'px)';

    for (d = 1; d <= daysInMonth; d++) {
      var dt = new Date(year, mon, d);
      var key = S.ymd(dt);
      var hi = S.holidayInfo(key);
      var wd = dt.getDay();
      var h = el('div', 'ls-head');
      if (key === todayKey) { h.classList.add('today'); todayCol = d; }
      if (wd === 0 || wd === 6) { h.classList.add('weekend'); }
      if (hi && hi.isHoliday) { h.classList.add('holiday'); }
      h.appendChild(el('span', 'm-dow', WEEK_CN[wd]));
      h.appendChild(el('span', 'm-dom', '' + d));
      var ltag2 = (window.LunarUtil ? window.LunarUtil.tag(key, hi && hi.isHoliday ? hi.name : '') : '');
      var sub2 = (hi && hi.isHoliday) ? hi.name : '';
      if (ltag2) { sub2 = sub2 ? (sub2 + ' ' + ltag2) : ltag2; }
      if (sub2) { h.appendChild(el('span', 'm-hname', sub2)); }
      grid.appendChild(h);
    }

    var rows = [];
    var i;
    for (i = 0; i < S.config.directors.length; i++) { rows.push({ name: S.config.directors[i], director: true }); }
    for (i = 0; i < S.config.roster.length; i++) { rows.push({ name: S.config.roster[i], director: false }); }

    for (i = 0; i < rows.length; i++) {
      var nameEl = el('div', 'ls-name' + (rows[i].director ? ' director' : ''), rows[i].name);
      nameEl.style.height = rowH + 'px';
      if (fit) { nameEl.style.fontSize = '13px'; }
      left.appendChild(nameEl);
    }
    for (var r = 0; r < rows.length; r++) {
      for (d = 1; d <= daysInMonth; d++) {
        var key2 = S.ymd(new Date(year, mon, d));
        var shift = rows[r].director ? S.directorShiftFor(key2) : S.assignmentFor(key2).byName[rows[r].name];
        var cell = el('div', 'ls-cell', lbl(shift));
        cell.style.fontSize = cellFont;
        cell.style.minHeight = rowH + 'px';
        paintShift(cell, shift);
        if (d === todayCol) { cell.classList.add('today-col'); }
        grid.appendChild(cell);
      }
    }

    scroll.appendChild(grid);
    wrap.appendChild(left);
    wrap.appendChild(scroll);
    card.appendChild(wrap);
    frag.appendChild(card);
    frag.appendChild(legend());
    return frag;
  }

  function makeDraggable(container, section) {
    var dragRow = null, timer = null, startY = 0;
    function rows() { return Array.prototype.slice.call(container.querySelectorAll('.person-row')); }
    container.addEventListener('touchstart', function (e) {
      var row = e.target.closest ? e.target.closest('.person-row') : null;
      if (!row) { return; }
      startY = e.touches[0].clientY;
      timer = setTimeout(function () {
        dragRow = row;
        row.classList.add('dragging');
      }, 380);
    }, { passive: true });
    container.addEventListener('touchmove', function (e) {
      if (!dragRow) {
        if (Math.abs(e.touches[0].clientY - startY) > 10) { clearTimeout(timer); }
        return;
      }
      e.preventDefault();
      var y = e.touches[0].clientY;
      var rs = rows();
      for (var i = 0; i < rs.length; i++) {
        var r = rs[i];
        if (r === dragRow) { continue; }
        var rect = r.getBoundingClientRect();
        if (y > rect.top && y < rect.bottom) {
          var dr = dragRow.getBoundingClientRect();
          if (dr.top < rect.top) { container.insertBefore(dragRow, r.nextSibling); } else { container.insertBefore(dragRow, r); }
          break;
        }
      }
    }, { passive: false });
    function end() {
      clearTimeout(timer);
      if (dragRow) {
        dragRow.classList.remove('dragging');
        var moved = false;
        var names = rows().map(function (r) { return r.getAttribute('data-name'); });
        var current = S[section === 'directors' ? 'config' : 'config'].directors;
        dragRow = null;
        var list = section === 'directors' ? S.config.directors : S.config.roster;
        for (var i = 0; i < names.length; i++) { if (list[i] !== names[i]) { moved = true; break; } }
        if (moved) {
          var e = S.reorder(section, names);
          if (e) { toast(e); } else { toast('顺序已更新'); }
          render();
        }
      }
    }
    container.addEventListener('touchend', end);
    container.addEventListener('touchcancel', end);
  }

  function personCard(title, section, list) {
    var card = el('section', 'card');
    var head = el('div', 'card-title');
    head.appendChild(el('span', '', title));
    head.appendChild(el('span', 'hint', list.length + ' 人'));
    card.appendChild(head);
    var listWrap = el('div', 'card-list');
    for (var i = 0; i < list.length; i++) {
      (function (index) {
        var row = el('div', 'person-row');
        row.setAttribute('data-name', list[index]);
        row.setAttribute('data-idx', '' + index);
        row.appendChild(el('span', 'p-handle', '☰'));
        var name = el('span', 'p-name', list[index]);
        name.addEventListener('click', function () { dialogRename(section, list[index]); });
        row.appendChild(name);
        var edit = el('button', 'p-move p-edit', '✎');
        edit.addEventListener('click', function () { dialogRename(section, list[index]); });
        var del = el('button', 'p-move p-del', '✕');
        del.addEventListener('click', function () { dialogDeleteDoctor(section, list[index]); });
        row.appendChild(edit);
        row.appendChild(del);
        listWrap.appendChild(row);
      })(i);
    }
    card.appendChild(listWrap);
    var add = el('div', 'add-row', '＋ 添加' + (section === 'directors' ? '主任' : '轮班医生'));
    add.addEventListener('click', function () { dialogAdd(section); });
    card.appendChild(add);
    card.appendChild(el('div', 'card-note', '长按并拖动可调整顺序；点击姓名或 ✎ 改名，✕ 删除'));
    makeDraggable(listWrap, section);
    return card;
  }

  function templateCard(kind) {
    var isDir = (kind === 'director');
    var arr = isDir ? S.directorPattern() : S.patternFor(S.config.roster.length);
    var card = el('section', 'card');
    var head = el('div', 'card-title');
    head.appendChild(el('span', '', isDir ? '主任循环模板' : '轮班医生循环模板'));
    head.appendChild(el('span', 'hint', arr.length + ' 天循环' + (isDir ? '' : '')));
    var edit = el('button', 'hint-btn', '编辑');
    edit.addEventListener('click', function () { dialogTemplate(kind); });
    head.appendChild(edit);
    card.appendChild(head);
    var row = el('div', 'chip-row');
    for (var i = 0; i < arr.length; i++) {
      var chip = el('span', 'chip', lbl(arr[i]));
      paintShift(chip, arr[i]);
      (function (v) {
        chip.addEventListener('click', function () { dialogColor(v); });
      })(arr[i]);
      row.appendChild(chip);
      if (i < arr.length - 1) { row.appendChild(el('span', 'chip-arrow', '›')); }
    }
    card.appendChild(row);
    card.appendChild(el('div', 'card-note', isDir ? '主任按这个循环每天轮换；点班次可改颜色。' : '点班次可改颜色；第 1 位固定为「值」；文字与排班表一致。'));
    return card;
  }

  function directionCard() {
    var card = el('section', 'card');
    var head = el('div', 'card-title');
    head.appendChild(el('span', '', '接班方向'));
    head.appendChild(el('span', 'hint', '调整后立即生效'));
    card.appendChild(head);
    var seg = el('div', 'seg');
    var btnReverse = el('button', '', '倒序');
    var btnForward = el('button', '', '正序');
    if (S.config.direction === 'reverse') { btnReverse.className = 'on'; } else { btnForward.className = 'on'; }
    btnReverse.addEventListener('click', function () { S.config.direction = 'reverse'; S.saveConfig(); render(); });
    btnForward.addEventListener('click', function () { S.config.direction = 'forward'; S.saveConfig(); render(); });
    seg.appendChild(btnReverse);
    seg.appendChild(btnForward);
    card.appendChild(seg);
    card.appendChild(el('div', 'card-note', '当前接力：' + S.succession().join(' → ')));
    return card;
  }

  function renderStaff() {
    var frag = document.createDocumentFragment();
    frag.appendChild(personCard('主任（长白班）', 'directors', S.config.directors));
    frag.appendChild(templateCard('director'));
    frag.appendChild(personCard('轮班医生', 'roster', S.config.roster));
    frag.appendChild(templateCard('roster'));
    frag.appendChild(directionCard());
    return frag;
  }

  function settingRow(label, value) {
    var row = el('div', 'setting-row');
    row.appendChild(el('span', '', label));
    var right = el('span', 'val', value || '');
    right.appendChild(el('span', 'go', '›'));
    row.appendChild(right);
    return row;
  }

  function switchRow(label, on, onToggle) {
    var row = el('div', 'setting-row');
    row.appendChild(el('span', '', label));
    var sw = el('span', 'switch' + (on ? ' on' : ''));
    sw.appendChild(el('span', 'switch-knob'));
    sw.addEventListener('click', onToggle);
    row.appendChild(sw);
    return row;
  }

  function showFirstRunNotice() {
    var body = el('div', 'modal-text', '为更换科室头像，App 会打开系统相册并读取你选择的图片；图片只保存在本机，不会上传或用于其它用途。');
    openDialog({ title: '相册使用说明', body: body, actions: [{ label: '知道了', kind: 'primary', onClick: function () { S.setNoticeShown(true); try { localStorage.setItem('galleryNoticeShown', '1'); } catch (e) { } } }] });
  }

  function holidayCount() {
    var hd = (window.HOLIDAY_DATA && window.HOLIDAY_DATA.years) || {};
    var years = Object.keys(hd);
    var count = 0;
    for (var i = 0; i < years.length; i++) { count += (hd[years[i]].holidays || []).length; }
    return { years: years, count: count };
  }

  function renderSettings() {
    var frag = document.createDocumentFragment();

    var dept = el('section', 'card');
    var dh = el('div', 'card-title');
    dh.appendChild(el('span', '', '科室信息'));
    dh.appendChild(el('span', 'hint', '名称与头像'));
    dept.appendChild(dh);
    var rDept = settingRow('科室名称', S.config.departmentName || '科室排班');
    rDept.addEventListener('click', function () {
      dialogText('修改科室名称', '科室名称', S.config.departmentName, function (v) {
        var e = S.setDepartmentName(v);
        if (e) { return e; }
        toast('已修改科室名称');
        return '';
      });
    });
    dept.appendChild(rDept);
    var rAvatar = settingRow('科室头像', S.config.avatar ? '已设置' : '未设置');
    rAvatar.addEventListener('click', pickAvatar);
    dept.appendChild(rAvatar);
    if (S.config.avatar) {
      var rClear = settingRow('清除头像', '');
      rClear.addEventListener('click', function () { S.setAvatar(''); render(); toast('已清除头像'); });
      dept.appendChild(rClear);
    }
    dept.appendChild(el('div', 'card-note', '更换头像会打开系统相册；读取相册仅用于选头像，图片只存本机。'));
    frag.appendChild(dept);

    var shifts = el('section', 'card');
    var sh = el('div', 'card-title');
    sh.appendChild(el('span', '', '班次设置'));
    sh.appendChild(el('span', 'hint', '点名称改名 · 点色块换色'));
    shifts.appendChild(sh);
    S.allShiftValues().forEach(function (v) {
      var row = el('div', 'shift-row');
      var dot = el('span', 'color-dot small');
      var c = S.colorFor(v);
      if (c) { dot.style.background = c.bg; dot.style.borderColor = c.fg; }
      else { dot.style.background = 'transparent'; }
      dot.addEventListener('click', function () { dialogColor(v); });
      row.appendChild(dot);
      var name = el('span', 'p-name', lbl(v));
      name.addEventListener('click', function () { dialogRenameShift(v); });
      row.appendChild(name);
      row.appendChild(el('span', 'p-tag', S.isCanonical(v) ? '内置' : '自定义'));
      var edit = el('button', 'p-move p-edit', '✎');
      edit.addEventListener('click', function () { dialogRenameShift(v); });
      row.appendChild(edit);
      if (!S.isCanonical(v)) {
        var del = el('button', 'p-move p-del', '✕');
        del.addEventListener('click', function () { dialogDeleteShift(v); });
        row.appendChild(del);
      }
      shifts.appendChild(row);
    });
    var addShift = el('div', 'add-row', '＋ 自定义班次');
    addShift.addEventListener('click', dialogAddShift);
    shifts.appendChild(addShift);
    frag.appendChild(shifts);

    var rule = el('section', 'card');
    var rh = el('div', 'card-title');
    rh.appendChild(el('span', '', '休息规则'));
    rh.appendChild(el('span', 'hint', '周末与法定节假日'));
    rule.appendChild(rh);
    rule.appendChild(switchRow('白班改为休息', S.config.foldDay, function () { S.setFoldDay(!S.config.foldDay); render(); }));
    rule.appendChild(switchRow('门诊班改为休息', S.config.foldClinic, function () { S.setFoldClinic(!S.config.foldClinic); render(); }));
    rule.appendChild(el('div', 'card-note', '开关只影响周六、周日和法定节假日；值班、下夜班始终保留。'));
    frag.appendChild(rule);

    var cal = el('section', 'card');
    var h1 = el('div', 'card-title');
    h1.appendChild(el('span', '', '校准基准'));
    h1.appendChild(el('span', 'hint', '点击修改'));
    cal.appendChild(h1);
    var r1 = settingRow('基准日期', S.config.anchorDate);
    r1.addEventListener('click', dialogCalibrate);
    cal.appendChild(r1);
    var r2 = settingRow('当天值班', S.config.anchorName);
    r2.addEventListener('click', dialogCalibrate);
    cal.appendChild(r2);
    frag.appendChild(cal);

    var hol = el('section', 'card');
    var hc = holidayCount();
    var h2 = el('div', 'card-title clickable');
    h2.appendChild(el('span', '', '法定节假日'));
    h2.appendChild(el('span', 'hint', ui.holidayOpen ? '收起 ▲' : ('展开 ▼ · 共 ' + hc.count + ' 个')));
    h2.addEventListener('click', function () { ui.holidayOpen = !ui.holidayOpen; render(); });
    hol.appendChild(h2);
    if (ui.holidayOpen) {
      var hd = (window.HOLIDAY_DATA && window.HOLIDAY_DATA.years) || {};
      for (var yi = 0; yi < hc.years.length; yi++) {
        var y = hc.years[yi];
        hol.appendChild(el('div', 'holiday-year', y + ' 年'));
        var list = hd[y].holidays || [];
        for (var i = 0; i < list.length; i++) {
          var item = el('div', 'holiday-item');
          item.appendChild(el('span', '', list[i].name));
          item.appendChild(el('span', 'h-range', list[i].start.slice(5) + ' ~ ' + list[i].end.slice(5)));
          hol.appendChild(item);
        }
      }
    }
    frag.appendChild(hol);

    var exp = el('section', 'card');
    var h3 = el('div', 'card-title');
    h3.appendChild(el('span', '', '导出图片'));
    h3.appendChild(el('span', 'hint', '保存到相册'));
    exp.appendChild(h3);
    var btnRow = el('div', 'btn-row');
    var b1 = el('button', 'btn primary', '整月长图');
    var b2 = el('button', 'btn', '整月横图');
    var b3 = el('button', 'btn', '单周图');
    b1.addEventListener('click', function () { exportImage('month'); });
    b2.addEventListener('click', function () { exportImage('landscape'); });
    b3.addEventListener('click', function () { exportImage('week'); });
    btnRow.appendChild(b1);
    btnRow.appendChild(b2);
    btnRow.appendChild(b3);
    exp.appendChild(btnRow);
    exp.appendChild(el('div', 'card-note', '排版与 App 一致；周末文字标红。'));
    frag.appendChild(exp);

    var bak = el('section', 'card');
    var h4 = el('div', 'card-title');
    h4.appendChild(el('span', '', '数据备份'));
    h4.appendChild(el('span', 'hint', '全部配置一键带走'));
    bak.appendChild(h4);
    var rShare = settingRow('分享配置', '微信 / QQ 等');
    rShare.addEventListener('click', shareConfig);
    bak.appendChild(rShare);
    var r3 = settingRow('导出全部配置', 'JSON');
    r3.addEventListener("click", exportConfig);
    bak.appendChild(r3);
    var r4 = settingRow('导入配置', 'JSON');
    r4.addEventListener('click', importConfig);
    bak.appendChild(r4);
    bak.appendChild(el('div', 'card-note', '导出会打开系统文件管理，可自选保存位置；包含科室名称/头像、人员、两个循环模板、班次与颜色、休息开关、校准基准等。'));
    frag.appendChild(bak);

    var about = el('section', 'card');
    var h5 = el('div', 'card-title');
    h5.appendChild(el('span', '', '关于'));
    h5.appendChild(el('span', 'hint', 'v1.5'));
    about.appendChild(h5);
    about.appendChild(el('div', 'card-note', '数据仅保存在本机；周末与节假日规则可在设置中切换。'));
    frag.appendChild(about);
    return frag;
  }

  function applyBrand() {
    var title = $('appTitle');
    if (title) { title.textContent = S.config.departmentName || '科室排班'; }
    var box = $('logoBox');
    if (!box) { return; }
    while (box.firstChild) { box.removeChild(box.firstChild); }
    if (S.config.avatar) {
      var img = new Image();
      img.src = S.config.avatar;
      box.appendChild(img);
    } else {
      box.textContent = '班';
    }
  }

  function render() {
    $('monthLabel').textContent = ui.month.getFullYear() + '年' + (ui.month.getMonth() + 1) + '月';
    $('subTitle').textContent = '医生 ' + (S.config.directors.length + S.config.roster.length) + ' 人 · 轮班 ' + S.config.roster.length + ' 人';
    document.body.classList.toggle('landscape-mode', !!ui.landscape);
    applyBrand();
    var lb = $('btnLandscape');
    lb.textContent = ui.landscape ? '退出全屏' : '横屏';
    if (ui.landscape) { lb.classList.add('on'); } else { lb.classList.remove('on'); }
    var tabs = document.querySelectorAll('.tab');
    for (var i = 0; i < tabs.length; i++) {
      if (tabs[i].getAttribute('data-tab') === ui.tab) { tabs[i].classList.add('active'); } else { tabs[i].classList.remove('active'); }
    }
    var c = $('content');
    while (c.firstChild) { c.removeChild(c.firstChild); }
    if (ui.tab === 'schedule') {
      if (ui.landscape) { c.appendChild(renderLandscape()); } else { c.appendChild(renderSchedule()); }
    } else if (ui.tab === 'staff') {
      c.appendChild(renderStaff());
    } else {
      c.appendChild(renderSettings());
    }
    window.scrollTo(0, 0);
    setTimeout(function () {
      if (ui.tab === 'schedule') {
        if (ui.landscape) { scrollToTodayColumn(); } else { scrollToToday(); }
      }
    }, 40);
  }

  function goToday() {
    ui.today = new Date();
    ui.month = new Date(ui.today.getFullYear(), ui.today.getMonth(), 1);
    render();
    toast('已跳到今天');
  }

  function init() {
    var search = location.search || '';
    var params = search.replace(/^[?]/, '').split('&');
    for (var i = 0; i < params.length; i++) {
      var kv = params[i].split('=');
      if (kv[0] === 'm' && kv[1]) {
        var parts = kv[1].split('-');
        if (parts.length === 2 && +parts[0] && +parts[1]) {
          ui.month = new Date(+parts[0], +parts[1] - 1, 1);
        }
      }
      if (kv[0] === 'landscape' && kv[1] === '1') { ui.landscape = true; }
    }
    var hash = (location.hash || '').replace('#', '');
    if (hash === 'schedule' || hash === 'staff' || hash === 'settings') { ui.tab = hash; }
    $('btnPrev').addEventListener('click', function () {
      ui.month = new Date(ui.month.getFullYear(), ui.month.getMonth() - 1, 1);
      render();
    });
    $('btnNext').addEventListener('click', function () {
      ui.month = new Date(ui.month.getFullYear(), ui.month.getMonth() + 1, 1);
      render();
    });
    $('btnToday').addEventListener('click', goToday);
    $('btnLandscape').addEventListener('click', function () {
      ui.landscape = !ui.landscape;
      if (ui.landscape) { ui.tab = 'schedule'; }
      applyOrientation();
      render();
      toast(ui.landscape ? '已进入全屏横屏' : '已退出横屏');
    });
    var tabs = document.querySelectorAll('.tab');
    for (var t = 0; t < tabs.length; t++) {
      tabs[t].addEventListener('click', function () {
        ui.tab = this.getAttribute('data-tab');
        render();
      });
    }
    $('modalMask').addEventListener('click', closeModal);
    var resizeTimer = 0;
    window.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        if (ui.tab === 'schedule' && ui.landscape) { render(); }
      }, 300);
    });
    if (ui.landscape) { applyOrientation(); }
    render();
    var noticeSeen = true;
    try { noticeSeen = !!(window.localStorage && localStorage.getItem('galleryNoticeShown')); } catch (e) { noticeSeen = false; }
    if (!noticeSeen) { setTimeout(showFirstRunNotice, 700); }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
