function isFullSettlement(amount, outstanding) {
  const a = Number(amount), b = Number(outstanding);
  return Number.isFinite(a) && Number.isFinite(b) && a > 0 && b > 0 && Math.abs(a - Math.round(a * 100) / 100) < 1e-8 && Math.round(a * 100) === Math.round(b * 100);
}
module.exports = { isFullSettlement };
