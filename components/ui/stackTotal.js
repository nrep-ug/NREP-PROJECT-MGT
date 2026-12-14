/**
 * Totals on stacked bars. Recharts draws no label for an empty segment, so a
 * total attached to the last series vanishes whenever that series is 0. Give
 * every series a <LabelList valueAccessor={stackTotal(keys, key, totalKey)} />:
 * only the outermost segment that has a value shows the total.
 */
export const stackTotal = (keys, key, totalKey) => ({ payload }) => {
  const outermost = [...keys].reverse().find((k) => payload[k] > 0);
  return outermost === key ? Number(payload[totalKey]).toLocaleString('en-UG') : '';
};
