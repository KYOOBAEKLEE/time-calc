// 시간·근무시간 계산 — 확인일 2026-12-08
// 휴게: 근로기준법 54조(근로 4시간 → 30분, 8시간 → 1시간 이상, 근로 도중), 5인 미만에도 적용(시행령 별표1)
// 연장: 50조(1주 40시간·1일 8시간) 초과분, 56조① 통상임금 50% 이상 가산
// 야간: 56조③ 오후 10시~오전 6시, 50% 이상 가산. 56조는 상시 4명 이하 사업장 미적용(시행령 별표1)
// 2027 최저임금 시급 10,700원(고용노동부 고시 2026-08-05)
var MIN_WAGE_2027 = 10700;
function parseHM(s) { var m = /^\s*(\d{1,2}):(\d{2})\s*$/.exec(s || ''); return m && +m[1] < 24 && +m[2] < 60 ? +m[1] * 60 + +m[2] : NaN; }
function fmtHM(min) { var a = Math.abs(Math.round(min)); return (min < 0 ? '−' : '') + Math.floor(a / 60) + '시간' + (a % 60 ? ' ' + a % 60 + '분' : ''); }
function overlap(a, b, c, d) { return Math.max(0, Math.min(b, d) - Math.max(a, c)); }
// 출근·퇴근(분, 0~1439), 휴게(분). 퇴근 ≤ 출근이면 다음 날 퇴근.
// 야간에서 빼는 휴게는 주간 구간에서 먼저 쓴 것으로 본다(휴게 시각을 모를 때 근로자에게 불리하지 않게).
function shift(start, end, brk) {
  var span = end > start ? end - start : end + 1440 - start, night = 0;
  for (var k = 0; k < 3; k++) night += overlap(start, start + span, k * 1440 - 120, k * 1440 + 360);
  var work = span - brk, need = work >= 480 ? 60 : work >= 240 ? 30 : 0;
  return { span: span, work: work, night: Math.max(0, night - Math.max(0, brk - (span - night))), legalBreak: need, short: brk < need, ot: Math.max(0, work - 480) };
}
// 하루 결과 배열 → 주 합계. 연장 = 1일 8시간 초과분 + (나머지가 주 40시간을 넘는 만큼)
function week(days) {
  var t = { work: 0, night: 0, dayOT: 0 };
  days.forEach(function (d) { t.work += d.work; t.night += d.night; t.dayOT += d.ot; });
  t.weekOT = Math.max(0, t.work - t.dayOT - 2400); t.ot = t.dayOT + t.weekOT;
  return t;
}
// 시급 wage, five = 상시 5명 이상 → 기본급·연장 가산·야간 가산(원). 주휴수당은 별도(알바 계산기).
function pay(t, wage, five) {
  var base = t.work / 60 * wage, ot = five ? t.ot / 60 * wage * 0.5 : 0, night = five ? t.night / 60 * wage * 0.5 : 0;
  return { base: base, ot: ot, night: night, total: base + ot + night };
}
// "1:30", "-0:45", "2시간 10분", "90분", "3시간", "1.5"(시간) 한 줄씩 → 분 합계. 못 읽은 줄 번호는 bad에.
function sumTimes(text) {
  var total = 0, bad = [];
  (text || '').split(/\n/).forEach(function (line, i) {
    var s = line.replace(/\s+/g, ''); if (!s) return;
    var sign = 1; if (/^[-−]/.test(s)) { sign = -1; s = s.slice(1); } else if (s[0] === '+') s = s.slice(1);
    var m, v = NaN;
    if ((m = /^(\d+):([0-5]?\d)(?::([0-5]?\d))?$/.exec(s))) v = +m[1] * 60 + +m[2] + (m[3] ? +m[3] / 60 : 0);
    else if ((m = /^(?:(\d+(?:\.\d+)?)시간)?(?:(\d+(?:\.\d+)?)분)?$/.exec(s)) && (m[1] || m[2])) v = (+m[1] || 0) * 60 + (+m[2] || 0);
    else if (/^\d+(\.\d+)?$/.test(s)) v = +s * 60;
    if (isNaN(v)) bad.push(i + 1); else total += sign * v;
  });
  return { min: total, bad: bad };
}
// 시각 start(분) ± delta(분) → 결과 시각과 며칠 뒤(앞)
function clockAdd(start, delta) { var t = start + delta, day = Math.floor(t / 1440), m = t - day * 1440; return { min: m, day: day, hm: String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(Math.round(m % 60)).padStart(2, '0') }; }
if (typeof module !== 'undefined') module.exports = { parseHM: parseHM, fmtHM: fmtHM, shift: shift, week: week, pay: pay, sumTimes: sumTimes, clockAdd: clockAdd, MIN_WAGE_2027: MIN_WAGE_2027 };

// 검증: node time.js
if (typeof require !== 'undefined' && require.main === module) {
  var a = require('assert'), H = parseHM, eq = a.strictEqual;
  a.ok(isNaN(H('24:00'))); a.ok(isNaN(H('9시'))); eq(H('09:30'), 570);
  // 9~18시, 휴게 1시간 → 8시간, 야간 0, 연장 0, 법정 휴게 충족
  var d = shift(H('09:00'), H('18:00'), 60); eq(d.work, 480); eq(d.night, 0); eq(d.ot, 0); eq(d.short, false);
  // 9~17:30, 휴게 30분 → 근로 8시간이라 1시간 필요 → 부족
  d = shift(H('09:00'), H('17:30'), 30); eq(d.work, 480); eq(d.legalBreak, 60); eq(d.short, true);
  // 근로 4시간 미만은 휴게 의무 없음, 4시간이면 30분
  eq(shift(H('10:00'), H('13:59'), 0).legalBreak, 0); eq(shift(H('10:00'), H('14:00'), 0).legalBreak, 30);
  // 밤샘 22~07시, 휴게 1시간 → 근로 8시간, 야간 22~06 = 8시간(휴게는 06~07 주간 구간에서)
  d = shift(H('22:00'), H('07:00'), 60); eq(d.span, 540); eq(d.work, 480); eq(d.night, 480);
  // 18~03시, 휴게 1시간 → 야간 22~03 = 5시간, 근로 8시간
  d = shift(H('18:00'), H('03:00'), 60); eq(d.night, 300); eq(d.work, 480);
  // 23~05시 전부 야간, 휴게 30분 → 야간에서 30분 빠져 5.5시간
  d = shift(H('23:00'), H('05:00'), 30); eq(d.night, 330); eq(d.work, 330);
  // 새벽 05~14시: 05~06 야간 1시간 / 21~다음날 21시(24시간) → 야간 8시간
  eq(shift(H('05:00'), H('14:00'), 60).night, 60); eq(shift(H('21:00'), H('21:00'), 0).span, 1440); eq(shift(H('21:00'), H('21:00'), 0).night, 480);
  // 9~21시 휴게 1시간 → 11시간, 연장 3시간
  eq(shift(H('09:00'), H('21:00'), 60).ot, 180);
  // 주: 평일 9~18(8h)×5 + 토 9~14 휴게 30분(4.5h) → 44.5h, 1일 초과 0, 주 40h 초과 4.5h
  var std = shift(H('09:00'), H('18:00'), 60), sat = shift(H('09:00'), H('14:00'), 30), t = week([std, std, std, std, std, sat]);
  eq(t.work, 2670); eq(t.dayOT, 0); eq(t.weekOT, 270); eq(t.ot, 270);
  // 하루 10h×4일 = 40h → 1일 초과 2h×4 = 8h, 나머지 32h는 주 40h 이하 → 연장 8h (이중 계산 안 함)
  var ten = shift(H('08:00'), H('19:00'), 60); t = week([ten, ten, ten, ten]); eq(t.work, 2400); eq(t.ot, 480); eq(t.weekOT, 0);
  // 10h×5일 = 50h → 1일 초과 10h, 나머지 40h → 연장 10h
  t = week([ten, ten, ten, ten, ten]); eq(t.ot, 600);
  // 급여: 22~07시(근로 8h·야간 8h) 시급 10,700 → 기본 85,600 + 야간 가산 42,800 / 5인 미만 가산 0
  var p = pay(week([shift(H('22:00'), H('07:00'), 60)]), MIN_WAGE_2027, true); eq(p.base, 85600); eq(p.night, 42800); eq(p.total, 128400);
  eq(pay(week([shift(H('22:00'), H('07:00'), 60)]), MIN_WAGE_2027, false).total, 85600);
  // 9~21시: 기본 11h×10,700 = 117,700, 연장 가산 3h×5,350 = 16,050
  p = pay(week([shift(H('09:00'), H('21:00'), 60)]), 10700, true); eq(p.base, 117700); eq(p.ot, 16050);
  // 2027 최저임금 월 환산(209시간) 2,236,300원(고시값)과 일치
  eq(209 * MIN_WAGE_2027, 2236300);
  // 시간 합산
  var s = sumTimes('1:30\n2시간 10분\n-0:45\n90분\n1.5\n\n3시간'); eq(s.min, 90 + 130 - 45 + 90 + 90 + 180); eq(s.bad.length, 0);
  eq(sumTimes('1:30:30').min, 90.5); a.deepStrictEqual(sumTimes('1:30\n이상한값\n2:75').bad, [2, 3]);
  eq(fmtHM(535), '8시간 55분'); eq(fmtHM(480), '8시간'); eq(fmtHM(-45), '−0시간 45분');
  // 시각 계산: 22:30 + 3시간 → 다음날 01:30 / 08:00 − 9시간 → 전날 23:00
  var c = clockAdd(H('22:30'), 180); eq(c.hm, '01:30'); eq(c.day, 1);
  c = clockAdd(H('08:00'), -540); eq(c.hm, '23:00'); eq(c.day, -1);
  // 본문 예시표: 평일 40h 428,000 / +토 4.5h 500,225 / 밤샘 22~07×5 642,000
  eq(pay(week([std, std, std, std, std]), 10700, true).total, 428000); eq(pay(week([std, std, std, std, std, sat]), 10700, true).total, 500225);
  var nt = shift(H('22:00'), H('07:00'), 60); eq(pay(week([nt, nt, nt, nt, nt]), 10700, true).total, 642000);
  console.log('ok 시간·근무시간 검증 통과');
}
