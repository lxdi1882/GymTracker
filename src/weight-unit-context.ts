import { createContext, useContext } from 'react';

import type { WeightUnit } from './weight-units';

export const WeightUnitContext = createContext<WeightUnit>('kg');

export function useWeightUnit() {
  return useContext(WeightUnitContext);
}
