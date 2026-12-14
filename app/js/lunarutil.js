(function (global) {
  'use strict';
  function info(dateKey) {
    try {
      var p = dateKey.split('-');
      var Solar = global.Solar || (global.Lunar && global.Lunar.Solar) || (typeof Solar !== 'undefined' ? Solar : null);
      if (!Solar) { return null; }
      var lunar = Solar.fromYmd(+p[0], +p[1], +p[2]).getLunar();
      return { day: lunar.getDay(), dayName: lunar.getDayInChinese(), monthName: lunar.getMonthInChinese() };
    } catch (e) { return null; }
  }
  function tag(dateKey, holidayName) {
    var i = info(dateKey);
    if (!i) { return ''; }
    if (holidayName && String(holidayName).indexOf('春节') >= 0) { return i.dayName; }
    if (i.day === 1) { return i.monthName + '月'; }
    return '';
  }
  global.LunarUtil = { info: info, tag: tag };
})(window);
